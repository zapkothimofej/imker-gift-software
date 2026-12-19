package imker.android

import android.app.Application
import android.content.Context
import android.content.SharedPreferences
import android.net.Uri
import androidx.compose.runtime.*
import androidx.core.content.edit
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.clerk.api.Clerk
import java.io.File
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale
import java.util.concurrent.CountDownLatch
import kotlinx.coroutines.*
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit

internal object BootCache {
    private val fmtDe by lazy(LazyThreadSafetyMode.NONE) {
        DateTimeFormatter.ofPattern("EEEE, d. MMMM", Locale.GERMANY)
    }
    private val fmtRu by lazy(LazyThreadSafetyMode.NONE) {
        DateTimeFormatter.ofPattern("EEEE, d MMMM", Locale.forLanguageTag("ru"))
    }
    @Volatile private var cachedDay: LocalDate? = null
    @Volatile private var cachedDe: String? = null
    @Volatile private var cachedRu: String? = null

    fun warmToday(ru: Boolean) {
        val d = LocalDate.now()
        cachedDay = d
        if (ru) cachedRu = d.format(fmtRu) else cachedDe = d.format(fmtDe)
    }

    fun today(date: LocalDate, ru: Boolean): String {
        if (date == cachedDay) {
            (if (ru) cachedRu else cachedDe)?.let { return it }
        }
        val formatted = date.format(if (ru) fmtRu else fmtDe)
        cachedDay = date
        if (ru) cachedRu = formatted else cachedDe = formatted
        return formatted
    }
}

internal object ClerkBridge {
    fun initOkHttp(app: Context) {
        try {
            okhttp3.internal.platform.PlatformRegistry.applicationContext = app
        } catch (_: Throwable) {}
    }

    fun start(app: Imker, scope: CoroutineScope, accountId: MutableStateFlow<String>) {
        initOkHttp(app)
        Clerk.initialize(app, "pk_live_Y2xlcmsuaW1rZXIudGhpbW9mZWouZGUk")
        scope.launch {
            Clerk.userFlow.collect { accountId.value = it?.id.orEmpty() }
        }
    }
}

class Imker : Application() {
    companion object {
        @Volatile internal lateinit var instance: Imker
    }

    val db: Books by lazy { BooksDb(this) }
    val settingsPrefs: SharedPreferences by lazy { getSharedPreferences("settings", 0) }
    val accountId: MutableStateFlow<String> by lazy { MutableStateFlow("") }
    internal val startupScope: CoroutineScope by lazy { CoroutineScope(SupervisorJob() + Dispatchers.IO) }

    @Volatile private var prefetchedResult: Triple<String, Storage, Book>? = null
    private val prefetchLatch = CountDownLatch(1)
    @Volatile internal var earlySnapshot: FirstFrameSnapshot? = null
    private val snapshotLatch = CountDownLatch(1)
    @Volatile private var bootStarted = false
    @Volatile private var clerkStarted = false
    @Volatile private var postStartupDone = false

    internal fun peekEarlySnapshot(): FirstFrameSnapshot {
        if (snapshotLatch.count != 0L) {
            try {
                snapshotLatch.await(8, java.util.concurrent.TimeUnit.MILLISECONDS)
            } catch (_: InterruptedException) {}
        }
        return earlySnapshot ?: FirstFrameSnapshot.default(false)
    }

    internal fun ensureClerkInitialized() {
        if (clerkStarted) return
        clerkStarted = true
        ClerkBridge.start(this, startupScope, accountId)
    }

    internal fun runPostStartupTasks() {
        if (postStartupDone) return
        postStartupDone = true
        Thread({
            InstantAssets.warmDeferredFonts()
            try {
                Thread.sleep(3000L)
            } catch (_: InterruptedException) {
                return@Thread
            }
            // Write baseline profile for sideloaded installs without blocking cold start.
            try {
                val cls = Class.forName("androidx.profileinstaller.ProfileInstaller")
                val method = cls.getMethod("writeProfile", Context::class.java)
                method.invoke(null, this@Imker)
            } catch (_: Throwable) {}
        }, "imker-post").start()
    }

    internal fun takeReadyPrefetch(owner: String): Pair<Storage, Book>? {
        if (prefetchLatch.count != 0L) return null
        val (prefetchedOwner, store, book) = prefetchedResult ?: return null
        if (prefetchedOwner != owner) return null
        prefetchedResult = null
        return store to book
    }

