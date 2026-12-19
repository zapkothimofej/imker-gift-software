@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package imker.android

import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Bundle
import android.view.Choreographer
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.widget.FrameLayout
import androidx.activity.*
import androidx.activity.compose.*
import androidx.activity.result.contract.ActivityResultContracts.CreateDocument
import androidx.compose.ui.platform.ComposeView
import java.time.LocalDate
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.InputMode
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalInputModeManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.*
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.clerk.api.Clerk
import com.clerk.api.network.serialization.ClerkResult
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private val vm: Logbook by viewModels()
    private var composeMounted = false
    private var pendingTap: EarlyTap = EarlyTap.None

    internal var findInJournal: (() -> Unit)? = null

    override fun onKeyShortcut(keyCode: Int, event: android.view.KeyEvent): Boolean {
        val find = findInJournal
        if (
            find != null &&
                event.action == android.view.KeyEvent.ACTION_DOWN &&
                event.keyCode == android.view.KeyEvent.KEYCODE_F &&
                (event.isCtrlPressed || event.isMetaPressed) &&
                !event.isAltPressed &&
                !event.isShiftPressed
        ) {
            find()
            return true
        }
        return super.onKeyShortcut(keyCode, event)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (Build.VERSION.SDK_INT >= 30) {
            @Suppress("DEPRECATION")
            window.setDecorFitsSystemWindows(false)
            window.decorView.importantForContentCapture =
                View.IMPORTANT_FOR_CONTENT_CAPTURE_NO_EXCLUDE_DESCENDANTS
        } else {
            enableEdgeToEdge()
        }

        val wide = resources.configuration.smallestScreenWidthDp >= 600 &&
            resources.configuration.screenWidthDp >= 1024
        if (savedInstanceState != null || wide) {
            composeMounted = true
            setContent { App(vm) }
            return
        }

        // Frame 1: pure-Android Canvas shell (zero Compose / ViewModel / Coroutines on cold start).
        val app = applicationContext as Imker
        val snap = app.peekEarlySnapshot()
        val today = BootCache.today(LocalDate.now(), snap.ru)
        val root = FrameLayout(this)
        val shell = InstantShellView(this, snap, today) { tap -> pendingTap = tap }
        root.addView(
            shell,
            ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            ),
        )
        setContentView(root)

        // Hydrate real Jetpack Compose immediately after Frame 1 has been drawn.
        val vto = shell.viewTreeObserver
        vto.addOnDrawListener(object : ViewTreeObserver.OnDrawListener {
            private var scheduled = false
            override fun onDraw() {
                if (scheduled) return
                scheduled = true
                val self = this
                Choreographer.getInstance().postFrameCallback {
                    if (shell.viewTreeObserver.isAlive) {
                        shell.viewTreeObserver.removeOnDrawListener(self)
                    }
                    if (isFinishing || isDestroyed) return@postFrameCallback
                    mountCompose(root, shell)
                }
            }
        })
        root.requestApplyInsets()
    }

    private fun mountCompose(root: FrameLayout, shell: InstantShellView) {
        if (composeMounted) return
        composeMounted = true
        val composeView = ComposeView(this)
        var removed = false
        val dismissShell: () -> Unit = {
            if (!removed) {
                removed = true
                root.removeView(shell)
            }
        }
        composeView.setContent {
            App(
                vm = vm,
                earlyTap = pendingTap,
                onConsumeEarlyTap = { pendingTap = EarlyTap.None },
                onFirstFrameReady = dismissShell,
            )
        }
        // Place Compose underneath shell until its first real frame is drawn -> zero blink/flash.
        root.addView(
            composeView,
            0,
            ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            ),
        )
    }

    override fun onStop() {
        if (composeMounted) vm.flushDraft()
        super.onStop()
    }
}

