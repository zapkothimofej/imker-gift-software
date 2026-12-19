package imker.android

import android.content.Context
import android.content.res.Configuration
import android.content.res.Resources
import android.graphics.*
import android.graphics.fonts.Font as PlatformFont
import android.graphics.fonts.FontFamily as PlatformFontFamily
import android.graphics.fonts.FontStyle as PlatformFontStyle
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import android.view.MotionEvent
import android.view.View
import android.view.WindowInsets
import java.io.*
import java.nio.ByteBuffer
import java.nio.channels.FileChannel
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import kotlin.math.roundToInt

/**
 * Pure-Android (zero Jetpack Compose) font and icon caches shared by both
 * InstantShellView (Frame 1) and Compose (Paper.kt).
 */
internal object InstantAssets {
    private val typefaces = ConcurrentHashMap<Int, Typeface>(48)
    private val bitmaps = ConcurrentHashMap<Int, Bitmap>(48)
    private val fontLatch = CountDownLatch(1)
    @Volatile private var fontStarted = false
    @Volatile var fontBuffer: ByteBuffer? = null
        private set
    @Volatile var baseFont: PlatformFont? = null
        private set
    @Volatile private var iconsStarted = false

    private val startupFaces =
        arrayOf(
            28 to 690,
            20 to 650,
            18 to 400,
            17 to 650,
            15 to 690,
            15 to 400,
            15 to 600,
            17 to 400,
        )

    private val deferredFaces =
        arrayOf(
            16 to 600,
            16 to 650,
            20 to 550,
            21 to 650,
            24 to 640,
            26 to 650,
            32 to 640,
        )

    private val startupIcons =
        intArrayOf(
            R.drawable.ic_settings,
            R.drawable.ic_down,
            R.drawable.ic_camera,
            R.drawable.ic_image,
            R.drawable.ic_mic,
            R.drawable.ic_edit,
            R.drawable.ic_book,
            R.drawable.ic_hive,
            R.drawable.bee,
        )

    fun warmFontsSync(context: Context) {
        if (fontStarted) return
        synchronized(this) {
            if (fontStarted) return
            fontStarted = true
        }
        val resources = context.resources
        try {
            @android.annotation.SuppressLint("ResourceType")
            val mapped =
                runCatching {
                    resources.openRawResourceFd(R.font.allo)?.use { afd ->
                        FileInputStream(afd.fileDescriptor).channel.map(
                            FileChannel.MapMode.READ_ONLY,
                            afd.startOffset,
                            afd.length,
                        )
                    }
                }.getOrNull()
            val readyBuf =
                if (mapped != null) mapped.asReadOnlyBuffer()
                else {
                    @android.annotation.SuppressLint("ResourceType")
                    val bytes = resources.openRawResource(R.font.allo).use { it.readBytes() }
                    val direct = ByteBuffer.allocateDirect(bytes.size)
                    direct.put(bytes)
                    direct.flip()
                    direct.asReadOnlyBuffer()
                }
            fontBuffer = readyBuf
            if (android.os.Build.VERSION.SDK_INT >= 31) {
                baseFont =
                    runCatching { PlatformFont.Builder(readyBuf.duplicate()).build() }
                        .getOrNull()
            }
        } catch (_: Throwable) {
            fontBuffer = null
            baseFont = null
        } finally {
            fontLatch.countDown()
        }
        if (fontBuffer != null) {
            for ((size, weight) in startupFaces) {
                platformTypeface(size, weight)
            }
            try {
                val tp = TextPaint().apply {
                    textSize = 48f
                    typeface = platformTypeface(28, 690)
                }
                StaticLayout.Builder.obtain("Volk 1 · Durchsicht", 0, 19, tp, 800).build()
            } catch (_: Throwable) {}
        }
    }

    fun warmDeferredFonts() {
        if (fontBuffer == null) return
        for ((size, weight) in deferredFaces) {
            platformTypeface(size, weight)
        }
    }

    fun platformTypefaceIfReady(size: Int, weight: Int): Typeface? {
        val optical = size.coerceIn(9, 32)
        val key = (optical shl 12) or weight
        typefaces[key]?.let { return it }
        if (fontLatch.count == 0L && fontBuffer != null) {
            return platformTypeface(size, weight)
        }
        return null
    }