    internal suspend fun takePrefetched(owner: String): Pair<Storage, Book>? {
        if (prefetchLatch.count != 0L) {
            withContext(Dispatchers.IO) { prefetchLatch.await() }
        }
        val (prefetchedOwner, store, book) = prefetchedResult ?: return null
        if (prefetchedOwner != owner) return null
        prefetchedResult = null
        return store to book
    }

    override fun attachBaseContext(base: Context) {
        super.attachBaseContext(base)
        instance = this
        startEarlyBoot()
    }

    private fun startEarlyBoot() {
        if (bootStarted) return
        bootStarted = true
        // Single contention-free high-priority Thread: avoids kotlinx.coroutines init on main thread
        // AND avoids AssetManager lock contention between font & icon decoding.
        Thread({
            val snap = FirstFrameSnapshot.read(this@Imker)
            earlySnapshot = snap
            snapshotLatch.countDown()

            val snapRu = snap?.ru ?: false
            BootCache.warmToday(snapRu)
            InstantAssets.warmFontsSync(this@Imker)
            InstantAssets.warmIconsSync(this@Imker)

            try {
                val prefs = settingsPrefs
                val ru = prefs.getBoolean("ru", snapRu)
                if (ru != snapRu) BootCache.warmToday(ru)
                val initialOwner = prefs.getString("lastAccount", "").orEmpty()
                val store = Storage(this@Imker, initialOwner) { db }
                val loaded = store.loadSync()
                prefetchedResult = Triple(initialOwner, store, loaded)
                if (snap == null) {
                    FirstFrameSnapshot.write(
                        this@Imker,
                        FirstFrameSnapshot.fromBook(
                            loaded,
                            ru = ru,
                            hasAccount = initialOwner.isNotEmpty(),
                            synced = !loaded.dirty && loaded.uploads.isEmpty(),
                        ),
                    )
                }
            } catch (_: Throwable) {
                prefetchedResult = null
            } finally {
                prefetchLatch.countDown()
            }
        }, "imker-boot").apply { priority = Thread.MAX_PRIORITY }.start()
    }

    override fun onCreate() {
        super.onCreate()
        startEarlyBoot()
    }
}

class Logbook(app: Application) : AndroidViewModel(app) {
    private val prefs = (app as Imker).settingsPrefs
    var ru by mutableStateOf(prefs.getBoolean("ru", false))
    var voiceRu by mutableStateOf(prefs.getBoolean("voice", false))

    private val speechConsentKey = "speechAcceptedV2"
    var speechAccepted by mutableStateOf(prefs.getBoolean(speechConsentKey, false))
        private set

    fun acceptSpeech(accepted: Boolean = true) {
        prefs.edit { putBoolean(speechConsentKey, accepted) }
        speechAccepted = accepted
    }

    fun settings() {
        prefs.edit {
            putBoolean("ru", ru)
            putBoolean("voice", voiceRu)
        }
    }

    fun t(de: String, russian: String) = if (ru) russian else de

    var book by mutableStateOf<Book?>(null)
        private set

    var storage by mutableStateOf<Storage?>(null)
        private set

    val owner
        get() = storage?.owner.orEmpty()

    var error by mutableStateOf("")
    var storageProblem by mutableStateOf(false)
    var failed by mutableStateOf(false)
    var syncing by mutableStateOf(false)
    var issue by mutableStateOf("")
    var savedId by mutableStateOf<String?>(null)
    var undo by mutableStateOf<Pair<String, String>?>(null)
    var pending by mutableStateOf(false)
    var guestOffer by mutableStateOf<Book?>(null)
    private var guestChecked = false
    private var syncJob: Job? = null
    private var openJob: Job? = null
    private var openedAccount: String? = null
    private var draftFlushJob: Job? = null
    private var pendingDraft: Pair<Storage, Book>? = null
    private var savedClearJob: Job? = null
    private var writes: Channel<Pair<Storage, Book>>? = null

    private fun enqueueWrite(item: Pair<Storage, Book>) {
        val ch =
            writes
                ?: Channel<Pair<Storage, Book>>(Channel.UNLIMITED).also { c ->
                    writes = c
                    viewModelScope.launch {
                        for (first in c) {
                            var latest = first
                            // Drain queued snapshots so we never serialize superseded states.
                            while (true) {
                                val next = c.tryReceive().getOrNull() ?: break
                                if (next.first === latest.first) latest = next
                                else {
                                    commitSnapshot(latest.first, latest.second)
                                    latest = next
                                }
                            }
                            commitSnapshot(latest.first, latest.second)
                        }
                    }
                }
        ch.trySend(item)
    }

