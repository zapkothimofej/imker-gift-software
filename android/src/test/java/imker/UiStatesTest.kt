package imker.android

import com.google.gson.JsonObject
import org.junit.Assert.*
import org.junit.Test

class UiStatesTest {
    @Test
    fun photoImportOnlyCopiesPicturesThatFit() {
        val selected = listOf("a", "b", "c")
        val draft = Draft(photos = listOf("old1", "old2"))
        assertEquals(listOf("a"), selected.take(draft.remainingPhotoSlots))
        assertEquals(3, Draft().remainingPhotoSlots)
        assertEquals(0, Draft(photos = selected).remainingPhotoSlots)
    }

    @Test
    fun loginFollowsAllowedFirstFactors() {
        val options =
            loginMethods(
                json.fromJson(
                    """{"auth_config":{"first_factors":["email_code","oauth_google","ticket"]},"user_settings":{"sign_up":{"mode":"public"}}}""",
                    JsonObject::class.java,
                )
            )
        assertEquals(LoginMethods(true, true, true, false), options)
        val restricted =
            loginMethods(
                json.fromJson(
                    """{"auth_config":{"first_factors":["oauth_apple"]},"user_settings":{"sign_up":{"mode":"restricted"}}}""",
                    JsonObject::class.java,
                )
            )
        assertEquals(LoginMethods(false, false, false, true), restricted)
        assertThrows(IllegalStateException::class.java) {
            loginMethods(
                json.fromJson(
                    """{"auth_config":{"first_factors":["ticket"]},"user_settings":{"sign_up":{"mode":"public"}}}""",
                    JsonObject::class.java,
                )
            )
        }
    }

    @Test
    fun assignmentKeepsOriginalAndPhotosAcrossRestarts() {
        val spoken = "Heute Brut kontrolliert. Morgen Futter prüfen."
        val draft = Draft("Wiese.", photos = listOf(uid())).append(spoken, false)
        assertEquals("Wiese. Brut kontrolliert", draft.done)
        val tomorrow = java.time.LocalDate.now().plusDays(1).format(java.time.format.DateTimeFormatter.ofPattern("dd.MM.yyyy"))
        assertEquals("Morgen ($tomorrow) Futter prüfen.", draft.next)
        assertEquals("Wiese. " + spoken, draft.original)
        val saved = json.fromJson(json.toJson(Book().edit(draft)), Book::class.java)
        assertEquals(draft, saved.draft)
        val next = saved.draft.append("In einer Woche wiegen.", true)
        assertEquals("Wiese. " + spoken + " In einer Woche wiegen.", next.original)
        assertEquals(draft.photos, next.photos)
        val legacy = json.fromJson("""{"done":"A","next":"","photos":[]}""", Draft::class.java)
        assertFalse(legacy.dictated)
        assertNull(legacy.original)
    }

    @Test
    fun archiveFallbackCanBeRestored() {
        val hive = Journal.initial.active.single().change("archive")
        val archived = Journal.initial.update(hive)
        assertEquals(hive, archived.active.single())
        assertFalse(archived.update(hive.change("restore")).active.single().archived)
    }

    @Test
    fun russianTranscriptWithExistingPlanDoesNotReplaceIt() {
        val original = Draft("Пасека", "Сироп")
        val draft = original.append("Сегодня проверил рамки. Завтра проверить корм.", false)
        assertTrue(draft.dictated)
        assertTrue(draft.next.startsWith("Сироп "))
        assertNull(draft.original)
    }
}
