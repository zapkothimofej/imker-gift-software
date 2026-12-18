package imker.android

import androidx.compose.runtime.Immutable
import com.google.gson.GsonBuilder
import com.google.gson.JsonObject
import java.time.Instant
import java.time.LocalDate
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

val json by lazy { GsonBuilder().disableHtmlEscaping().create() }
val wire by lazy { GsonBuilder().disableHtmlEscaping().serializeNulls().create() }

fun uid() = UUID.randomUUID().toString()

fun timestamp() = Instant.ofEpochMilli(System.currentTimeMillis()).toString()

@Immutable
data class Point(val lat: Double, val lng: Double)

@Immutable
data class Site(val name: String, val address: String, val point: Point?)

@Immutable
data class Change(
    val kind: String,
    val sequence: Int,
    val name: String? = null,
    val site: Site? = null,
    val done: String? = null,
    val next: String? = null,
    val id: String = uid(),
    val at: String = timestamp(),
)

@Immutable
data class Hive(
    val name: String,
    val id: String = "hive-" + uid(),
    val changes: List<Change> = emptyList(),
) {
    val title
        get() = changes.lastOrNull { it.kind == "rename" }?.name ?: name

    val site
        get() = changes.lastOrNull { it.kind == "move" }?.site

    val archived
        get() =
            changes.lastOrNull { it.kind == "archive" || it.kind == "restore" }?.kind == "archive"

    fun change(kind: String, name: String? = null, site: Site? = null): Hive {
        val last = changes.lastOrNull { (it.kind == "move") == (kind == "move") }
        return copy(
            changes =
                (changes + Change(kind, (last?.sequence ?: 0) + 1, name, site)).sortedWith(order)
        )
    }
}

@Immutable
data class Note(
    val hiveId: String,
    val done: String,
    val next: String,
    val photoCount: Int? = null,
    val id: String = "note-" + System.currentTimeMillis() + "-" + uid().replace("-", ""),
    val createdAt: String = timestamp(),
    val changes: List<Change> = emptyList(),
) {
    val deleted
        get() = changes.lastOrNull { it.kind != "edit" }?.kind == "delete"

    val work
        get() = changes.lastOrNull { it.kind == "edit" }?.done ?: done

    val plan
        get() = changes.lastOrNull { it.kind == "edit" }?.next ?: next

    fun change(kind: String, done: String? = null, next: String? = null) =
        copy(
            changes =
                changes +
                    Change(
                        kind,
                        (changes.lastOrNull()?.sequence ?: 0) + 1,
                        done = done,
                        next = next,
                    )
        )
}

private val order =
    compareBy<Change>({ it.sequence }, { it.kind == "delete" || it.kind == "archive" }, { it.id })

private const val INSTANT_CACHE_MAX = 16_384
@Volatile private var instantCachePrev = ConcurrentHashMap<String, Instant>(256)
@Volatile private var instantCacheCurr = ConcurrentHashMap<String, Instant>(256)

internal fun isPhotoNoteId(id: String): Boolean {
    if (!id.startsWith("note-") || id.length > 100) return false
    var i = 5
    var digits = 0
    while (i < id.length && id[i] in '0'..'9') { i++; digits++ }
    if (digits == 0 || i >= id.length || id[i] != '-') return false
    i++
    var hex = 0
    while (i < id.length) {
        val c = id[i++]
        if (c !in '0'..'9' && c !in 'a'..'f') return false
        hex++
    }
    return hex > 0
}

internal fun journalInstant(s: String): Instant {
    instantCacheCurr[s]?.let { return it }
    instantCachePrev[s]?.let {
        instantCacheCurr.putIfAbsent(s, it)
        return it
    }
    val parsed =
        runCatching { Instant.parse(s) }
            .getOrElse { LocalDate.parse(s).atStartOfDay().toInstant(java.time.ZoneOffset.UTC) }
    if (instantCacheCurr.size >= INSTANT_CACHE_MAX) {
        instantCachePrev = instantCacheCurr
        instantCacheCurr = ConcurrentHashMap(INSTANT_CACHE_MAX / 2)
    }
    instantCacheCurr.putIfAbsent(s, parsed)
    return parsed
}

