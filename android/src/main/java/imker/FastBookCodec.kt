package imker.android

import com.google.gson.stream.JsonReader
import com.google.gson.stream.JsonToken
import com.google.gson.stream.JsonWriter
import java.io.InputStream
import java.io.InputStreamReader
import java.io.OutputStream
import java.io.OutputStreamWriter

// Zero-reflection streaming codec for Book persistence so cold start never initializes Gson reflection.
internal object FastBookCodec {
    fun write(book: Book, out: OutputStream) {
        JsonWriter(OutputStreamWriter(out, Charsets.UTF_8)).use { w ->
            w.isHtmlSafe = false
            writeBook(w, book)
        }
    }

    fun writeJournalWire(journal: Journal, out: OutputStream) {
        JsonWriter(OutputStreamWriter(out, Charsets.UTF_8)).use { w ->
            w.isHtmlSafe = false
            w.serializeNulls = true
            writeJournalWireTo(w, journal)
        }
    }

    fun fitsWireLimit(journal: Journal, limit: Long): Boolean {
        val sink = LimitOutputStream(limit)
        return try {
            writeJournalWire(journal, sink)
            true
        } catch (_: LimitExceeded) {
            false
        }
    }

    private object LimitExceeded : RuntimeException()

    private class LimitOutputStream(private val limit: Long) : OutputStream() {
        private var count = 0L

        override fun write(b: Int) {
            if (++count > limit) throw LimitExceeded
        }

        override fun write(b: ByteArray, off: Int, len: Int) {
            count += len
            if (count > limit) throw LimitExceeded
        }
    }

    fun read(input: InputStream): Book =
        JsonReader(InputStreamReader(input, Charsets.UTF_8)).use { r -> readBook(r) }

    private fun writeBook(w: JsonWriter, b: Book) {
        w.beginObject()
        w.name("journal"); writeJournal(w, b.journal)
        w.name("selected").value(b.selected)
        w.name("drafts"); w.beginObject()
        for ((k, v) in b.drafts) { w.name(k); writeDraft(w, v) }
        w.endObject()
        w.name("albums"); writeAlbums(w, b.albums)
        w.name("uploads"); w.beginArray()
        for (u in b.uploads) w.value(u)
        w.endArray()
        w.name("revision").value(b.revision)
        w.name("dirty").value(b.dirty)
        w.name("ready").value(b.ready)
        b.previous?.let { w.name("previous"); writeJournal(w, it) }
        b.previousAlbums?.let { w.name("previousAlbums"); writeAlbums(w, it) }
        w.endObject()
    }

    private fun writeAlbums(w: JsonWriter, albums: Map<String, List<String>>) {
        w.beginObject()
        for ((k, ids) in albums) {
            w.name(k); w.beginArray()
            for (id in ids) w.value(id)
            w.endArray()
        }
        w.endObject()
    }

    private fun writeDraft(w: JsonWriter, d: Draft) {
        w.beginObject()
        w.name("done").value(d.done)
        w.name("next").value(d.next)
        w.name("photos"); w.beginArray()
        for (p in d.photos) w.value(p)
        w.endArray()
        w.name("dictated").value(d.dictated)
        d.original?.let { w.name("original").value(it) }
        w.endObject()
    }

    private fun writeJournal(w: JsonWriter, j: Journal) {
        w.beginObject()
        w.name("hives"); w.beginArray()
        for (h in j.hives) {
            w.beginObject()
            w.name("name").value(h.name)
            w.name("id").value(h.id)
            w.name("changes"); writeChanges(w, h.changes)
            w.endObject()
        }
        w.endArray()
        w.name("notes"); w.beginArray()
        for (n in j.notes) {
            w.beginObject()
            w.name("hiveId").value(n.hiveId)
            w.name("done").value(n.done)
            w.name("next").value(n.next)
            n.photoCount?.let { w.name("photoCount").value(it) }
            w.name("id").value(n.id)
            w.name("createdAt").value(n.createdAt)
            w.name("changes"); writeChanges(w, n.changes)
            w.endObject()
        }
        w.endArray()
        w.endObject()
    }

    private fun writeJournalWireTo(w: JsonWriter, j: Journal) {
        w.beginObject()
        w.name("hives"); w.beginArray()
        for (h in j.hives) {
            w.beginObject()
            w.name("name").value(h.name)
            w.name("id").value(h.id)
            w.name("changes"); writeChangesWire(w, h.changes)
            w.endObject()
        }
        w.endArray()
        w.name("notes"); w.beginArray()
        for (n in j.notes) {
            w.beginObject()
            w.name("hiveId").value(n.hiveId)
            w.name("done").value(n.done)
            w.name("next").value(n.next)
            n.photoCount?.let { w.name("photoCount").value(it) }
            w.name("id").value(n.id)
            w.name("createdAt").value(n.createdAt)
            w.name("changes"); writeChangesWire(w, n.changes)
            w.endObject()
        }
        w.endArray()
        w.endObject()
    }

