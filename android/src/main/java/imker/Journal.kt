package imker.android

import com.google.gson.GsonBuilder
import com.google.gson.JsonObject
import java.time.Instant
import java.time.LocalDate
import java.util.UUID

val json = GsonBuilder().disableHtmlEscaping().create()
val wire = GsonBuilder().disableHtmlEscaping().serializeNulls().create()

fun uid() = UUID.randomUUID().toString()

fun timestamp() = Instant.ofEpochMilli(System.currentTimeMillis()).toString()

data class Point(val lat: Double, val lng: Double)

data class Site(val name: String, val address: String, val point: Point?)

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

internal fun journalInstant(s: String) = runCatching {
    Instant.parse(s)
}
    .getOrElse { LocalDate.parse(s).atStartOfDay().toInstant(java.time.ZoneOffset.UTC) }

private fun checked(items: List<Change>, hive: Boolean): List<Change> {
    require(items.distinctBy { it.id }.size == items.size)
    items.forEach {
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
                    !hive && it.done != null && it.next != null && (it.done + it.next).isNotBlank()
                else -> false
            }
        )
    }
    return items.sortedWith(order)
}

data class Journal(val hives: List<Hive>, val notes: List<Note>) {
    val active
        get() = hives.filterNot { it.archived }.ifEmpty { hives.take(1) }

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
        fun union(a: List<Change>, b: List<Change>) = (a + b).distinct().sortedWith(order)
        val hs = hives.associateBy { it.id }.toMutableMap()
        val ns = notes.associateBy { it.id }.toMutableMap()
        other.hives.forEach { h ->
            val old = hs[h.id]
            require(old == null || old.name == h.name)
            hs[h.id] = h.copy(changes = union(old?.changes.orEmpty(), h.changes))
        }
        other.notes.forEach { n ->
            val old = ns[n.id]
            require(
                old == null ||
                    old.copy(changes = n.changes, photoCount = n.photoCount) == n &&
                        (old.photoCount == null ||
                            n.photoCount == null ||
                            old.photoCount == n.photoCount)
            )
            ns[n.id] =
                n.copy(
                    changes = union(old?.changes.orEmpty(), n.changes),
                    photoCount = n.photoCount ?: old?.photoCount,
                )
        }
        return Journal(hs.values.toList(), ns.values.toList()).validate()
    }

    fun validate(): Journal {
        val ids = hives.map { it.id }.toSet()
        require(
            ids.isNotEmpty() &&
                ids.size == hives.size &&
                notes.distinctBy { it.id }.size == notes.size
        )
        return Journal(
            hives.map {
                require(it.id.isNotBlank() && it.name.isNotBlank())
                it.copy(changes = checked(it.changes, true))
            },
            notes
                .map {
                    require(
                        it.id.isNotBlank() &&
                            it.hiveId in ids &&
                            '\u0000' !in it.done &&
                            '\u0000' !in it.next
                    )
                    require(
                        it.photoCount == null ||
                            it.photoCount in 1..3 &&
                                it.id.length <= 100 &&
                                it.id.matches(Regex("note-[0-9]+-[a-f0-9]+"))
                    )
                    journalInstant(it.createdAt)
                    it.copy(changes = checked(it.changes, false))
                }
                .sortedWith(
                    compareByDescending<Note> { journalInstant(it.createdAt) }.thenBy { it.id }
                ),
        )
    }

    companion object {
        val localInitial = Journal((1..8).map { Hive(it.toString(), "hive-$it") }, emptyList())
        val initial = Journal(listOf(Hive("1", "hive-1")), emptyList())

        fun decode(raw: String): Journal {
            require(raw.toByteArray().size <= 5_000_000 && !raw.contains("\\u0000"))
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