@Composable
fun App(
    vm: Logbook,
    earlyTap: EarlyTap = EarlyTap.None,
    onConsumeEarlyTap: () -> Unit = {},
    onFirstFrameReady: () -> Unit = {},
): Unit =
    with(vm) {
        val dark = isSystemInDarkTheme()
        CompositionLocalProvider(
            LocalReduced provides reducedMotion(),
            LocalPaper provides remember(dark) { Paper(dark) },
        ) {
            val context = LocalContext.current
            val app = context.applicationContext as Imker
            var account by remember { mutableStateOf("") }
            LaunchedEffect(app) {
                withFrameNanos {}
                app.runPostStartupTasks()
                delay(350L)
                app.ensureClerkInitialized()
                app.accountId.collect { account = it }
            }
            // Sign-out must reopen the local journal; open() already skips an unchanged account.
            LaunchedEffect(account) { open(account) }
            val lifecycle = LocalLifecycleOwner.current.lifecycle
            LaunchedEffect(account, lifecycle, context) {
                if (account.isEmpty()) return@LaunchedEffect
                val manager = context.getSystemService(ConnectivityManager::class.java)
                lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
                    fun validated(caps: NetworkCapabilities?) =
                        caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true
                    val foreground = this
                    val callback = object : ConnectivityManager.NetworkCallback() {
                        private var online = validated(manager?.getNetworkCapabilities(manager.activeNetwork))

                        override fun onLost(network: android.net.Network) {
                            online = false
                        }

                        override fun onCapabilitiesChanged(network: android.net.Network, caps: NetworkCapabilities) {
                            val available = validated(caps)
                            if (available && !online) foreground.launch { sync() }
                            online = available
                        }
                    }
                    manager?.registerDefaultNetworkCallback(callback)
                    try {
                        while (true) {
                            sync()
                            delay(if (issue.isEmpty()) 15_000L else 30_000L)
                        }
                    } finally {
                        manager?.unregisterNetworkCallback(callback)
                    }
                }
            }
            Box(
                Modifier.fillMaxSize().background(colors.paper).safeDrawingPadding(),
                contentAlignment = Alignment.Center,
            ) {
                val b = book
                if (b == null || owner != account || !b.ready) {
                    var delayed by remember(account) { mutableStateOf(false) }
                    LaunchedEffect(account) {
                        delay(280)
                        delayed = true
                    }
                    if (delayed || failed || issue.isNotEmpty()) {
                        SideEffect { onFirstFrameReady() }
                        JournalStatus(account)
                    }
                } else key(account) {
                    ReportDrawn()
                    LaunchedEffect(Unit) {
                        withFrameNanos {}
                        onFirstFrameReady()
                    }
                    Home(b, earlyTap, onConsumeEarlyTap)
                }
                guestOffer
                    ?.takeIf { account == owner && owner.isNotBlank() }
                    ?.let { candidate ->
                        Sheet({ guestOffer = null }) {
                            Column(
                                Modifier.padding(22.dp),
                                verticalArrangement = Arrangement.spacedBy(14.dp),
                            ) {
                                SheetTitle(t("Anderes Konto", "Другой аккаунт")) {
                                    guestOffer = null
                                }
                                Text(
                                    t(
                                        "Lokales Journal kopieren nach ",
                                        "Скопировать локальный журнал в ",
                                    ) + Clerk.user?.primaryEmailAddress?.emailAddress.orEmpty() + "?"
                                )
                                Text(
                                    t("Völker", "Ульи") +
                                        " (" +
                                        candidate.journal.hives.size +
                                        ") · " +
                                        t("Einträge", "Записи") +
                                        " (" +
                                        candidate.journal.notes.size +
                                        ")"
                                )
                                Action(
                                    t("Einmalig kopieren", "Скопировать один раз"),
                                    Modifier.fillMaxWidth(),
                                ) {
                                    acceptGuest()
                                }
                                Secondary(
                                    t("Nicht kopieren", "Не копировать"),
                                    Modifier.fillMaxWidth(),
                                    sheetDismiss { guestOffer = null },
                                )
                            }
                        }
                    }
                if (error.isNotBlank())
                    Sheet({ error = "" }) {
                        Column(
                            Modifier.padding(22.dp),
                            verticalArrangement = Arrangement.spacedBy(14.dp),
                        ) {
                            Text(error)
                            if (storageProblem && b != null)
                                Action(
                                    t("Erneut versuchen", "Повторить"),
                                    Modifier.fillMaxWidth(),
                                ) {
                                    error = ""
                                    put(b)
                                }
                            TextButton({ error = "" }) { Text(t("Schließen", "Закрыть")) }
                        }
                    }
            }
        }
    }