    fun platformTypeface(size: Int, weight: Int): Typeface? {
        val optical = size.coerceIn(9, 32)
        val key = (optical shl 12) or weight
        typefaces[key]?.let { return it }
        if (fontStarted) {
            try {
                fontLatch.await()
            } catch (_: InterruptedException) {
                Thread.currentThread().interrupt()
            }
        }
        val buf = fontBuffer ?: return null
        return typefaces.computeIfAbsent(key) {
            val base = baseFont
            val built =
                if (base != null && android.os.Build.VERSION.SDK_INT >= 31) {
                    runCatching {
                        val font =
                            PlatformFont.Builder(base)
                                .setWeight(weight)
                                .setSlant(PlatformFontStyle.FONT_SLANT_UPRIGHT)
                                .setFontVariationSettings("'wght' $weight, 'opsz' $optical")
                                .build()
                        Typeface.CustomFallbackBuilder(PlatformFontFamily.Builder(font).build())
                            .setSystemFallback("sans-serif")
                            .build()
                    }.getOrNull()
                } else {
                    runCatching {
                        val font =
                            PlatformFont.Builder(buf.duplicate())
                                .setWeight(weight)
                                .setSlant(PlatformFontStyle.FONT_SLANT_UPRIGHT)
                                .setFontVariationSettings("'wght' $weight, 'opsz' $optical")
                                .build()
                        Typeface.CustomFallbackBuilder(PlatformFontFamily.Builder(font).build())
                            .setSystemFallback("sans-serif")
                            .build()
                    }.getOrNull()
                }
            built ?: Typeface.DEFAULT
        }.takeUnless { it === Typeface.DEFAULT }
    }

    fun warmIconsSync(context: Context) {
        if (iconsStarted) return
        iconsStarted = true
        val res = context.resources
        for (id in startupIcons) {
            decodeRaw(res, id)
        }
    }

    fun cachedRaw(id: Int): Bitmap? = bitmaps[id]

    fun decodeRaw(res: Resources, id: Int): Bitmap? {
        bitmaps[id]?.let { return it }
        val opts = BitmapFactory.Options().apply { inScaled = false }
        val bmp = BitmapFactory.decodeResource(res, id, opts) ?: return null
        return bitmaps.putIfAbsent(id, bmp) ?: bmp
    }
}

/**
 * Tiny flat binary snapshot (~200 bytes) of the first visible frame of the Inspection screen.
 * Written on save/pause and read in <0.1ms on cold start without touching JSON, SQLite,
 * Coroutines, or Jetpack Compose.
 */