    private fun writeChangesWire(w: JsonWriter, changes: List<Change>) {
        w.beginArray()
        for (c in changes) {
            w.beginObject()
            w.name("kind").value(c.kind)
            w.name("sequence").value(c.sequence)
            w.name("name"); if (c.name != null) w.value(c.name) else w.nullValue()
            w.name("site")
            val s = c.site
            if (s != null) {
                w.beginObject()
                w.name("name").value(s.name)
                w.name("address").value(s.address)
                w.name("point")
                val p = s.point
                if (p != null) {
                    w.beginObject()
                    w.name("lat").value(p.lat)
                    w.name("lng").value(p.lng)
                    w.endObject()
                } else w.nullValue()
                w.endObject()
            } else w.nullValue()
            w.name("done"); if (c.done != null) w.value(c.done) else w.nullValue()
            w.name("next"); if (c.next != null) w.value(c.next) else w.nullValue()
            w.name("id").value(c.id)
            w.name("at").value(c.at)
            w.endObject()
        }
        w.endArray()
    }

    private fun writeChanges(w: JsonWriter, changes: List<Change>) {
        w.beginArray()
        for (c in changes) {
            w.beginObject()
            w.name("kind").value(c.kind)
            w.name("sequence").value(c.sequence)
            c.name?.let { w.name("name").value(it) }
            c.site?.let { s ->
                w.name("site"); w.beginObject()
                w.name("name").value(s.name)
                w.name("address").value(s.address)
                s.point?.let { p ->
                    w.name("point"); w.beginObject()
                    w.name("lat").value(p.lat)
                    w.name("lng").value(p.lng)
                    w.endObject()
                }
                w.endObject()
            }
            c.done?.let { w.name("done").value(it) }
            c.next?.let { w.name("next").value(it) }
            w.name("id").value(c.id)
            w.name("at").value(c.at)
            w.endObject()
        }
        w.endArray()
    }

    private fun readBook(r: JsonReader): Book {
        var journal = Journal.initial
        var selected = "hive-1"
        var drafts: Map<String, Draft> = emptyMap()
        var albums: Map<String, List<String>> = emptyMap()
        var uploads: Set<String> = emptySet()
        var revision = 0
        var dirty = false
        var ready = true
        var previous: Journal? = null
        var previousAlbums: Map<String, List<String>>? = null
        r.beginObject()
        while (r.hasNext()) {
            when (r.nextName()) {
                "journal" -> journal = readJournal(r)
                "selected" -> selected = r.nextString()
                "drafts" -> drafts = readDrafts(r)
                "albums" -> albums = readAlbums(r)
                "uploads" -> uploads = readStringSet(r)
                "revision" -> revision = r.nextInt()
                "dirty" -> dirty = r.nextBoolean()
                "ready" -> ready = r.nextBoolean()
                "previous" ->
                    previous =
                        if (r.peek() == JsonToken.NULL) { r.nextNull(); null }
                        else readJournal(r)
                "previousAlbums" ->
                    previousAlbums =
                        if (r.peek() == JsonToken.NULL) { r.nextNull(); null }
                        else readAlbums(r)
                else -> r.skipValue()
            }
        }
        r.endObject()
        return Book(
            journal = journal,
            selected = selected,
            drafts = drafts,
            albums = albums,
            uploads = uploads,
            revision = revision,
            dirty = dirty,
            ready = ready,
            previous = previous,
            previousAlbums = previousAlbums,
        )
    }

    private fun readDrafts(r: JsonReader): Map<String, Draft> {
        val out = LinkedHashMap<String, Draft>()
        r.beginObject()
        while (r.hasNext()) out[r.nextName()] = readDraft(r)
        r.endObject()
        return out
    }

    private fun readDraft(r: JsonReader): Draft {
        var done = ""
        var next = ""
        var photos: List<String> = emptyList()
        var dictated = false
        var original: String? = null
        r.beginObject()
        while (r.hasNext()) {
            when (r.nextName()) {
                "done" -> done = r.nextString()
                "next" -> next = r.nextString()
                "photos" -> photos = readStringList(r)
                "dictated" -> dictated = r.nextBoolean()
                "original" ->
                    original =
                        if (r.peek() == JsonToken.NULL) { r.nextNull(); null }
                        else r.nextString()
                else -> r.skipValue()
            }
        }
        r.endObject()
        return Draft(done, next, photos, dictated, original)
    }

    private fun readAlbums(r: JsonReader): Map<String, List<String>> {
        val out = LinkedHashMap<String, List<String>>()
        r.beginObject()
        while (r.hasNext()) out[r.nextName()] = readStringList(r)
        r.endObject()
        return out
    }

    private fun readStringList(r: JsonReader): List<String> {
        r.beginArray()
        if (!r.hasNext()) {
            r.endArray()
            return emptyList()
        }
        val out = ArrayList<String>()
        while (r.hasNext()) out.add(r.nextString())
        r.endArray()
        return out
    }

