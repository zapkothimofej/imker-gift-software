package imker.android

import java.io.File
import org.junit.Assert.*
import org.junit.Test

class JournalTest {
    @Test
    fun localDefaultsAndRemovalStayIsolated() {
        assertEquals((1..8).map { "hive-$it" }, Journal.localInitial.active.map { it.id })
        assertEquals(1, Journal.initial.hives.size)
        val local = Book(Journal.localInitial).edit(Draft("Brut", "", listOf(uid()))).save()
        val second = local.copy(selected = "hive-2").edit(Draft("Futter"))
        val after = second.withoutHive(local.hive)
        val snapshot = after.keepPrevious(second)
        val reopened = json.fromJson(json.toJson(snapshot), Book::class.java)
        val edited = reopened.edit(Draft("Neu")).keepPrevious(reopened)
        val recovered = edited.importBook(Book(requireNotNull(edited.previous), albums = edited.previousAlbums.orEmpty()))
        assertEquals(local.journal.notes, recovered.journal.notes)
        assertEquals(local.albums, recovered.albums)
        assertEquals("Neu", recovered.draft.done)
        assertEquals("Futter", after.draft.done)
        assertEquals(7, after.journal.hives.size)
        assertTrue(
            after.journal.notes.isEmpty() && after.albums.isEmpty() && after.uploads.isEmpty()
        )
        assertThrows(IllegalArgumentException::class.java) { Book().withoutHive(Book().hive) }
    }

    @Test
    fun siteSelectionAndRemovalSurviveSync() {
        val hive = Journal.initial.active.single()
        val site = Site("Obstwiese", "", Point(51.5, 9.3))
        val moved = hive.change("move", site = site).change("rename", name = "A")
        val j = Journal.initial.update(moved)
        assertEquals(site, Journal.decode(j.encode().toString()).active.single().site)
        val cleared = j.update(moved.change("move"))
        assertNull(Journal.decode(cleared.encode().toString()).merge(j).active.single().site)
    }

    @Test
    fun draftsAreSeparateAndPhotosSurviveRestart() {
        val j = Journal(listOf(Hive("A", "a"), Hive("B", "b")), emptyList())
        val first = Book(j, "a").edit(Draft("Brut", "Futter", listOf(uid())))
        val second = first.copy(selected = "b").edit(Draft("Honig"))
        val loaded = json.fromJson(json.toJson(second), Book::class.java)
        assertEquals("Honig", loaded.draft.done)
        val saved = loaded.copy(selected = "a").save()
        assertEquals(first.draft.photos, saved.albums[saved.journal.notes.single().id])
        assertEquals("Honig", saved.drafts.getValue("b").done)
        assertEquals(Draft(), saved.draft)
        assertEquals(saved, json.fromJson(json.toJson(saved), Book::class.java))
    }

    @Test
    fun simultaneousEditsAndDeletion() {
        val n = Note("hive-1", "Brut", "")
        val j = Journal.initial.copy(notes = listOf(n))
        val first = j.update(n.change("edit", "Brut gesehen", "Futter"))
        val second = j.update(n.change("delete"))
        val merged = first.merge(second)
        assertEquals(merged, second.merge(first))
        assertEquals(merged, merged.merge(first))
        assertTrue(merged.notes.single().deleted)
        assertEquals("Futter", merged.notes.single().change("restore").plan)
        assertThrows(IllegalArgumentException::class.java) {
            j.merge(j.update(n.copy(done = "Fremd")))
        }
    }

    @Test
    fun validateBackup() {
        val j = Journal.initial
        assertThrows(IllegalArgumentException::class.java) {
            j.copy(hives = j.hives + j.hives).validate()
        }
        assertThrows(IllegalArgumentException::class.java) {
            j.copy(notes = listOf(Note("unknown", "a", "b"))).validate()
        }
        assertThrows(IllegalArgumentException::class.java) {
            j.copy(notes = listOf(Note("hive-1", "a", "b", 4))).validate()
        }
        assertEquals(j, Journal.decode(j.encode().toString()))
    }