internal data class FirstFrameSnapshot(
    val hiveTitle: String,
    val siteName: String,
    val doneText: String,
    val hasNotes: Boolean,
    val hasLast: Boolean,
    val lastTitle: String,
    val lastReminder: String,
    val ru: Boolean,
    val hasAccount: Boolean,
    val synced: Boolean,
    val canSave: Boolean,
) {
    companion object {
        private const val MAGIC = 0x494D4B31 // "IMK1"
        private const val FILE_NAME = "firstframe.bin"

        fun default(ru: Boolean): FirstFrameSnapshot =
            FirstFrameSnapshot(
                hiveTitle = "1",
                siteName = "",
                doneText = "",
                hasNotes = false,
                hasLast = false,
                lastTitle = "",
                lastReminder = "",
                ru = ru,
                hasAccount = false,
                synced = true,
                canSave = false,
            )

        private val clockFmt by lazy(LazyThreadSafetyMode.NONE) {
            DateTimeFormatter.ofPattern("HH:mm", Locale.GERMANY)
        }
        private val dayDeFmt by lazy(LazyThreadSafetyMode.NONE) {
            DateTimeFormatter.ofPattern("d. MMM", Locale.GERMANY)
        }
        private val dayDeYearFmt by lazy(LazyThreadSafetyMode.NONE) {
            DateTimeFormatter.ofPattern("d. MMM yyyy", Locale.GERMANY)
        }
        private val dayRuFmt by lazy(LazyThreadSafetyMode.NONE) {
            DateTimeFormatter.ofPattern("d MMM", Locale.forLanguageTag("ru"))
        }
        private val dayRuYearFmt by lazy(LazyThreadSafetyMode.NONE) {
            DateTimeFormatter.ofPattern("d MMM yyyy", Locale.forLanguageTag("ru"))
        }

        private fun formatShortDate(value: String, ru: Boolean, today: LocalDate): String =
            runCatching {
                val stamp = journalInstant(value).atZone(ZoneId.systemDefault())
                if (stamp.toLocalDate() == today) {
                    (if (ru) "Сегодня, " else "Heute, ") + stamp.format(clockFmt)
                } else {
                    val sameYear = stamp.year == today.year
                    val fmt =
                        if (ru) (if (sameYear) dayRuFmt else dayRuYearFmt)
                        else (if (sameYear) dayDeFmt else dayDeYearFmt)
                    stamp.format(fmt)
                }
            }.getOrDefault("")

        fun fromBook(book: Book, ru: Boolean, hasAccount: Boolean, synced: Boolean): FirstFrameSnapshot {
            val hive = book.hive
            val draft = book.draft
            val notes = book.journal.notes
            val last = notes.firstOrNull { it.hiveId == hive.id && !it.deleted }
            val todayDate = LocalDate.now()
            val lastTitle =
                if (last == null) ""
                else {
                    val label =
                        if (last.plan.isBlank()) {
                            if (ru) "Последний осмотр" else "Letzter Besuch"
                        } else {
                            if (ru) "План с прошлого осмотра" else "Beim letzten Mal geplant"
                        }
                    "$label · ${formatShortDate(last.createdAt, ru, todayDate)}"
                }
            val lastReminder =
                if (last == null) ""
                else if (last.plan.isBlank()) last.work
                else
                    Split.visitReminder(
                        last.plan,
                        journalInstant(last.createdAt).atZone(ZoneId.systemDefault()).toLocalDate(),
                        todayDate,
                        if (ru) "Сегодня" else "Heute",
                        if (ru) "Завтра" else "Morgen",
                    )
            val canSave =
                draft.done.isNotBlank() || draft.next.isNotBlank() || draft.photos.isNotEmpty()
            return FirstFrameSnapshot(
                hiveTitle = hive.title.take(64),
                siteName = hive.site?.name.orEmpty().take(64),
                doneText = draft.done.take(400),
                hasNotes = notes.isNotEmpty(),
                hasLast = last != null,
                lastTitle = lastTitle.take(80),
                lastReminder = lastReminder.take(160),
                ru = ru,
                hasAccount = hasAccount,
                synced = synced,
                canSave = canSave,
            )
        }

        fun read(context: Context): FirstFrameSnapshot? {
            val file = File(context.filesDir, FILE_NAME)
            if (!file.isFile) return null
            return try {
                DataInputStream(BufferedInputStream(FileInputStream(file), 512)).use { d ->
                    if (d.readInt() != MAGIC) return null
                    val flags = d.readInt()
                    val ru = (flags and 1) != 0
                    val hasNotes = (flags and 2) != 0
                    val hasLast = (flags and 4) != 0
                    val hasAccount = (flags and 8) != 0
                    val synced = (flags and 16) != 0
                    val canSave = (flags and 32) != 0
                    FirstFrameSnapshot(
                        hiveTitle = d.readUTF(),
                        siteName = d.readUTF(),
                        doneText = d.readUTF(),
                        hasNotes = hasNotes,
                        hasLast = hasLast,
                        lastTitle = d.readUTF(),
                        lastReminder = d.readUTF(),
                        ru = ru,
                        hasAccount = hasAccount,
                        synced = synced,
                        canSave = canSave,
                    )
                }
            } catch (_: Throwable) {
                null
            }
        }

        fun write(context: Context, s: FirstFrameSnapshot) {
            try {
                val tmp = File(context.filesDir, "$FILE_NAME.tmp")
                val target = File(context.filesDir, FILE_NAME)
                DataOutputStream(BufferedOutputStream(FileOutputStream(tmp), 512)).use { d ->
                    d.writeInt(MAGIC)
                    var flags = 0
                    if (s.ru) flags = flags or 1
                    if (s.hasNotes) flags = flags or 2
                    if (s.hasLast) flags = flags or 4
                    if (s.hasAccount) flags = flags or 8
                    if (s.synced) flags = flags or 16
                    if (s.canSave) flags = flags or 32
                    d.writeInt(flags)
                    d.writeUTF(s.hiveTitle)
                    d.writeUTF(s.siteName)
                    d.writeUTF(s.doneText)
                    d.writeUTF(s.lastTitle)
                    d.writeUTF(s.lastReminder)
                }
                if (!tmp.renameTo(target)) {
                    target.writeBytes(tmp.readBytes())
                    tmp.delete()
                }
            } catch (_: Throwable) {
                // Non-critical optimization snapshot.
            }
        }
    }
}