@Composable
private fun Logbook.SyncStatusButton(
    dirty: Boolean,
    hasUploads: Boolean,
    enabled: Boolean,
    onClick: () -> Unit,
) {
    if (owner.isEmpty()) return
    IconButton(onClick, enabled = enabled) {
        if (syncing) Waiting()
        else
            Glyph(
                if (issue.isEmpty() && !dirty && !hasUploads) R.drawable.ic_cloud
                else R.drawable.ic_offline,
                if (issue.isEmpty())
                    t("Mein Konto · Synchronisiert", "Аккаунт · Синхронизировано")
                else issue,
                size = 20,
                color = if (issue.isEmpty()) colors.muted else colors.rust,
            )
    }
}

@Composable
private fun Logbook.StorageProblemBanner(b: Book) {
    if (storageProblem)
        TextButton({ put(b) }) {
            Text(
                t("Nicht gespeichert · Erneut versuchen", "Не сохранено · Повторить"),
                color = colors.rust,
            )
        }
}

@Composable
private fun Logbook.Home(
    b: Book,
    earlyTap: EarlyTap = EarlyTap.None,
    onConsumeEarlyTap: () -> Unit = {},
) {
    val wide =
        with(androidx.compose.ui.platform.LocalDensity.current) {
            androidx.compose.ui.platform.LocalWindowInfo.current.containerSize.width.toDp() >=
                1024.dp
        }
    var page by rememberSaveable { mutableIntStateOf(if (wide) 1 else 0) }
    val editing = remember { mutableStateOf(false) }
    var settings by rememberSaveable { mutableStateOf(false) }
    var accountPage by rememberSaveable { mutableStateOf(false) }
    var choose by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    LaunchedEffect(earlyTap) {
        when (earlyTap) {
            EarlyTap.TabJournal -> { page = 1; onConsumeEarlyTap() }
            EarlyTap.TabHives -> { page = 2; onConsumeEarlyTap() }
            EarlyTap.Settings -> { settings = true; onConsumeEarlyTap() }
            EarlyTap.HivePicker -> { choose = true; onConsumeEarlyTap() }
            EarlyTap.FocusNotes, EarlyTap.None -> Unit
        }
    }
    val preferences = settings || !b.ready
    val tab = if (preferences) 3 else page
    val titles =
        remember(ru) {
            listOf(
                t("Durchsicht", "Осмотр"),
                t("Journal", "Журнал"),
                t("Völker", "Пасека"),
                t("Einstellungen", "Настройки"),
            )
        }
    BackHandler(tab != (if (wide) 1 else 0) && b.ready && !busy) {
        if (accountPage) accountPage = false
        else if (settings) settings = false else page = if (wide) 1 else 0
    }
    val sidebar = wide && !preferences
    CompositionLocalProvider(LocalWide provides sidebar, LocalEditing provides editing) {
        Row(Modifier.widthIn(max = if (sidebar) 1600.dp else 640.dp).fillMaxSize()) {
            if (sidebar)
                Sidebar(
                    b,
                    tab == 2,
                    !busy && !editing.value,
                    { id ->
                        put(b.copy(selected = id))
                        page = 1
                    },
                ) {
                    page = if (tab == 2) 1 else 2
                }
            Box(Modifier.weight(1f).fillMaxHeight(), contentAlignment = Alignment.TopCenter) {
                Column(
                    Modifier.widthIn(max = if (sidebar) 860.dp else 640.dp)
                        .fillMaxSize()
                        .padding(top = if (sidebar) 26.dp else 18.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Column(Modifier.weight(1f).padding(horizontal = 22.dp).fillMaxWidth()) {
                        val tools: @Composable () -> Unit = {
                            SyncStatusButton(b.dirty, b.uploads.isNotEmpty(), !busy) {
                                accountPage = true
                                settings = true
                            }
                            IconButton({ settings = true }, enabled = !busy) {
                                Glyph(
                                    R.drawable.ic_settings,
                                    titles[3],
                                    22,
                                    if (tab == 2) colors.muted else colors.ink,
                                )
                            }
                        }
                        if (!sidebar || tab != 1)
                            Row(
                                Modifier.fillMaxWidth().heightIn(min = 44.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                if (tab < 2) {
                                    Row(
                                        Modifier.weight(1f)
                                            .heightIn(min = 44.dp)
                                            .alpha(if (busy) .5f else 1f)
                                            .tap(!busy && !sidebar) {
                                                choose = true
                                            },
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    ) {
                                        val hiveTitleStyle = remember {
                                            type(28, 690, -1.12f).copy(lineHeight = 32.2.sp)
                                        }
                                        val activeHive = b.hive
                                        Column(Modifier.weight(1f, fill = false)) {
                                            Text(
                                                t("Volk ", "Улей ") + activeHive.title,
                                                style = hiveTitleStyle,
                                                maxLines = 2,
                                            )
                                            activeHive.site?.let {
                                                Text(
                                                    it.name,
                                                    style = small,
                                                    color = colors.muted,
                                                    maxLines = 1,
                                                )
                                            }
                                        }
                                        if (!sidebar) Glyph(R.drawable.ic_down, size = 16)
                                        else if (tab == 0)
                                            TextButton({ page = 1 }, enabled = !busy) {
                                                Text(t("Journal", "Журнал"))
                                            }
                                    }
                                } else if (tab == 3) {
                                    if (b.ready)
                                        IconButton({
                                            if (accountPage) accountPage = false
                                            else settings = false
                                        }) {
                                            Glyph(R.drawable.ic_back, t("Zurück", "Назад"))
                                        }
                                    Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                                        Text(
                                            if (accountPage || !b.ready) t("Konto", "Аккаунт")
                                            else titles[3],
                                            style = type(27, 640, -1.15f),
                                        )
                                    }
                                    if (b.ready) Spacer(Modifier.width(44.dp))
                                } else
                                    Text(
                                        titles[2],
                                        Modifier.weight(1f),
                                        style = remember {
                                            type(33, 640, -1.4f).copy(lineHeight = 38.sp)
                                        },
                                    )
                                if (tab != 3) {
                                    tools()
                                }
                            }

                        Spacer(
                            Modifier.height(
                                when (tab) {
                                    1 -> 0.dp
                                    2 -> 12.dp
                                    3 -> 24.dp
                                    else -> 16.dp
                                }
                            )
                        )
                        StorageProblemBanner(b)
                        when (tab) {
                            0 -> Inspection(b, { busy = it }) { page = 1 }
                            1 -> History(b, tools) { page = 0 }
                            2 -> Hives(b) { page = it }
                            3 ->
                                if (accountPage || !b.ready) Settings(b)
                                else Preferences { accountPage = true }
                        }
                    }
                    DockSlot(!preferences && !sidebar, page, titles, !busy) { page = it }
                }
            }
            if (sidebar && editing.value) Spacer(Modifier.weight(.92f).widthIn(min = 380.dp))
        }
    }
    if (choose)
        Sheet({ choose = false }) {
            Column(Modifier.verticalScroll(rememberScrollState()).padding(22.dp)) {
                Heading(t("Volk auswählen", "Выберите улей"))
                b.journal.active.forEach { h ->
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 56.dp).tap {
                            put(b.copy(selected = h.id))
                            choose = false
                        },
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(t("Volk ", "Улей ") + h.title)
                            h.site?.let { Text(it.name, style = small, color = colors.muted) }
                        }
                        if (h.id == b.hive.id) Glyph(R.drawable.ic_check, color = colors.leaf)
                    }
                    HorizontalDivider()
                }
                TextButton({
                    choose = false
                    page = 2
                }) {
                    Text(t("Völker verwalten", "Управление семьями"))
                }
            }
        }
}