    @Test
    fun webRoundTrip() {
        val file = File("build/web-input.json")
        if (!file.exists()) return
        val j = Journal.decode(file.readText())
        val n = j.notes.single()
        assertEquals("Brut gesehen", n.work)
        val updated =
            j.update(j.hives.single().change("move")).update(n.change("edit", "Королева", ""))
        val result = updated.copy(notes = listOf(Note("h", "Honig", "", 1)) + updated.notes)
        File("build/android-output.json").writeText(result.encode().toString())
        assertEquals(result, Journal.decode(result.encode().toString()))
        val concurrent = File("build/ios-web.json")
        if (concurrent.exists()) {
            val remote = Journal.decode(concurrent.readText())
            val merged = remote.merge(result)
            assertEquals(merged, merged.merge(result))
            assertEquals(merged, merged.merge(remote))
            File("build/combined.json").writeText(merged.encode().toString())
        }
    }

    @Test
    fun planSearchAndReminder() {
        val today = java.time.LocalDate.of(2026, 12, 19)
        val note = Note("h", "Drei Kilogramm Zucker", "Завтра проверить корм", createdAt = "2026-12-18T12:00:00Z")
        assertTrue(JournalQuery("3 kg", today).matches(note))
        assertFalse(JournalQuery("3 kg", today).matches(note.copy(done = "13 kg")))
        assertTrue(JournalQuery("heute", today).matches(note))
        assertFalse(JournalQuery("завтра", today).matches(note))
        assertEquals("Сегодня (19.12.2026) проверить корм",
            Split.visitReminder(note.plan, today.minusDays(1), today, "Сегодня", "Завтра"))
    }

    @Test
    fun fastBookCodecMatchesGsonExactly() {
        val site = Site("Obstwiese", "Am Hang 3", Point(51.5, 9.3))
        val hive = Hive("1", "hive-1").change("move", site = site).change("rename", name = "Am Hang")
        val note = Note("hive-1", "Brut gesehen", "Futter prüfen", photoCount = 1).change("edit", "Brut & Honig", "Morgen prüfen")
        val book =
            Book(
                journal = Journal(listOf(hive, Hive("2", "hive-2")), listOf(note)),
                selected = "hive-1",
                drafts = mapOf("hive-1" to Draft("Entwurf", "Plan", listOf(uid()), true, "Original")),
                albums = mapOf(note.id to listOf(uid())),
                uploads = setOf(note.id),
                revision = 7,
                dirty = true,
                ready = true,
                previous = Journal.localInitial,
                previousAlbums = mapOf("old" to listOf(uid())),
            )
        val out = java.io.ByteArrayOutputStream()
        FastBookCodec.write(book, out)
        val decoded = FastBookCodec.read(java.io.ByteArrayInputStream(out.toByteArray()))
        assertEquals(book, decoded)
        val viaGson = json.fromJson(out.toString("UTF-8"), Book::class.java)
        assertEquals(book, viaGson)
        val fromGson = FastBookCodec.read(java.io.ByteArrayInputStream(json.toJson(book).toByteArray()))
        assertEquals(book, fromGson)
    }

    @Test
    fun dictation() {
        val summaries = File("../tests/dictation-summaries.json")
        for (row in json.fromJson(summaries.readText(), Array<Array<String>>::class.java)) {
            for (selected in listOf(false, true)) {
                assertEquals(row[0], row[1] to row[2], Split.summarize(row[0], selected, java.time.LocalDate.of(2026, 12, 18)))
            }
        }
        val file = File("build/dictation.json")
        if (file.exists())
            for (row in json.fromJson(file.readText(), Array<Array<String>>::class.java)) {
                assertEquals(row[0], row[2] to row[3], Split.split(row[0], row[1] == "next"))
            }
        assertEquals(
            "Heute Brut kontrolliert" to "morgen wiegen",
            Split.split("Heute Brut kontrolliert und morgen wiegen", false),
        )
        assertEquals(
            "Сегодня проверил" to "завтра покормлю",
            Split.split("Сегодня проверил завтра покормлю", true),
        )
    }
}