    fun markSaved(id: String) {
        savedId = id
        scheduleSavedClear()
    }

    private fun scheduleSavedClear() {
        savedClearJob?.cancel()
        if (savedId == null || pending || storageProblem) return
        val target = savedId
        savedClearJob =
            viewModelScope.launch {
                delay(4000)
                if (savedId == target && !pending && !storageProblem) savedId = null
            }
    }

    fun saveFirstFrameSnapshot() {
        val b = book ?: return
        val app = getApplication<Imker>()
        val isRu = ru
        val hasAccount = owner.isNotEmpty()
        val synced = issue.isEmpty() && !b.dirty && b.uploads.isEmpty()
        Thread({
            FirstFrameSnapshot.write(
                app,
                FirstFrameSnapshot.fromBook(b, isRu, hasAccount, synced),
            )
        }, "imker-snap").start()
    }

    fun flushDraft() {
        draftFlushJob?.cancel()
        draftFlushJob = null
        val item = pendingDraft
        if (item != null) {
            pendingDraft = null
            enqueueWrite(item)
        }
        saveFirstFrameSnapshot()
    }

    override fun onCleared() {
        flushDraft()
        super.onCleared()
    }

    init {
        open("")
    }

    private suspend fun commitSnapshot(store: Storage, value: Book) {
        // A later snapshot contains all prior edits to this same book.
        if (storage === store && book !== value) return
        try {
            withContext(Dispatchers.IO) {
                store.saveBook(value)
                FirstFrameSnapshot.write(
                    getApplication(),
                    FirstFrameSnapshot.fromBook(
                        value,
                        ru = ru,
                        hasAccount = store.owner.isNotEmpty(),
                        synced = issue.isEmpty() && !value.dirty && value.uploads.isEmpty(),
                    ),
                )
            }
            if (storage === store && book === value) {
                storageProblem = false
                pending = false
                store.afterCommit(value)
                scheduleSavedClear()
            }
        } catch (e: Exception) {
            if (storage === store) {
                storageProblem = true
                error =
                    t(
                        "Speichern fehlgeschlagen. Speicherplatz prüfen.",
                        "Не удалось сохранить. Проверьте память.",
                    )
            }
        }
    }

    private suspend fun checkGuest(s: Storage) {
        if (guestChecked) return
        guestChecked = true
        try {
            val guest = Storage(getApplication(), "") { s.dao }
            val source = withContext(Dispatchers.IO) { guest.load() }
            if (source.journal == Journal.localInitial && !source.dirty) return
            val trusted =
                withContext(Dispatchers.IO) {
                    val key = "guestOwner"
                    val previous = prefs.getString(key, null)
                    if (previous != null) previous == s.owner
                    else if (guest.hasLegacy || s.dao.hasOtherAccount(s.owner)) false
                    else prefs.edit().putString(key, s.owner).commit()
                }
            if (storage !== s) return
            if (trusted) copyGuest(s, source) else guestOffer = source
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (storage === s) importFailed()
        }
    }

    private fun importFailed() {
        error =
            t(
                "Übernahme fehlgeschlagen. Das Original bleibt erhalten. Versuche es unter Konto erneut.",
                "Не удалось скопировать журнал. Оригинал сохранён. Повторите в разделе «Аккаунт».",
            )
    }

    fun acceptGuest() {
        val s = storage ?: return
        val source = guestOffer ?: return
        guestOffer = null
        viewModelScope.launch {
            try {
                copyGuest(s, source)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (storage === s) importFailed()
            }
        }
    }

    private suspend fun copyGuest(s: Storage, source: Book) {
        val current = book ?: return
        val available = source.albums - current.albums.keys
        val incoming =
            withContext(Dispatchers.IO) {
                val guest = Storage(getApplication(), "") { s.dao }
                source.copy(
                    albums =
                        available.mapValues { (_, ids) ->
                            ids.map { s.write(guest.image(it).readBytes()) }
                        }
                )
            }
        if (storage !== s || s.owner != Clerk.user?.id) return
        val latest = book ?: return
        val merged = latest.importBook(incoming)
        if (merged != latest) put(merged)
    }