    private fun readStringSet(r: JsonReader): Set<String> {
        r.beginArray()
        if (!r.hasNext()) {
            r.endArray()
            return emptySet()
        }
        val out = LinkedHashSet<String>()
        while (r.hasNext()) out.add(r.nextString())
        r.endArray()
        return out
    }

    private fun readJournal(r: JsonReader): Journal {
        var hives: List<Hive> = emptyList()
        var notes: List<Note> = emptyList()
        r.beginObject()
        while (r.hasNext()) {
            when (r.nextName()) {
                "hives" -> hives = readHives(r)
                "notes" -> notes = readNotes(r)
                else -> r.skipValue()
            }
        }
        r.endObject()
        return Journal(hives, notes)
    }

    private fun readHives(r: JsonReader): List<Hive> {
        val out = ArrayList<Hive>()
        r.beginArray()
        while (r.hasNext()) {
            var name = ""
            var id = ""
            var changes: List<Change> = emptyList()
            r.beginObject()
            while (r.hasNext()) {
                when (r.nextName()) {
                    "name" -> name = r.nextString()
                    "id" -> id = r.nextString()
                    "changes" -> changes = readChanges(r)
                    else -> r.skipValue()
                }
            }
            r.endObject()
            out.add(Hive(name, id, changes))
        }
        r.endArray()
        return out
    }

    private fun readNotes(r: JsonReader): List<Note> {
        r.beginArray()
        if (!r.hasNext()) {
            r.endArray()
            return emptyList()
        }
        val hiveIds = HashMap<String, String>(16)
        val out = ArrayList<Note>()
        while (r.hasNext()) {
            var hiveId = ""
            var done = ""
            var next = ""
            var photoCount: Int? = null
            var id = ""
            var createdAt = ""
            var changes: List<Change> = emptyList()
            r.beginObject()
            while (r.hasNext()) {
                when (r.nextName()) {
                    "hiveId" -> {
                        val raw = r.nextString()
                        hiveId = hiveIds.getOrPut(raw) { raw }
                    }
                    "done" -> done = r.nextString()
                    "next" -> next = r.nextString()
                    "photoCount" ->
                        photoCount =
                            if (r.peek() == JsonToken.NULL) { r.nextNull(); null }
                            else r.nextInt()
                    "id" -> id = r.nextString()
                    "createdAt" -> createdAt = r.nextString()
                    "changes" -> changes = readChanges(r)
                    else -> r.skipValue()
                }
            }
            r.endObject()
            out.add(Note(hiveId, done, next, photoCount, id, createdAt, changes))
        }
        r.endArray()
        return out
    }

    private fun internKind(raw: String): String =
        when (raw) {
            "edit" -> "edit"
            "delete" -> "delete"
            "restore" -> "restore"
            "rename" -> "rename"
            "archive" -> "archive"
            "move" -> "move"
            else -> raw
        }

    private fun readChanges(r: JsonReader): List<Change> {
        r.beginArray()
        if (!r.hasNext()) {
            r.endArray()
            return emptyList()
        }
        val out = ArrayList<Change>()
        while (r.hasNext()) {
            var kind = ""
            var sequence = 0
            var name: String? = null
            var site: Site? = null
            var done: String? = null
            var next: String? = null
            var id = ""
            var at = ""
            r.beginObject()
            while (r.hasNext()) {
                when (r.nextName()) {
                    "kind" -> kind = internKind(r.nextString())
                    "sequence" -> sequence = r.nextInt()
                    "name" ->
                        name =
                            if (r.peek() == JsonToken.NULL) { r.nextNull(); null }
                            else r.nextString()
                    "site" ->
                        site =
                            if (r.peek() == JsonToken.NULL) { r.nextNull(); null }
                            else readSite(r)
                    "done" ->
                        done =
                            if (r.peek() == JsonToken.NULL) { r.nextNull(); null }
                            else r.nextString()
                    "next" ->
                        next =
                            if (r.peek() == JsonToken.NULL) { r.nextNull(); null }
                            else r.nextString()
                    "id" -> id = r.nextString()
                    "at" -> at = r.nextString()
                    else -> r.skipValue()
                }
            }
            r.endObject()
            out.add(Change(kind, sequence, name, site, done, next, id, at))
        }
        r.endArray()
        return out
    }

    private fun readSite(r: JsonReader): Site {
        var name = ""
        var address = ""
        var point: Point? = null
        r.beginObject()
        while (r.hasNext()) {
            when (r.nextName()) {
                "name" -> name = r.nextString()
                "address" -> address = r.nextString()
                "point" ->
                    point =
                        if (r.peek() == JsonToken.NULL) { r.nextNull(); null }
                        else readPoint(r)
                else -> r.skipValue()
            }
        }
        r.endObject()
        return Site(name, address, point)
    }

    private fun readPoint(r: JsonReader): Point {
        var lat = 0.0
        var lng = 0.0
        r.beginObject()
        while (r.hasNext()) {
            when (r.nextName()) {
                "lat" -> lat = r.nextDouble()
                "lng" -> lng = r.nextDouble()
                else -> r.skipValue()
            }
        }
        r.endObject()
        return Point(lat, lng)
    }
}
