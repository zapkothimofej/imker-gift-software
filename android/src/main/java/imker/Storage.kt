package imker.android

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.net.Uri
import androidx.compose.runtime.Immutable
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileNotFoundException
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap
import java.util.zip.CRC32

internal val Draft.remainingPhotoSlots get() = (3 - photos.size).coerceAtLeast(0)

// Keep rows well below Android's CursorWindow limit, even for long journals.
data class Piece(val owner: String, val part: Int, val bytes: ByteArray)

interface Books {
    suspend fun hasOtherAccount(account: String): Boolean
    suspend fun pieces(owner: String): List<Piece>
    suspend fun save(owner: String, raw: ByteArray)
}

// Drop-in replacement for the single-table Room database ("journal.db", table "Piece").
// Preserves the exact table schema and user_version = 1 so existing Room installations upgrade seamlessly.
class BooksDb(context: Context) : SQLiteOpenHelper(context, "journal.db", null, 1), Books {
    private val chunkHashes = ConcurrentHashMap<String, LongArray>()

    init {
        setWriteAheadLoggingEnabled(true)
    }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            "CREATE TABLE IF NOT EXISTS `Piece` (`owner` TEXT NOT NULL, `part` INTEGER NOT NULL, `bytes` BLOB NOT NULL, PRIMARY KEY(`owner`, `part`))"
        )
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit

    override suspend fun hasOtherAccount(account: String): Boolean {
        val db = readableDatabase
        db.rawQuery("SELECT 1 FROM Piece WHERE owner != '' AND owner != ? LIMIT 1", arrayOf(account)).use {
            return it.moveToFirst()
        }
    }

    override suspend fun pieces(owner: String): List<Piece> = piecesSync(owner)

    fun piecesSync(owner: String): List<Piece> {
        val db = readableDatabase
        val out = ArrayList<Piece>(4)
        db.rawQuery("SELECT part, bytes FROM Piece WHERE owner = ? ORDER BY part", arrayOf(owner)).use { c ->
            while (c.moveToNext()) out.add(Piece(owner, c.getInt(0), c.getBlob(1)))
        }
        return out
    }

    override suspend fun save(owner: String, raw: ByteArray) {
        val chunkSize = 256000
        val count = ((raw.size + chunkSize - 1) / chunkSize).coerceAtLeast(1)
        val prevHashes = chunkHashes[owner]
        val nextHashes = LongArray(count)
        val crc = CRC32()
        val db = writableDatabase
        db.beginTransaction()
        try {
            val cv = ContentValues(3)
            for (i in 0 until count) {
                val start = i * chunkSize
                val end = minOf(start + chunkSize, raw.size)
                val len = end - start
                crc.reset()
                crc.update(raw, start, len)
                val hash = (crc.value shl 20) xor len.toLong()
                nextHashes[i] = hash
                if (prevHashes != null && i < prevHashes.size && prevHashes[i] == hash) continue
                cv.clear()
                cv.put("owner", owner)
                cv.put("part", i)
                cv.put("bytes", if (start == 0 && end == raw.size) raw else raw.copyOfRange(start, end))
                db.insertWithOnConflict("Piece", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
            }
            if (prevHashes == null || prevHashes.size > count) {
                db.delete("Piece", "owner = ? AND part >= ?", arrayOf(owner, count.toString()))
            }
            db.setTransactionSuccessful()
            chunkHashes[owner] = nextHashes
        } finally {
            db.endTransaction()
        }
    }
}

@Immutable
data class Book(
    val journal: Journal = Journal.initial,
    val selected: String = "hive-1",
    val drafts: Map<String, Draft> = emptyMap(),
    val albums: Map<String, List<String>> = emptyMap(),
    val uploads: Set<String> = emptySet(),
    val revision: Int = 0,
    val dirty: Boolean = false,
    val ready: Boolean = true,
    val previous: Journal? = null,
    val previousAlbums: Map<String, List<String>>? = null,
) {
    val hive
        get() = journal.active.find { it.id == selected } ?: journal.active.first()

    val draft
        get() = drafts[hive.id] ?: Draft()

    fun edit(d: Draft) = copy(drafts = drafts + (hive.id to d))

    fun keepPrevious(old: Book): Book =
        if (journal == old.journal) this
        else copy(previous = old.journal, previousAlbums = old.albums)

    fun commit(j: Journal) = copy(journal = j, dirty = true)

    fun save(): Book {
        val h = hive
        val d = drafts[h.id] ?: Draft()
        val n = Note(h.id, d.done.trim(), d.next.trim(), d.photos.size.takeIf { it > 0 })
        require(n.done.isNotBlank() || n.next.isNotBlank() || d.photos.isNotEmpty())
        val result =
            commit(journal.copy(notes = listOf(n) + journal.notes)).copy(drafts = drafts - h.id)
        return if (d.photos.isEmpty()) result
        else result.copy(albums = albums + (n.id to d.photos), uploads = uploads + n.id)
    }
}