private val dockIcons = intArrayOf(R.drawable.ic_edit, R.drawable.ic_book, R.drawable.ic_hive)

@Composable
private fun DockSlot(
    visible: Boolean,
    page: Int,
    titles: List<String>,
    enabled: Boolean,
    select: (Int) -> Unit,
) {
    if (!visible) {
        Spacer(Modifier.height(12.dp))
        return
    }
    // safeDrawingPadding already removes the animated IME inset. Let the
    // keyboard cover the dock before it starts pushing the form upwards.
    val keyboard = WindowInsets.ime.exclude(WindowInsets.navigationBars)
    Layout(content = { Dock(page, titles, enabled, select) }, modifier = Modifier.clipToBounds()) {
        measurables, constraints ->
        val dock = measurables.single().measure(constraints)
        val remaining = dock.height - keyboard.getBottom(this)
        val height = remaining.coerceAtLeast(12.dp.roundToPx()).coerceAtMost(dock.height)
        layout(dock.width, height) {
            if (remaining > 12.dp.roundToPx()) dock.place(0, 0)
        }
    }
}

@Composable
private fun Dock(page: Int, titles: List<String>, enabled: Boolean, select: (Int) -> Unit) {
    Box(
        Modifier.padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 18.dp)
            .widthIn(max = 420.dp)
            .fillMaxWidth()
            .height(60.dp)
    ) {
        Spacer(
            Modifier.matchParentSize()
                .shadow(
                    6.dp,
                    CircleShape,
                    ambientColor = brown.copy(.16f),
                    spotColor = brown.copy(.1f),
                )
                .panel(32)
        )
        val inputMode = LocalInputModeManager.current
        val reduced = LocalReduced.current
        val anim = remember { Animatable(page.toFloat()) }
        var last by remember { mutableIntStateOf(page) }
        val instant = reduced || inputMode.inputMode == InputMode.Keyboard
        // Unconditional: a LaunchedEffect inside `if (page != last)` leaves composition once it sets `last`, which cancels the slide.
        LaunchedEffect(page) {
            val travel = Motion.travel(last, page, instant)
            last = page
            if (travel == 0) anim.snapTo(page.toFloat())
            else anim.animateTo(page.toFloat(), tween(travel, easing = Motion.dock))
        }
        val slotPx = remember { mutableFloatStateOf(0f) }
        val gapPx = remember { mutableFloatStateOf(0f) }
        Layout(
            modifier = Modifier.fillMaxSize().padding(6.dp),
            content = {
                Box(
                    Modifier.graphicsLayer {
                            translationX = (slotPx.floatValue + gapPx.floatValue) * anim.value
                        }
                        .background(honey, CircleShape)
                )
                for (i in dockIcons.indices) {
                    val id = dockIcons[i]
                    val chosen = i == page
                    val rowWidth = remember { mutableIntStateOf(0) }
                    val extra = if (chosen) .55f else 0f
                    Box(
                        Modifier.graphicsLayer {
                                val p = anim.value
                                val shift = ((i - p).coerceIn(-1f, 1f) + 1f) * .55f
                                translationX =
                                    (slotPx.floatValue + gapPx.floatValue) * i +
                                        slotPx.floatValue * (shift - extra)
                                alpha = if (enabled) 1f else .5f
                            }
                            .semantics {
                                selected = chosen
                                contentDescription = titles[i]
                            }
                            .tap(enabled) { select(i) },
                        contentAlignment = Alignment.Center,
                    ) {
                        Row(
                            Modifier.wrapContentWidth(unbounded = true)
                                .onSizeChanged { rowWidth.intValue = it.width }
                                .graphicsLayer {
                                    val align = abs(i - anim.value).coerceIn(0f, 1f)
                                    translationX = align * (rowWidth.intValue / 2f - 11.dp.toPx())
                                },
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            val color = if (chosen) brown else colors.muted
                            Glyph(id, color = color)
                            Text(
                                titles[i],
                                Modifier.padding(start = 6.dp)
                                    .graphicsLayer {
                                        alpha =
                                            (1f - abs(i - anim.value) * 1.4f).coerceIn(0f, 1f)
                                    }
                                    .clearAndSetSemantics {},
                                type(15, 690, 0f),
                                color,
                                maxLines = 1,
                            )
                        }
                    }
                }
            },
        ) { measurables, constraints ->
            val h = constraints.maxHeight
            val gap = 3.dp.toPx()
            val slot = (constraints.maxWidth - 6.dp.toPx()) / 4.1f
            slotPx.floatValue = slot
            gapPx.floatValue = gap
            val wideW = (slot * 2.1f).roundToInt().coerceAtLeast(0)
            val narrowW = slot.roundToInt().coerceAtLeast(0)
            val pill = measurables[0].measure(Constraints.fixed(wideW, h))
            val tabs =
                Array(dockIcons.size) { i ->
                    measurables[i + 1].measure(
                        Constraints.fixed(if (i == page) wideW else narrowW, h)
                    )
                }
            layout(constraints.maxWidth, h) {
                pill.place(0, 0)
                for (tabPlaceable in tabs) tabPlaceable.place(0, 0)
            }
        }
    }
}