private fun checked(items: List<Change>, hive: Boolean): List<Change> {
    if (items.isEmpty()) return items
    val seen = if (items.size > 1) HashSet<String>(items.size * 2) else null
    var sorted = true
    var prev: Change? = null
    for (it in items) {
        if (seen != null) require(seen.add(it.id))
        require(it.id.isNotBlank() && it.sequence in 1..items.size)
        journalInstant(it.at)
        require(
            when (it.kind) {
                "restore" -> true
                "rename" -> hive && !it.name.isNullOrBlank()
                "archive" -> hive
                "move" ->
                    hive &&
                        (it.site?.run {
                            name.isNotBlank() &&
                                name.length <= 100 &&
                                address.length <= 500 &&
                                (point == null ||
                                    (point.lat in -90.0..90.0 && point.lng in -180.0..180.0))
                        } ?: true)
                "delete" -> !hive
                "edit" ->
                    !hive &&
                        it.done != null &&
                        it.next != null &&
                        (it.done.isNotBlank() || it.next.isNotBlank())
                else -> false
            }
        )
        if (sorted && prev != null && order.compare(prev, it) > 0) sorted = false
        prev = it
    }
    return if (sorted || items.size <= 1) items else items.sortedWith(order)
}

@Immutable
data class Journal(val hives: List<Hive>, val notes: List<Note>) {
    @Transient private var cachedActive: List<Hive>? = null

    val active: List<Hive>
        get() =
            cachedActive
                ?: hives.filterNot { it.archived }.ifEmpty { hives.take(1) }.also {
                    cachedActive = it
                }

    fun encode(): JsonObject {
        val result = wire.toJsonTree(this).asJsonObject
        result["notes"].asJsonArray.forEach {
            if (it.asJsonObject["photoCount"].isJsonNull) it.asJsonObject.remove("photoCount")
        }
        return result
    }

    fun update(h: Hive) = copy(hives = hives.map { if (it.id == h.id) h else it })

    fun update(n: Note) = copy(notes = notes.map { if (it.id == n.id) n else it })

    // Reject conflicting originals and changes instead of overwriting either copy.
    fun merge(other: Journal): Journal {
        fun union(a: List<Change>, b: List<Change>) =
            when {
                a.isEmpty() -> b
                b.isEmpty() || a == b -> a
                else -> (a + b).distinct().sortedWith(order)
            }
        val hs = hives.associateByTo(LinkedHashMap(hives.size * 2)) { it.id }
        val ns = notes.associateByTo(LinkedHashMap(notes.size * 2)) { it.id }
        other.hives.forEach { h ->
            val old = hs[h.id]
            require(old == null || old.name == h.name)
            val mergedChanges = union(old?.changes.orEmpty(), h.changes)
            hs[h.id] = if (mergedChanges === h.changes) h else h.copy(changes = mergedChanges)
        }
        other.notes.forEach { n ->
            val old = ns[n.id]
            require(
                old == null ||
                    (old.hiveId == n.hiveId &&
                        old.done == n.done &&
                        old.next == n.next &&
                        old.id == n.id &&
                        old.createdAt == n.createdAt &&
                        (old.photoCount == null ||
                            n.photoCount == null ||
                            old.photoCount == n.photoCount))
            )
            val mergedChanges = union(old?.changes.orEmpty(), n.changes)
            val mergedPhoto = n.photoCount ?: old?.photoCount
            ns[n.id] =
                if (mergedChanges === n.changes && mergedPhoto == n.photoCount) n
                else n.copy(changes = mergedChanges, photoCount = mergedPhoto)
        }
        return Journal(hs.values.toList(), ns.values.toList()).validate()
    }

    fun validate(): Journal {
        val ids = HashSet<String>(hives.size * 2)
        var hivesChanged = false
        val validHives = ArrayList<Hive>(hives.size)
        for (h in hives) {
            require(ids.add(h.id) && h.id.isNotBlank() && h.name.isNotBlank())
            val c = checked(h.changes, true)
            if (c === h.changes) validHives.add(h)
            else {
                hivesChanged = true
                validHives.add(h.copy(changes = c))
            }
        }
        require(ids.isNotEmpty())
        val noteIds = HashSet<String>(notes.size * 2)
        var notesChanged = false
        var notesSorted = true
        var prevInstant: Instant? = null
        var prevId = ""
        val validNotes = ArrayList<Note>(notes.size)
        for (n in notes) {
            require(
                noteIds.add(n.id) &&
                    n.id.isNotBlank() &&
                    n.hiveId in ids &&
                    '\u0000' !in n.done &&
                    '\u0000' !in n.next
            )
            require(n.photoCount == null || (n.photoCount in 1..3 && isPhotoNoteId(n.id)))
            val instant = journalInstant(n.createdAt)
            if (notesSorted && prevInstant != null) {
                val cmp = prevInstant.compareTo(instant)
                if (cmp < 0 || (cmp == 0 && prevId > n.id)) notesSorted = false
            }
            prevInstant = instant
            prevId = n.id
            val c = checked(n.changes, false)
            if (c === n.changes) validNotes.add(n)
            else {
                notesChanged = true
                validNotes.add(n.copy(changes = c))
            }
        }
        if (!hivesChanged && !notesChanged && notesSorted) return this
        val finalNotes =
            if (notesSorted) validNotes
            else
                validNotes
                    .map { it to journalInstant(it.createdAt) }
                    .sortedWith(
                        compareByDescending<Pair<Note, Instant>> { it.second }.thenBy { it.first.id }
                    )
                    .map { it.first }
        return Journal(if (hivesChanged) validHives else hives, finalNotes)
    }