private const val EMPTY_OWNER_HASH =
    "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"

private val HEX_DIGITS = "0123456789abcdef".toCharArray()

private fun sha256Hex(value: String): String {
    if (value.isEmpty()) return EMPTY_OWNER_HASH
    val digest = MessageDigest.getInstance("SHA-256").digest(value.toByteArray())
    val chars = CharArray(digest.size * 2)
    for (i in digest.indices) {
        val v = digest[i].toInt() and 0xFF
        chars[i * 2] = HEX_DIGITS[v ushr 4]
        chars[i * 2 + 1] = HEX_DIGITS[v and 0x0F]
    }
    return String(chars)
}

private fun isUuid(id: String): Boolean {
    if (id.length != 36) return false
    for (i in 0 until 36) {
        val c = id[i]
        if (c != '-' && c !in '0'..'9' && c !in 'a'..'f') return false
    }
    return true
}

class Storage(val context: Context, val owner: String, daoProvider: () -> Books) {
    val dao: Books by lazy(LazyThreadSafetyMode.SYNCHRONIZED, daoProvider)

    private val ownerHash = sha256Hex(owner)
    private val filesDir = context.filesDir
    private val dir = File(filesDir, "pictures/$ownerHash")
    private val fastFile = File(filesDir, "books/$ownerHash.json")
    @Volatile private var lastBookSize = 16 * 1024

    fun image(id: String): File {
        require(isUuid(id))
        return File(dir, "$id.jpg")
    }

    fun write(bytes: ByteArray): String {
        require(bytes.size in 4..1500000 && bytes[0] == (-1).toByte() && bytes[1] == (-40).toByte())
        dir.mkdirs()
        return uid().also { image(it).writeBytes(bytes) }
    }

    fun photo(uri: Uri): String {
        val bitmap =
            ImageDecoder.decodeBitmap(ImageDecoder.createSource(context.contentResolver, uri)) {
                decoder,
                info,
                _ ->
                decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
                val scale = maxOf(info.size.height, info.size.width) / 1440f
                if (scale > 1)
                    decoder.setTargetSize(
                        (info.size.width / scale).toInt().coerceAtLeast(1),
                        (info.size.height / scale).toInt().coerceAtLeast(1),
                    )
            }
        try {
            val out = ByteArrayOutputStream(128 * 1024)
            for (q in intArrayOf(80, 65, 50)) {
                out.reset()
                if (bitmap.compress(Bitmap.CompressFormat.JPEG, q, out) && out.size() <= 1500000)
                    return write(out.toByteArray())
            }
            error("JPEG")
        } finally {
            bitmap.recycle()
        }
    }

    // Only delete superseded attachments after the new journal has been committed.
    private val retired = mutableSetOf<String>()

    fun retire(previous: Book, next: Book) {
        if (
            previous.albums === next.albums &&
                previous.previousAlbums === next.previousAlbums &&
                previous.drafts === next.drafts
        )
            return
        val prevPhotos = previous.photos()
        if (prevPhotos.isEmpty()) return
        val nextPhotos = next.photos()
        for (id in prevPhotos) if (id !in nextPhotos) retired.add(id)
    }

    fun afterCommit(current: Book) {
        if (retired.isEmpty()) return
        val keep = current.photos()
        retired.removeAll { id ->
            id in keep || runCatching { image(id).delete() }.getOrDefault(false)
        }
    }

    private fun writeFastMirror(bytes: ByteArray) {
        try {
            fastFile.parentFile?.mkdirs()
            val tmp = File(fastFile.parentFile, "$ownerHash.tmp")
            tmp.writeBytes(bytes)
            if (!tmp.renameTo(fastFile)) {
                fastFile.writeBytes(bytes)
                tmp.delete()
            }
        } catch (_: Exception) {
            // A stale mirror would win over newer SQLite rows on the next load.
            fastFile.delete()
        }
    }

    suspend fun saveBook(value: Book) {
        val out = ByteArrayOutputStream(lastBookSize + 4096)
        FastBookCodec.write(value, out)
        val raw = out.toByteArray()
        lastBookSize = raw.size
        // Invalidate first: if the process dies after the SQLite write, load() must not return the old mirror.
        fastFile.delete()
        dao.save(owner, raw)
        writeFastMirror(raw)
    }

