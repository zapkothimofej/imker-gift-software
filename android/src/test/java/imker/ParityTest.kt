package imker.android

import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.time.LocalDate
import org.junit.Assert.*
import org.junit.Test

class ParityTest {
    @Test
    fun webSearch() {
        val today = LocalDate.of(2026, 12, 18)
        val file = File("build/search.json")
        if (file.exists())
            for (row in json.fromJson(file.readText(), Array<Array<String>>::class.java)) {
                val n = Note("hive-1", row[3], row[4], createdAt = row[2])
                assertEquals(
                    row.toList().toString(),
                    row[5] == "1",
                    JournalQuery(row[1], today).matches(n),
                )
            }
        val edited = Note("hive-1", "alt", "").change("edit", "Brut", "Futter")
        assertTrue(JournalQuery("Futter Brut", today).matches(edited))
        assertFalse(JournalQuery("alt", today).matches(edited))
    }

    @Test
    fun wavPreservesDurationAndFitsUpload() {
        for (seconds in listOf(1, 120, 125, 180)) {
            val pcm = ByteArray(seconds * 32000) { 2 }
            val wav = transcriptionWav(pcm)
            val h = ByteBuffer.wrap(wav).order(ByteOrder.LITTLE_ENDIAN)
            assertTrue(wav.size <= 4000000)
            assertEquals(seconds * h.getInt(28), wav.size - 44)
            assertEquals(wav.size - 44, h.getInt(40))
            assertEquals(514, h.getShort(44).toInt())
        }
        assertEquals(180 * 32000, MAX_PCM)
    }

    @Test
    fun guestCopiesOnceWithoutDrafts() {
        val guest =
            Book(Journal.localInitial)
                .edit(Draft("Brut", "", listOf(uid())))
                .save()
                .edit(Draft("privat"))
        val first = Book().importBook(guest)
        assertTrue(first.drafts.isEmpty())
        assertEquals(guest.journal, first.journal)
        assertEquals(first.albums.keys, first.uploads)
        val synced = first.copy(revision = 1, dirty = false, uploads = emptySet())
        assertEquals(synced, synced.importBook(guest))
        val other = synced.edit(Draft("Eigener Eintrag")).save()
        assertEquals(2, other.importBook(guest).journal.notes.size)
    }

    @Test
    fun conflictingGuestEntriesStaySeparateOnRepeat() {
        val origin = Book().edit(Draft("Brut")).save()
        val guest =
            origin.copy(
                journal =
                    Journal(
                        listOf(Hive("Garten", "hive-1")),
                        listOf(origin.journal.notes.single().copy(done = "Honig")),
                    )
            )
        val merged = origin.importBook(guest)
        assertEquals(2, merged.journal.notes.size)
        assertEquals("hive-1-copy-1", merged.journal.notes.single { it.done == "Honig" }.hiveId)
        assertEquals(merged, merged.importBook(guest))
        assertThrows(IllegalArgumentException::class.java) { origin.journal.merge(guest.journal) }
    }

    @Test
    fun searchAcceptsOldCalendarDates() {
        val n = Note("hive-1", "Brut", "", createdAt = "2026-03-01")
        assertTrue(JournalQuery("2026", LocalDate.now()).matches(n))
    }
}