    fun open(id: String, force: Boolean = false) {
        if (!force && openedAccount == id && !failed) return
        openedAccount = id
        flushDraft()
        openJob?.cancel()
        guestOffer = null
        guestChecked = false
        undo = null
        savedId = null
        savedClearJob?.cancel()
        syncJob?.cancel()
        syncing = false
        issue = ""
        storageProblem = false
        failed = false
        pending = false
        book = null
        storage = null
        val app = getApplication<Imker>()
        app.takeReadyPrefetch(id)?.let { (s, b) ->
            storage = s
            book = if (id.isNotEmpty() && prefs.getBoolean("denied:$id", false)) b.copy(ready = false) else b
            if (id.isNotEmpty()) sync()
            return
        }
        openJob =
            viewModelScope.launch {
                var loadedStore: Storage? = null
                try {
                    val (s, b) =
                        app.takePrefetched(id)?.also { loadedStore = it.first }
                            ?: withContext(Dispatchers.IO) {
                                if (id.isNotEmpty() || app.accountId.value.isNotEmpty()) {
                                    prefs.edit { putString("lastAccount", id) }
                                }
                                val store = Storage(app, id) { app.db }
                                loadedStore = store
                                store to store.load()
                            }
                    ensureActive()
                    storage = s
                    book = if (id.isNotEmpty() && prefs.getBoolean("denied:$id", false)) b.copy(ready = false) else b
                    if (id.isNotEmpty()) sync()
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    storage =
                        loadedStore
                            ?: withContext(Dispatchers.IO) { Storage(app, id) { app.db } }
                    failed = true
                }
            }
    }

    fun put(next: Book) {
        val s = storage ?: return
        val old = book
        val b = if (owner.isEmpty()) old?.let { next.keepPrevious(it) } ?: next else next
        val draftOnly =
            old != null &&
                old.journal === b.journal &&
                old.selected == b.selected &&
                old.albums === b.albums &&
                old.previousAlbums === b.previousAlbums &&
                old.uploads === b.uploads &&
                old.revision == b.revision &&
                old.dirty == b.dirty &&
                old.ready == b.ready &&
                old.draft.photos === b.draft.photos
        if (!draftOnly && old != null) {
            if (
                old.albums !== b.albums || old.previousAlbums !== b.previousAlbums ||
                    old.drafts.size != b.drafts.size ||
                    old.draft.photos !== b.draft.photos
            )
                s.retire(old, b)
        }
        book = b
        pending = true
        if (draftOnly) {
            pendingDraft = s to b
            draftFlushJob?.cancel()
            draftFlushJob =
                viewModelScope.launch {
                    delay(350)
                    flushDraft()
                }
        } else {
            draftFlushJob?.cancel()
            draftFlushJob = null
            pendingDraft = null
            enqueueWrite(s to b)
            if (b.dirty && owner.isNotEmpty() && !syncing && issue.isEmpty()) sync()
        }
    }