    fun loadSync(): Book {
        try {
            val cached = fastFile.inputStream().use { FastBookCodec.read(it) }
            lastBookSize = fastFile.length().toInt().coerceAtLeast(16 * 1024)
            return cached
        } catch (_: FileNotFoundException) {
            // Fall through to durable SQLite database.
        } catch (_: Exception) {
            fastFile.delete()
        }
        val rows = (dao as BooksDb).piecesSync(owner)
        return finishLoad(rows)
    }

    suspend fun load(): Book {
        try {
            val cached = fastFile.inputStream().use { FastBookCodec.read(it) }
            lastBookSize = fastFile.length().toInt().coerceAtLeast(16 * 1024)
            return cached
        } catch (_: FileNotFoundException) {
            // Fall through to durable SQLite database.
        } catch (_: Exception) {
            fastFile.delete()
        }
        val rows = dao.pieces(owner)
        return finishLoad(rows)
    }

    private fun finishLoad(rows: List<Piece>): Book {
        if (rows.isNotEmpty()) {
            val raw =
                if (rows.size == 1) {
                    require(rows[0].part == 0)
                    rows[0].bytes
                } else {
                    val total = rows.sumOf { it.bytes.size }
                    val merged = ByteArray(total)
                    var pos = 0
                    rows.forEachIndexed { i, p ->
                        require(i == p.part)
                        System.arraycopy(p.bytes, 0, merged, pos, p.bytes.size)
                        pos += p.bytes.size
                    }
                    merged
                }
            lastBookSize = raw.size
            val b = FastBookCodec.read(ByteArrayInputStream(raw))
            val validated = b.copy(journal = b.journal.validate())
            writeFastMirror(raw)
            return validated
        }
        if (owner.isEmpty())
            legacy()?.let {
                return Book(it, it.active.first().id, dirty = true)
            }
        val initial = if (owner.isEmpty()) Book(Journal.localInitial) else Book(ready = false)
        if (owner.isEmpty()) {
            val out = ByteArrayOutputStream(4 * 1024)
            FastBookCodec.write(initial, out)
            writeFastMirror(out.toByteArray())
        }
        return initial
    }

    // Expo SQLite KV stores remain intact. Never guess which account owns a seat.
    val hasLegacy
        get() = File(filesDir, "SQLite/ExpoSQLiteStorage").isFile

    fun legacy(seat: String? = null): Journal? {
        val file = File(filesDir, "SQLite/ExpoSQLiteStorage")
        if (file.isFile) {
            SQLiteDatabase.openDatabase(file.path, null, SQLiteDatabase.OPEN_READONLY).use { db ->
                db.rawQuery(
                        "SELECT name FROM sqlite_master WHERE type='table' AND name='storage'",
                        null,
                    )
                    .use {
                        if (it.moveToFirst())
                            db.rawQuery(
                                    "SELECT value FROM storage WHERE key=?",
                                    arrayOf("imker-pwa-state-v1" + (seat?.let { ".$it" } ?: "")),
                                )
                                .use { row ->
                                    if (row.moveToFirst()) return Journal.decode(row.getString(0))
                                }
                    }
            }
        }
        return null
    }
}

fun Book.withoutHive(h: Hive): Book {
    require(h in journal.active && journal.active.size > 1)
    val ids = journal.notes.filter { it.hiveId == h.id }.map { it.id }.toSet()
    val remaining =
        journal.copy(hives = journal.hives - h, notes = journal.notes.filterNot { it.id in ids })
    return commit(remaining)
        .copy(
            selected = if (selected == h.id) remaining.active.first().id else selected,
            drafts = drafts - h.id,
            albums = albums - ids,
            uploads = uploads - ids,
        )
}

private fun Book.photos(): Set<String> {
    if (albums.isEmpty() && previousAlbums.isNullOrEmpty() && drafts.isEmpty()) return emptySet()
    val out = HashSet<String>()
    for (ids in albums.values) out.addAll(ids)
    previousAlbums?.values?.forEach { out.addAll(it) }
    for (d in drafts.values) if (d.photos.isNotEmpty()) out.addAll(d.photos)
    return out
}

// Keep guest drafts private. A repeated import must not queue existing photos again.
internal fun Book.importBook(source: Book): Book {
    val merged =
        if (
            !dirty &&
                revision == 0 &&
                (journal == Journal.initial || journal == Journal.localInitial) &&
                drafts.isEmpty()
        )
            source.journal
        else journal.mergeCopy(source.journal)
    require(FastBookCodec.fitsWireLimit(merged, 3999000L))
    val add = source.albums - albums.keys
    return copy(
        journal = merged,
        dirty = dirty || merged != journal,
        albums = albums + add,
        uploads = uploads + add.keys,
    )
}