enum class EarlyTap {
    None,
    TabJournal,
    TabHives,
    Settings,
    HivePicker,
    FocusNotes,
}

/**
 * Zero-Compose pure Android View that renders a pixel-accurate Inspection first frame
 * directly on android.graphics.Canvas in ~1-2ms, captures any early taps, and hands off
 * cleanly to Jetpack Compose right after Frame 1 is committed.
 */
internal class InstantShellView(
    context: Context,
    private val snapshot: FirstFrameSnapshot,
    private val todayText: String,
    private val onEarlyTap: (EarlyTap) -> Unit,
) : View(context) {

    private val dark =
        (context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) ==
            Configuration.UI_MODE_NIGHT_YES
    private val density = context.resources.displayMetrics.density
    private val scaledDensity =
        context.resources.displayMetrics.density * context.resources.configuration.fontScale

    private fun dp(v: Float) = v * density
    private fun sp(v: Float) = v * scaledDensity

    // Exact Paper(dark) palette
    private val cPaper = if (dark) 0xFF191612.toInt() else 0xFFFAF7EF.toInt()
    private val cCard = if (dark) 0xFF302A23.toInt() else 0xFFFFFEFA.toInt()
    private val cInk = if (dark) 0xFFFFF3DE.toInt() else 0xFF392616.toInt()
    private val cMuted = if (dark) 0xFFC9BCAA.toInt() else 0xFF6A6154.toInt()
    private val cLine = if (dark) 0xFF504639.toInt() else 0xFFE5DFD1.toInt()
    private val cOchre = if (dark) 0xFFFFBF70.toInt() else 0xFFA44C0B.toInt()
    private val cCream = if (dark) 0xFF493516.toInt() else 0xFFFFF0C9.toInt()
    private val cDisabled = if (dark) 0xFF39342D.toInt() else 0xFFE9E8E2.toInt()
    private val cHoney = 0xFFFFC044.toInt()
    private val cBrown = 0xFF392616.toInt()
    private val cNotebookLine = (cInk and 0x00FFFFFF) or (0x21 shl 24) // ~13% alpha

    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val iconPaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val textPaint = TextPaint(Paint.ANTI_ALIAS_FLAG)
    private val rectF = RectF()
    private val dstRect = Rect()
    private val playPath = Path()

    private val hitSettings = RectF()
    private val hitHeader = RectF()
    private val hitCard = RectF()
    private val hitTab1 = RectF()
    private val hitTab2 = RectF()

    private var insetTop = 0
    private var insetBottom = 0
    private var insetLeft = 0
    private var insetRight = 0

    init {
        setBackgroundColor(cPaper)
        setOnApplyWindowInsetsListener { _, insets ->
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                val sys =
                    insets.getInsets(
                        WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout()
                    )
                insetTop = sys.top
                insetBottom = sys.bottom
                insetLeft = sys.left
                insetRight = sys.right
            } else {
                @Suppress("DEPRECATION")
                insetTop = insets.systemWindowInsetTop
                @Suppress("DEPRECATION")
                insetBottom = insets.systemWindowInsetBottom
                @Suppress("DEPRECATION")
                insetLeft = insets.systemWindowInsetLeft
                @Suppress("DEPRECATION")
                insetRight = insets.systemWindowInsetRight
            }
            invalidate()
            insets
        }
    }

    private fun typeface(size: Int, weight: Int): Typeface {
        return InstantAssets.platformTypefaceIfReady(size, weight)
            ?: Typeface.create(Typeface.SANS_SERIF, weight, false)
    }

    private fun drawTintedIcon(canvas: Canvas, resId: Int, cx: Float, cy: Float, sizeDp: Float, color: Int?, rotateDeg: Float = 0f) {
        val bmp = InstantAssets.cachedRaw(resId) ?: InstantAssets.decodeRaw(resources, resId) ?: return
        val half = dp(sizeDp) / 2f
        dstRect.set(
            (cx - half).roundToInt(),
            (cy - half).roundToInt(),
            (cx + half).roundToInt(),
            (cy + half).roundToInt(),
        )
        iconPaint.colorFilter = if (color != null) PorterDuffColorFilter(color, PorterDuff.Mode.SRC_IN) else null
        if (rotateDeg != 0f) {
            canvas.save()
            canvas.rotate(rotateDeg, cx, cy)
            canvas.drawBitmap(bmp, null, dstRect, iconPaint)
            canvas.restore()
        } else {
            canvas.drawBitmap(bmp, null, dstRect, iconPaint)
        }
    }

    private fun t(de: String, ru: String) = if (snapshot.ru) ru else de

    override fun onDraw(canvas: Canvas) {
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f) return

        canvas.drawColor(cPaper)

        val safeLeft = insetLeft.toFloat()
        val safeRight = w - insetRight.toFloat()
        val safeTop = insetTop.toFloat()
        val safeBottom = h - insetBottom.toFloat()
        val safeW = (safeRight - safeLeft).coerceAtLeast(0f)

        val maxColW = dp(640f)
        val colW = minOf(safeW, maxColW)
        val colLeft = safeLeft + (safeW - colW) / 2f
        val padH = dp(22f)
        val contentLeft = colLeft + padH
        val contentRight = colLeft + colW - padH
        val contentW = (contentRight - contentLeft).coerceAtLeast(1f)

        // Reserve bottom dock height (16dp top + 60dp pill + 18dp bottom = 94dp)
        val dockOuterH = dp(94f)
        val dockTop = safeBottom - dockOuterH

        var y = safeTop + dp(18f)

        // 1. Header row (min 44dp)
        val headerMinH = dp(44f)
        val settingsSize = dp(44f)
        val settingsCx = contentRight - settingsSize / 2f
        val headerTextRight =
            contentRight - settingsSize - (if (snapshot.hasAccount) settingsSize else 0f)

        textPaint.typeface = typeface(28, 690)
        textPaint.textSize = sp(28f)
        textPaint.color = cInk
        textPaint.letterSpacing = -0.04f
        val hiveLabel = t("Volk ", "Улей ") + snapshot.hiveTitle
        val fmTitle = textPaint.fontMetrics
        val titleLineH = sp(32.2f)
        val hasSite = snapshot.siteName.isNotEmpty()
        val siteH = if (hasSite) sp(15f) * 1.45f else 0f
        val headerH = maxOf(headerMinH, titleLineH + siteH)
        val headerCy = y + headerH / 2f

        val textStartY = headerCy - (titleLineH + siteH) / 2f
        val titleBaseline = textStartY + titleLineH / 2f - (fmTitle.ascent + fmTitle.descent) / 2f
        val maxTitleW = (headerTextRight - contentLeft - dp(24f)).coerceAtLeast(1f)
        val drawnTitle = TextUtils.ellipsize(hiveLabel, textPaint, maxTitleW, TextUtils.TruncateAt.END).toString()
        canvas.drawText(drawnTitle, contentLeft, titleBaseline, textPaint)
        val titleWidth = textPaint.measureText(drawnTitle)

        if (hasSite) {
            textPaint.typeface = typeface(15, 400)
            textPaint.textSize = sp(15f)
            textPaint.color = cMuted
            textPaint.letterSpacing = -0.012f
            val fmSite = textPaint.fontMetrics
            val siteBaseline = textStartY + titleLineH + siteH / 2f - (fmSite.ascent + fmSite.descent) / 2f
            val drawnSite = TextUtils.ellipsize(snapshot.siteName, textPaint, maxTitleW, TextUtils.TruncateAt.END).toString()
            canvas.drawText(drawnSite, contentLeft, siteBaseline, textPaint)
        }

        // Chevron next to hive title
        val chevX = minOf(contentLeft + titleWidth + dp(16f), headerTextRight - dp(8f))
        drawTintedIcon(canvas, R.drawable.ic_down, chevX, headerCy, 16f, cInk)
        hitHeader.set(contentLeft, y, headerTextRight, y + headerH)

        // Optional sync cloud + Settings icon
        if (snapshot.hasAccount) {
            val cloudCx = contentRight - settingsSize * 1.5f
            drawTintedIcon(
                canvas,
                if (snapshot.synced) R.drawable.ic_cloud else R.drawable.ic_offline,
                cloudCx,
                headerCy,
                20f,
                cMuted,
            )
        }
        drawTintedIcon(canvas, R.drawable.ic_settings, settingsCx, headerCy, 22f, cInk)
        hitSettings.set(contentRight - settingsSize, y, contentRight, y + headerH)

        y += headerH + dp(16f)

        // 2. Top banner (last visit OR onboarding demo pill)
        if (snapshot.hasLast) {
            val bannerH = dp(56f)
            val leftW = (contentW - dp(24f)).coerceAtLeast(1f)
            textPaint.typeface = typeface(15, 600)
            textPaint.textSize = sp(15f)
            textPaint.color = cOchre
            textPaint.letterSpacing = -0.012f
            val fmCap = textPaint.fontMetrics
            val capH = sp(15f) * 1.45f
            val remH = sp(17f) * 1.45f
            val blockTop = y + (bannerH - capH - remH) / 2f
            val capBase = blockTop + capH / 2f - (fmCap.ascent + fmCap.descent) / 2f
            val capStr = TextUtils.ellipsize(snapshot.lastTitle, textPaint, leftW, TextUtils.TruncateAt.END).toString()
            canvas.drawText(capStr, contentLeft + dp(2f), capBase, textPaint)

            textPaint.typeface = typeface(17, 400)
            textPaint.textSize = sp(17f)
            textPaint.color = cInk
            val fmRem = textPaint.fontMetrics
            val remBase = blockTop + capH + remH / 2f - (fmRem.ascent + fmRem.descent) / 2f
            val remStr = TextUtils.ellipsize(snapshot.lastReminder, textPaint, leftW, TextUtils.TruncateAt.END).toString()
            canvas.drawText(remStr, contentLeft + dp(2f), remBase, textPaint)

            drawTintedIcon(canvas, R.drawable.ic_down, contentRight - dp(11f), y + bannerH / 2f, 18f, cMuted)
            y += bannerH + dp(12f)
        } else if (!snapshot.hasNotes) {
            val bannerH = dp(56f)
            rectF.set(contentLeft, y, contentRight, y + bannerH)
            fillPaint.color = cCream
            canvas.drawRoundRect(rectF, dp(16f), dp(16f), fillPaint)

            val circleR = dp(20f)
            val playCx = contentLeft + dp(10f) + circleR
            val playCy = y + bannerH / 2f
            fillPaint.color = cHoney
            canvas.drawCircle(playCx, playCy, circleR, fillPaint)

            val triBox = dp(18f)
            val triLeft = playCx - triBox / 2f
            val triTop = playCy - triBox / 2f
            playPath.reset()
            playPath.moveTo(triLeft + triBox * 0.31f, triTop + dp(3f))
            playPath.lineTo(triLeft + triBox * 0.81f, triTop + triBox * 0.5f)
            playPath.lineTo(triLeft + triBox * 0.31f, triTop + triBox - dp(3f))
            playPath.close()
            fillPaint.color = cBrown
            canvas.drawPath(playPath, fillPaint)

            textPaint.typeface = typeface(17, 620)
            textPaint.textSize = sp(17f)
            textPaint.color = cInk
            textPaint.letterSpacing = 0f
            val fm = textPaint.fontMetrics
            val base = playCy - (fm.ascent + fm.descent) / 2f
            canvas.drawText(
                t("So geht eine Durchsicht", "Как сделать запись"),
                contentLeft + dp(62f),
                base,
                textPaint,
            )
            drawTintedIcon(canvas, R.drawable.ic_down, contentRight - dp(23f), playCy, 18f, cMuted, -90f)
            y += bannerH + dp(12f)
        }

        // 3. Save button at bottom above dock (54dp) + 12dp spacer
        val saveH = dp(54f)
        val saveTop = (dockTop - saveH).coerceAtLeast(y + dp(200f))
        val cardBottom = saveTop - dp(12f)

        // 4. Notebook Card
        val cardTop = y
        rectF.set(contentLeft, cardTop, contentRight, cardBottom)
        fillPaint.color = cCard
        canvas.drawRoundRect(rectF, dp(20f), dp(20f), fillPaint)
        strokePaint.color = cLine
        strokePaint.strokeWidth = dp(1f)
        canvas.drawRoundRect(rectF, dp(20f), dp(20f), strokePaint)
        hitCard.set(rectF)

        val innerPad = dp(17f)
        val innerLeft = contentLeft + innerPad
        val innerRight = contentRight - innerPad
        val innerW = (innerRight - innerLeft).coerceAtLeast(1f)

        // Date header + Bee icon
        val dateRowH = dp(44f)
        val dateRowTop = cardTop + innerPad
        val dateCy = dateRowTop + dateRowH / 2f
        textPaint.typeface = typeface(20, 650)
        textPaint.textSize = sp(20f)
        textPaint.color = cInk
        textPaint.letterSpacing = -0.03f
        val fmDate = textPaint.fontMetrics
        val dateBase = dateCy - (fmDate.ascent + fmDate.descent) / 2f
        canvas.drawText(todayText, innerLeft, dateBase, textPaint)
        drawTintedIcon(canvas, R.drawable.bee, innerRight - dp(22f), dateCy, 30f, null)

        // Bottom card toolbar (56dp mic button)
        val toolsH = dp(56f)
        val toolsBottom = cardBottom - innerPad
        val toolsTop = toolsBottom - toolsH
        val toolsCy = toolsTop + toolsH / 2f

        // Notebook ruled lines + text area
        val notesTop = dateRowTop + dateRowH + dp(12f)
        val notesBottom = (toolsTop - dp(12f)).coerceAtLeast(notesTop)
        if (notesBottom > notesTop) {
            canvas.save()
            canvas.clipRect(innerLeft, notesTop, innerRight, notesBottom)

            val step = sp(32f)
            strokePaint.color = cNotebookLine
            strokePaint.strokeWidth = dp(1f)
            var ly = notesTop + step - dp(1f)
            while (ly < notesBottom) {
                canvas.drawLine(innerLeft, ly, innerRight, ly, strokePaint)
                ly += step
            }

            textPaint.typeface = typeface(18, 400)
            textPaint.textSize = sp(18f)
            textPaint.letterSpacing = 0f
            val bodyText =
                if (snapshot.doneText.isNotEmpty()) {
                    textPaint.color = cInk
                    snapshot.doneText
                } else {
                    textPaint.color = cMuted
                    t("Was hast du heute gemacht?", "Что вы сделали сегодня?")
                }
            val sl =
                StaticLayout.Builder.obtain(bodyText, 0, bodyText.length, textPaint, innerW.roundToInt().coerceAtLeast(1))
                    .setAlignment(Layout.Alignment.ALIGN_NORMAL)
                    .setLineSpacing(step - (textPaint.fontMetrics.descent - textPaint.fontMetrics.ascent), 1f)
                    .setIncludePad(false)
                    .build()
            canvas.translate(innerLeft, notesTop + dp(4f))
            sl.draw(canvas)
            canvas.restore()
        }

        // Camera & Gallery buttons (36dp paper circle inside 44dp slot)
        val camCx = innerLeft + dp(22f)
        val imgCx = innerLeft + dp(44f + 2f + 22f)
        fillPaint.color = cPaper
        canvas.drawCircle(camCx, toolsCy, dp(18f), fillPaint)
        drawTintedIcon(canvas, R.drawable.ic_camera, camCx, toolsCy, 21f, cInk)
        canvas.drawCircle(imgCx, toolsCy, dp(18f), fillPaint)
        drawTintedIcon(canvas, R.drawable.ic_image, imgCx, toolsCy, 20f, cInk)

        // Honey Mic button (56dp circle)
        val micCx = innerRight - dp(28f)
        fillPaint.color = cHoney
        canvas.drawCircle(micCx, toolsCy, dp(28f), fillPaint)
        drawTintedIcon(canvas, R.drawable.ic_mic, micCx, toolsCy, 26f, cBrown)

        // 5. Save Button
        rectF.set(contentLeft, saveTop, contentRight, saveTop + saveH)
        fillPaint.color = if (snapshot.canSave) cHoney else cDisabled
        canvas.drawRoundRect(rectF, dp(17f), dp(17f), fillPaint)

        textPaint.typeface = typeface(17, 650)
        textPaint.textSize = sp(17f)
        textPaint.color = if (snapshot.canSave) cBrown else cMuted
        textPaint.letterSpacing = 0f
        val saveLabel = t("Eintrag speichern", "Сохранить запись")
        val saveW = textPaint.measureText(saveLabel)
        val fmSave = textPaint.fontMetrics
        canvas.drawText(
            saveLabel,
            contentLeft + (contentW - saveW) / 2f,
            saveTop + saveH / 2f - (fmSave.ascent + fmSave.descent) / 2f,
            textPaint,
        )

        // 6. Floating Bottom Dock
        val dockMaxW = dp(420f)
        val dockW = minOf(colW - dp(32f), dockMaxW)
        val dockLeft = colLeft + (colW - dockW) / 2f
        val dockPillTop = dockTop + dp(16f)
        val dockPillH = dp(60f)
        val dockRadius = dp(30f)

        rectF.set(dockLeft, dockPillTop, dockLeft + dockW, dockPillTop + dockPillH)
        fillPaint.color = cCard
        canvas.drawRoundRect(rectF, dockRadius, dockRadius, fillPaint)
        strokePaint.color = cLine
        strokePaint.strokeWidth = dp(1f)
        canvas.drawRoundRect(rectF, dockRadius, dockRadius, strokePaint)

        val dPad = dp(6f)
        val innerDockW = dockW - dPad * 2f
        val innerDockH = dockPillH - dPad * 2f
        val dTop = dockPillTop + dPad
        val dCy = dTop + innerDockH / 2f
        val gap = dp(3f)
        val slot = (innerDockW - dp(6f)) / 4.1f
        val wideW = slot * 2.1f
        val narrowW = slot

        // Active Honey pill (Tab 0: Durchsicht)
        val pillLeft = dockLeft + dPad
        rectF.set(pillLeft, dTop, pillLeft + wideW, dTop + innerDockH)
        fillPaint.color = cHoney
        canvas.drawRoundRect(rectF, innerDockH / 2f, innerDockH / 2f, fillPaint)

        val tab0Label = t("Durchsicht", "Осмотр")
        textPaint.typeface = typeface(15, 690)
        textPaint.textSize = sp(15f)
        textPaint.color = cBrown
        textPaint.letterSpacing = 0f
        val labelW = textPaint.measureText(tab0Label)
        val iconSz = dp(22f)
        val rowW = iconSz + dp(6f) + labelW
        val rowStart = pillLeft + (wideW - rowW) / 2f
        drawTintedIcon(canvas, R.drawable.ic_edit, rowStart + iconSz / 2f, dCy, 22f, cBrown)
        val fmDock = textPaint.fontMetrics
        canvas.drawText(
            tab0Label,
            rowStart + iconSz + dp(6f),
            dCy - (fmDock.ascent + fmDock.descent) / 2f,
            textPaint,
        )

        // Tab 1 (Journal) & Tab 2 (Völker)
        val t1Left = pillLeft + wideW + gap
        val t1Cx = t1Left + narrowW / 2f
        drawTintedIcon(canvas, R.drawable.ic_book, t1Cx, dCy, 22f, cMuted)
        hitTab1.set(t1Left, dockPillTop, t1Left + narrowW, dockPillTop + dockPillH)

        val t2Left = t1Left + narrowW + gap
        val t2Cx = t2Left + narrowW / 2f
        drawTintedIcon(canvas, R.drawable.ic_hive, t2Cx, dCy, 22f, cMuted)
        hitTab2.set(t2Left, dockPillTop, t2Left + narrowW, dockPillTop + dockPillH)
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        if (event.action == MotionEvent.ACTION_UP) {
            val x = event.x
            val y = event.y
            when {
                hitTab1.contains(x, y) -> onEarlyTap(EarlyTap.TabJournal)
                hitTab2.contains(x, y) -> onEarlyTap(EarlyTap.TabHives)
                hitSettings.contains(x, y) -> onEarlyTap(EarlyTap.Settings)
                hitHeader.contains(x, y) -> onEarlyTap(EarlyTap.HivePicker)
                hitCard.contains(x, y) -> onEarlyTap(EarlyTap.FocusNotes)
            }
            return true
        }
        return event.action == MotionEvent.ACTION_DOWN
    }
}
