package imker.android

import android.util.Base64
import com.clerk.api.Clerk
import com.clerk.api.network.serialization.ClerkResult
import com.google.gson.JsonObject
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody

object Network {
    const val origin = "https://imker.thimofej.de"
    val client by lazy {
        try {
            ClerkBridge.initOkHttp(Imker.instance)
        } catch (_: Throwable) {}
        OkHttpClient.Builder().readTimeout(40, TimeUnit.SECONDS).build()
    }
    private val jsonMediaType = "application/json".toMediaType()

    fun body(value: Any) = wire.toJson(value).toRequestBody(jsonMediaType)

    class Status(val code: Int) : Exception()

    fun post(
        path: String,
        body: RequestBody,
        headers: Map<String, String> = emptyMap(),
        onCall: (Call) -> Unit = {},
    ): JsonObject {
        require(body.contentLength() <= 4_100_000)
        val request = Request.Builder().url("$origin/api/$path").header("Origin", origin).post(body)
        headers.forEach { (k, v) -> request.header(k, v) }
        return client.newCall(request.build()).also(onCall).execute().use {
            if (it.code != 200) throw Status(it.code)
            it.body.charStream().buffered().use { r -> json.fromJson(r, JsonObject::class.java) }
        }
    }

    internal suspend fun bearer(owner: String): String {
        check(owner.isNotBlank() && owner == Clerk.user?.id)
        val token = (Clerk.auth.getToken() as? ClerkResult.Success)?.value ?: throw Status(401)
        check(owner == Clerk.user?.id)
        return "Bearer $token"
    }

    suspend fun oldBeta(s: Storage): Book {
        val seat =
            post(
                "beta",
                body(mapOf("action" to "check", "platform" to "android")),
                mapOf("Authorization" to bearer(s.owner)),
            )
        check(s.owner == Clerk.user?.id)
        return Book(journal = requireNotNull(s.legacy(seat["id"].asString)))
    }

    suspend fun deleteAccount(owner: String) {
        val result = post(
            "web/journal",
            body(mapOf("action" to "delete-account-permanently")),
            mapOf(
                "Authorization" to bearer(owner),
                "X-Medova-User" to owner,
                "X-Confirm-Account-Deletion" to owner,
            ),
        )
        check(result["deleted"]?.asBoolean == true)
    }

    suspend fun call(owner: String, vararg fields: Pair<String, Any>): JsonObject {
        val content = body(mapOf(*fields))
        if (content.contentLength() > 4000000) throw Status(413)
        return post(
            "web/journal",
            content,
            mapOf(
                "Authorization" to bearer(owner),
                "X-Medova-User" to owner,
                "X-Journal-Sites" to "1",
            ),
        )
    }

    suspend fun sync(storage: Storage, sent: Book): Book {
        val fields =
            mutableListOf<Pair<String, Any>>("action" to "sync", "revision" to sent.revision)
        if (sent.dirty) fields += "journal" to sent.journal.encode()
        val reply = call(storage.owner, *fields.toTypedArray())
        val rev = reply["revision"].asInt
        check(rev >= sent.revision)
        val remote =
            reply["journal"]?.takeUnless { it.isJsonNull }?.let { Journal.decode(it.toString()) }
        if (remote == null) check(!sent.dirty && rev == sent.revision)
        else if (sent.dirty || sent.revision > 0)
            check(remote == sent.journal || remote.merge(sent.journal) == remote)
        return sent.copy(
            journal = remote ?: sent.journal,
            revision = rev,
            ready = true,
            dirty = false,
        )
    }

    suspend fun album(storage: Storage, note: Note, upload: List<String>?): List<String> =
        coroutineScope {
            val count = requireNotNull(note.photoCount)
            if (count == 1) {
                val fields =
                    mutableListOf<Pair<String, Any>>(
                        "action" to "photo",
                        "noteId" to note.id,
                        "slot" to 0,
                    )
                if (upload != null)
                    fields +=
                        "jpeg" to
                            Base64.encodeToString(
                                storage.image(upload[0]).readBytes(),
                                Base64.NO_WRAP,
                            )
                val reply = call(storage.owner, *fields.toTypedArray())
                return@coroutineScope listOf(
                    upload?.get(0)
                        ?: storage.write(Base64.decode(reply["jpeg"].asString, Base64.DEFAULT))
                )
            }
            (0 until count)
                .map { slot ->
                    async(Dispatchers.IO) {
                        val fields =
                            mutableListOf<Pair<String, Any>>(
                                "action" to "photo",
                                "noteId" to note.id,
                                "slot" to slot,
                            )
                        if (upload != null)
                            fields +=
                                "jpeg" to
                                    Base64.encodeToString(
                                        storage.image(upload[slot]).readBytes(),
                                        Base64.NO_WRAP,
                                    )
                        val reply = call(storage.owner, *fields.toTypedArray())
                        upload?.get(slot)
                            ?: storage.write(Base64.decode(reply["jpeg"].asString, Base64.DEFAULT))
                    }
                }
                .awaitAll()
        }
}