    companion object {
        val localInitial = Journal((1..8).map { Hive(it.toString(), "hive-$it") }, emptyList())
        val initial = Journal(listOf(Hive("1", "hive-1")), emptyList())

        fun decode(raw: String): Journal {
            require(
                (raw.length * 3 <= 5_000_000 || raw.toByteArray().size <= 5_000_000) &&
                    !raw.contains("\\u0000")
            )
            val obj = json.fromJson(raw, JsonObject::class.java)
            for (key in listOf("hives", "notes")) obj[key].asJsonArray.forEach {
                val row = it.asJsonObject
                if (!row.has("changes")) row.add("changes", com.google.gson.JsonArray())
                row["changes"].asJsonArray.forEach { c ->
                    if (c.asJsonObject["kind"].asString == "move")
                        require(c.asJsonObject.has("site"))
                }
            }
            return json.fromJson(obj, Journal::class.java).validate()
        }
    }
}

@Immutable
data class Draft(
    val done: String = "",
    val next: String = "",
    val photos: List<String> = emptyList(),
    val dictated: Boolean = false,
    val original: String? = null,
) {
    fun append(text: String, selectedPlan: Boolean): Draft {
        val (work, plan) = Split.summarize(text, selectedPlan)
        val keepOriginal = original != null || (next.isBlank() && (plan.isNotBlank() || work != text))
        return copy(
            done = (done + " " + work).trim(),
            next = (next + " " + plan).trim(),
            dictated = true,
            original = if (keepOriginal) ((original ?: done) + " " + text).trim() else null,
        )
    }
}

// Only imports can fork conflicting originals. Cloud sync must still reject conflicts.
internal fun Journal.mergeCopy(incoming: Journal): Journal {
    val existingHives = hives.associateBy { it.id }.toMutableMap()
    val existingNotes = notes.associateBy { it.id }.toMutableMap()
    fun compatible(left: List<Change>, right: List<Change>): Boolean {
        if (left.isEmpty() || right.isEmpty()) return true
        val ids = left.associateBy { it.id }
        return right.none { it.id in ids && ids[it.id] != it }
    }
    val reservedHives = incoming.hives.mapTo(mutableSetOf()) { it.id }
    val reservedNotes = incoming.notes.mapTo(mutableSetOf()) { it.id }
    val mapping = mutableMapOf<String, String>()
    val copies =
        incoming.hives.map { h ->
            var id = h.id
            var index = 0
            while (true) {
                val old = existingHives[id] ?: break
                if (old.name == h.name && compatible(old.changes, h.changes)) break
                do {
                    id = h.id + "-copy-" + (++index)
                } while (id in reservedHives)
            }
            mapping[h.id] = id
            h.copy(id = id).also { existingHives[id] = it }
        }
    val entries =
        incoming.notes.map { original ->
            val n = original.copy(hiveId = mapping.getValue(original.hiveId))
            var id = n.id
            var index = 0
            while (true) {
                val old = existingNotes[id] ?: break
                if (
                    old.hiveId == n.hiveId &&
                        old.createdAt == n.createdAt &&
                        old.done == n.done &&
                        old.next == n.next &&
                        compatible(old.changes, n.changes)
                )
                    break
                // Photo identifiers are immutable on the server. Never attach a photo to a
                // different note.
                require(n.photoCount == null)
                do {
                    id = n.id + "-copy-" + (++index)
                } while (id in reservedNotes)
            }
            n.copy(id = id).also { existingNotes[id] = it }
        }
    return merge(Journal(copies, entries))
}