@Composable
private fun Logbook.JournalStatus(account: String) {
    val scope = rememberCoroutineScope()
    var support by remember { mutableStateOf(false) }
    if (support) SupportSheet { support = false }
    val loading = !failed && (issue.isEmpty() || syncing)
    Column(
        Modifier.widthIn(max = 450.dp)
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(26.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Image(painterResource(R.drawable.apiary), null, Modifier.size(127.dp, 102.dp))
        if (loading) Text(t("Journal wird geladen …", "Загрузка дневника…"), color = colors.muted)
        else {
            Text(
                t("Journal konnte nicht geöffnet werden", "Не удалось открыть дневник"),
                style = type(27, 650, -1f).copy(textAlign = TextAlign.Center),
            )
            AlertText(
                issue.ifBlank {
                    t(
                        "Die Daten auf dem Gerät konnten nicht gelesen werden.",
                        "Не удалось прочитать данные на устройстве.",
                    )
                }
            )
            if (failed && owner == account) {
                val source = storage
                val export = rememberLauncherForActivityResult(CreateDocument("application/json")) { uri ->
                    if (uri != null && source != null && source === storage) scope.launch {
                        try {
                            withContext(Dispatchers.IO) {
                                val parts = source.dao.pieces(source.owner)
                                require(parts.isNotEmpty())
                                requireNotNull(source.context.contentResolver.openOutputStream(uri, "wt")).use { out ->
                                    parts.forEach { out.write(it.bytes) }
                                }
                            }
                        } catch (_: java.lang.Exception) {
                            error = t("Datei nicht lesbar.", "Не удалось прочитать файл.")
                        }
                    }
                }
                Text(t("Die Originaldatei enthält unverschlüsselte Daten und Entwürfe.",
                    "В исходном файле данные и черновики не зашифрованы."), style = small)
                Secondary(t("Originaldatei sichern", "Сохранить исходный файл"), Modifier.fillMaxWidth()) {
                    export.launch("imker-original.json")
                }
            }
            if (account.isNotEmpty()) Text(Clerk.user?.primaryEmailAddress?.emailAddress.orEmpty())
            Action(t("Erneut versuchen", "Повторить"), Modifier.fillMaxWidth()) {
                if (failed) open(account, force = true) else sync()
            }
            if (account.isNotEmpty())
                TextButton({
                    scope.launch {
                        if (Clerk.auth.signOut() !is ClerkResult.Success)
                            error = t("Abmeldung fehlgeschlagen.", "Не удалось выйти.")
                    }
                }) {
                    Text(t("Abmelden", "Выйти"))
                }
            TextButton({ support = true }) { Text(t("Hilfe und Feedback", "Помощь и отзывы")) }
        }
    }
}
