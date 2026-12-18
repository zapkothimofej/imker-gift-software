package imker.android

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.net.Uri
import androidx.compose.runtime.Immutable
import androidx.room.*
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.security.MessageDigest

internal val Draft.remainingPhotoSlots get() = (3 - photos.size).coerceAtLeast(0)

// Keep rows well below Android's CursorWindow limit, even for long journals.
@Entity(primaryKeys = ["owner", "part"])
data class Piece(val owner: String, val part: Int, val bytes: ByteArray)

@Dao
abstract class Books {
    @Query("SELECT EXISTS(SELECT 1 FROM Piece WHERE owner != '' AND owner != :account)")
    abstract suspend fun hasOtherAccount(account: String): Boolean

    @Query("SELECT * FROM Piece WHERE owner=:owner ORDER BY part")
    abstract suspend fun pieces(owner: String): List<Piece>

    @Query("DELETE FROM Piece WHERE owner=:owner AND part >= :from")
    abstract suspend fun trim(owner: String, from: Int)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    abstract suspend fun insert(parts: List<Piece>)

    @Transaction
    open suspend fun save(owner: String, raw: ByteArray) {
        val parts =
            raw.indices.step(256000).mapIndexed { i, start ->
                Piece(owner, i, raw.copyOfRange(start, minOf(start + 256000, raw.size)))
            }
        insert(parts)
        trim(owner, parts.size)
    }
}

@Database(entities = [Piece::class], version = 1, exportSchema = false)
abstract class Library : RoomDatabase() {
    abstract fun books(): Books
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
        val n =
            Note(hive.id, draft.done.trim(), draft.next.trim(), draft.photos.size.takeIf { it > 0 })
        require(n.done.isNotBlank() || n.next.isNotBlank() || draft.photos.isNotEmpty())
        val result =
            commit(journal.copy(notes = listOf(n) + journal.notes)).copy(drafts = drafts - hive.id)
        return if (draft.photos.isEmpty()) result
        else result.copy(albums = albums + (n.id to draft.photos), uploads = uploads + n.id)
    }
}

private val uuidRegex = Regex("[a-f0-9-]{36}")

class Storage(val context: Context, val owner: String, daoProvider: () -> Books) {
    val dao: Books by lazy(LazyThreadSafetyMode.SYNCHRONIZED, daoProvider)

    private val ownerHash =
        MessageDigest.getInstance("SHA-256").digest(owner.toByteArray()).joinToString("") {
            "%02x".format(it)
        }

    private val dir = File(context.filesDir, "pictures/$ownerHash")
    private val fastFile = File(context.filesDir, "books/$ownerHash.json")

    fun image(id: String): File {
        require(uuidRegex.matches(id))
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
            for (q in listOf(80, 65, 50)) {
                val out = ByteArrayOutputStream(128 * 1024)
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
        retired.addAll(previous.photos() - next.photos())
    }

    fun afterCommit(current: Book) {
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
        } catch (_: Exception) {}
    }

    suspend fun saveBook(value: Book) {
        val out = ByteArrayOutputStream(16 * 1024)
        FastBookCodec.write(value, out)
        val raw = out.toByteArray()
        dao.save(owner, raw)
        writeFastMirror(raw)
    }

    suspend fun load(): Book {
        if (fastFile.isFile) {
            val cached =
                runCatching {
                    fastFile.inputStream().buffered().use { FastBookCodec.read(it) }.let { b ->
                        b.copy(journal = b.journal.validate())
                    }
                }.getOrNull()
            if (cached != null) return cached
            fastFile.delete()
        }
        val rows = dao.pieces(owner)
        if (rows.isNotEmpty()) {
            val total = rows.sumOf { it.bytes.size }
            val raw =
                if (rows.size == 1) {
                    require(rows[0].part == 0)
                    rows[0].bytes
                } else {
                    val bytes = ByteArrayOutputStream(total)
                    rows.forEachIndexed { i, p ->
                        require(i == p.part)
                        bytes.write(p.bytes)
                    }
                    bytes.toByteArray()
                }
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
        get() = File(context.filesDir, "SQLite/ExpoSQLiteStorage").isFile

    fun legacy(seat: String? = null): Journal? {
        val file = File(context.filesDir, "SQLite/ExpoSQLiteStorage")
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

private fun Book.photos() = (albums.values.flatten() + previousAlbums.orEmpty().values.flatten() +
        drafts.values.flatMap { it.photos }).toSet()

// Keep guest drafts private. A repeated import must not queue existing photos again.
internal fun Book.importBook(source: Book): Book {
    val merged =
        if (
            !dirty &&
                revision == 0 &&
                journal in listOf(Journal.initial, Journal.localInitial) &&
                drafts.isEmpty()
        )
            source.journal
        else journal.mergeCopy(source.journal)
    require(merged.encode().toString().toByteArray().size <= 3999000)
    val add = source.albums - albums.keys
    return copy(
        journal = merged,
        dirty = dirty || merged != journal,
        albums = albums + add,
        uploads = uploads + add.keys,
    )
}