    fun sync() {
        val s = storage ?: return
        if (owner.isEmpty() || syncing || book == null) return
        syncing = true
        syncJob = viewModelScope.launch {
            try {
                do {
                    val sent = book ?: return@launch
                    val result = withContext(Dispatchers.IO) { Network.sync(s, sent) }
                    val current = book ?: return@launch
                    if (current.journal !== sent.journal) continue
                    val updated =
                        current.copy(
                            journal = result.journal,
                            revision = result.revision,
                            dirty = false,
                            ready = true,
                        )
                    if (!sent.ready) prefs.edit { remove("denied:${s.owner}") }
                    if (updated != current) put(updated)
                    issue = ""
                    checkGuest(s)
                    if (book?.dirty == true) continue
                    val photoTasks =
                        updated.journal.notes
                            .filter { n ->
                                n.photoCount != null &&
                                    (n.id in updated.uploads || n.id !in updated.albums)
                            }
                            .sortedByDescending { it.id in updated.uploads }
                    if (photoTasks.isNotEmpty()) {
                        var missing = false
                        // Keep finished albums when one fails: remember the first error and rethrow after saving.
                        val failure = java.util.concurrent.atomic.AtomicReference<Exception?>(null)
                        val gate = Semaphore(2)
                        val completed =
                            coroutineScope {
                                photoTasks
                                    .map { n ->
                                        val upload = n.id in updated.uploads
                                        async(Dispatchers.IO) {
                                            gate.withPermit {
                                                try {
                                                    n.id to
                                                        Network.album(
                                                            s,
                                                            n,
                                                            if (upload) updated.albums.getValue(n.id)
                                                            else null,
                                                        )
                                                } catch (e: Network.Status) {
                                                    if (e.code == 404) missing = true
                                                    else failure.compareAndSet(null, e)
                                                    null
                                                } catch (e: CancellationException) {
                                                    throw e
                                                } catch (e: Exception) {
                                                    failure.compareAndSet(null, e)
                                                    null
                                                }
                                            }
                                        }
                                    }
                                    .awaitAll()
                                    .filterNotNull()
                            }
                        if (completed.isNotEmpty()) {
                            book?.let { currentBook ->
                                val addedAlbums = completed.toMap()
                                put(
                                    currentBook.copy(
                                        albums = currentBook.albums + addedAlbums,
                                        uploads = currentBook.uploads - addedAlbums.keys,
                                    )
                                )
                            }
                        }
                        failure.get()?.let { throw it }
                        if (missing)
                            issue = t("Einige Fotos fehlen noch", "Не все фото загружены")
                    }
                } while (book?.dirty == true)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (storage !== s) return@launch
                if (e is Network.Status && (e.code == 401 || e.code == 403)) {
                    guestOffer = null
                    prefs.edit { putBoolean("denied:${s.owner}", true) }
                    book?.let { put(it.copy(ready = false)) }
                }
                issue =
                    when ((e as? Network.Status)?.code) {
                        401,
                        403 ->
                            t(
                                "Melde dich für den Abgleich erneut an.",
                                "Войдите снова для синхронизации.",
                            )
                        409 ->
                            t(
                                "Die Einträge stimmen nicht überein. Lade zuerst eine Sicherung herunter.",
                                "Разные версии записей. Скачайте резервную копию.",
                            )
                        413 ->
                            t(
                                "Das Journal ist größer als 4 MB. Bitte sichere deine Daten.",
                                "Дневник больше 4 МБ. Сохраните резервную копию.",
                            )
                        else ->
                            if (e is java.io.IOException)
                                t(
                                    "Du bist offline. Sobald du wieder Netz hast, geht der Abgleich weiter.",
                                    "Нет сети. Синхронизация продолжится при подключении.",
                                )
                            else
                                t(
                                    "Das Konto ist gerade nicht erreichbar. Versuche es erneut.",
                                    "Дневник недоступен. Повторите попытку.",
                                )
                    }
            } finally {
                if (storage === s) syncing = false
            }
        }
    }

    var adding by mutableStateOf(false)

    fun addPhotos(uris: List<Uri>, capture: File? = null) {
        val s = storage
        val initial = book
        if (s == null || initial == null || adding || uris.isEmpty()) {
            capture?.delete()
            return
        }
        val hive = initial.hive.id
        val selected = uris.take(initial.draft.remainingPhotoSlots)
        if (selected.size < uris.size) error = t("Maximal drei Fotos", "До трёх фото")
        adding = true
        viewModelScope.launch {
            val unused = java.util.Collections.synchronizedList(mutableListOf<String>())
            try {
                val ordered =
                    coroutineScope {
                        selected
                            .map { uri ->
                                async(Dispatchers.IO) {
                                    s.photo(uri).also { unused.add(it) }
                                }
                            }
                            .awaitAll()
                    }
                val b = book ?: return@launch
                if (storage !== s || b.journal.hives.none { it.id == hive }) return@launch
                val d = b.drafts[hive] ?: Draft()
                val ids = ordered.take(d.remainingPhotoSlots)
                if (ids.isNotEmpty()) {
                    put(b.copy(drafts = b.drafts + (hive to d.copy(photos = d.photos + ids))))
                    unused.removeAll(ids.toSet())
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = t("Foto konnte nicht geladen werden.", "Не удалось загрузить фото.")
            } finally {
                adding = false
                withContext(NonCancellable + Dispatchers.IO) {
                    capture?.delete()
                    unused.toList().forEach { s.image(it).delete() }
                }
            }
        }
    }

    suspend fun localCopy(): Book =
        withContext(Dispatchers.IO) {
            val target = requireNotNull(storage)
            val local = Storage(getApplication(), "") { target.dao }
            val source = local.load()
            source.copy(
                albums =
                    source.albums.mapValues { (_, ids) ->
                        ids.map { target.write(local.image(it).readBytes()) }
                    }
            )
        }
}
