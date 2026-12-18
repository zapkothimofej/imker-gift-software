package imker.android

import android.app.Application
import android.net.Uri
import androidx.compose.runtime.*
import androidx.core.content.edit
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.room.Room
import com.clerk.api.Clerk
import java.io.File
import kotlinx.coroutines.*
import kotlinx.coroutines.channels.Channel

class Imker : Application() {
    val db by lazy { Room.databaseBuilder(this, Library::class.java, "journal.db").build() }

    override fun onCreate() {
        super.onCreate()
        Clerk.initialize(this, "pk_live_Y2xlcmsuaW1rZXIudGhpbW9mZWouZGUk")
    }
}

class Logbook(app: Application) : AndroidViewModel(app) {
    private val prefs = app.getSharedPreferences("settings", 0)
    var ru by mutableStateOf(prefs.getBoolean("ru", false))
    var voiceRu by mutableStateOf(prefs.getBoolean("voice", false))

    val speechAccepted
        get() = prefs.getBoolean("speechAccepted", false)

    fun acceptSpeech() {
        prefs.edit { putBoolean("speechAccepted", true) }
    }

    fun settings() {
        prefs.edit {
            putBoolean("ru", ru)
            putBoolean("voice", voiceRu)
        }
    }

    fun t(de: String, russian: String) = if (ru) russian else de

    var book by mutableStateOf<Book?>(null)
        private set

    var storage by mutableStateOf<Storage?>(null)
        private set

    val owner
        get() = storage?.owner.orEmpty()

    var error by mutableStateOf("")
    var storageProblem by mutableStateOf(false)
    var failed by mutableStateOf(false)
    var syncing by mutableStateOf(false)
    var issue by mutableStateOf("")
    var savedId by mutableStateOf<String?>(null)
    var undo by mutableStateOf<Pair<String, String>?>(null)
    var pending by mutableStateOf(false)
    private var syncJob: Job? = null
    private val writes = Channel<Pair<Storage, Book>>(Channel.UNLIMITED)

    init {
        viewModelScope.launch {
            for ((store, value) in writes) {
                // A later snapshot contains all prior edits to this same book.
                if (storage === store && book !== value) continue
                try {
                    withContext(Dispatchers.IO) {
                        store.dao.save(store.owner, json.toJson(value).toByteArray())
                    }
                    if (storage === store && book === value) {
                        storageProblem = false
                        pending = false
                        store.afterCommit(value)
                    }
                } catch (e: Exception) {
                    if (storage === store) {
                        storageProblem = true
                        error =
                            t(
                                "Speichern fehlgeschlagen. Speicherplatz prüfen.",
                                "Не удалось сохранить. Проверьте память.",
                            )
                    }
                }
            }
        }
    }

    var guestOffer by mutableStateOf<Book?>(null)
    private var guestChecked = false

    private suspend fun checkGuest(s: Storage) {
        if (guestChecked) return
        guestChecked = true
        try {
            val guest = Storage(getApplication(), "", s.dao)
            val source = withContext(Dispatchers.IO) { guest.load() }
            if (source.journal == Journal.localInitial && !source.dirty) return
            val trusted =
                withContext(Dispatchers.IO) {
                    val key = "guestOwner"
                    val previous = prefs.getString(key, null)
                    if (previous != null) previous == s.owner
                    else if (guest.hasLegacy || s.dao.hasOtherAccount(s.owner)) false
                    else prefs.edit().putString(key, s.owner).commit()
                }
            if (storage !== s) return
            if (trusted) copyGuest(s, source) else guestOffer = source
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (storage === s) importFailed()
        }
    }

    private fun importFailed() {
        error =
            t(
                "Übernahme fehlgeschlagen. Das Original bleibt erhalten. Versuche es unter Konto erneut.",
                "Не удалось скопировать журнал. Оригинал сохранён. Повторите в разделе «Аккаунт».",
            )
    }

    fun acceptGuest() {
        val s = storage ?: return
        val source = guestOffer ?: return
        guestOffer = null
        viewModelScope.launch {
            try {
                copyGuest(s, source)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (storage === s) importFailed()
            }
        }
    }

    private suspend fun copyGuest(s: Storage, source: Book) {
        val current = book ?: return
        val available = source.albums - current.albums.keys
        val incoming =
            withContext(Dispatchers.IO) {
                val guest = Storage(getApplication(), "", s.dao)
                source.copy(
                    albums =
                        available.mapValues { (_, ids) ->
                            ids.map { s.write(guest.image(it).readBytes()) }
                        }
                )
            }
        if (storage !== s || s.owner != Clerk.user?.id) return
        val latest = book ?: return
        val merged = latest.importBook(incoming)
        if (merged != latest) put(merged)
    }

    fun open(id: String) {
        guestOffer = null
        guestChecked = false
        undo = null
        savedId = null
        syncJob?.cancel()
        syncing = false
        issue = ""
        storageProblem = false
        failed = false
        pending = false
        book = null
        val s = Storage(getApplication(), id, getApplication<Imker>().db.books())
        storage = s
        viewModelScope.launch {
            try {
                val b = withContext(Dispatchers.IO) { s.load() }
                if (storage === s) {
                    book = if (prefs.getBoolean("denied:$id", false)) b.copy(ready = false) else b
                    if (id.isNotEmpty()) sync()
                }
            } catch (e: Exception) {
                if (storage === s) failed = true
            }
        }
    }

    fun put(next: Book) {
        val s = storage ?: return
        val b = if (owner.isEmpty()) book?.let { next.keepPrevious(it) } ?: next else next
        book?.let { old ->
            if (
                old.albums !== b.albums || old.previousAlbums !== b.previousAlbums ||
                    old.drafts.size != b.drafts.size ||
                    old.draft.photos !== b.draft.photos
            )
                s.retire(old, b)
        }
        book = b
        pending = true
        writes.trySend(s to b).getOrThrow()
        if (b.dirty && owner.isNotEmpty() && !syncing && issue.isEmpty()) sync()
    }

    fun sync() {
        val s = storage ?: return
        if (owner.isEmpty() || syncing || book == null) return
        syncing = true
        syncJob = viewModelScope.launch {
            try {
                do {
                    val sent = book ?: return@launch
                    val result = withContext(Dispatchers.IO) { Network.sync(s, sent) }
                    val current = book ?: return@launch
                    if (current.journal !== sent.journal) continue
                    val updated =
                        current.copy(
                            journal = result.journal,
                            revision = result.revision,
                            dirty = false,
                            ready = true,
                        )
                    if (!sent.ready) prefs.edit { remove("denied:${s.owner}") }
                    if (updated != current) put(updated)
                    issue = ""
                    checkGuest(s)
                    if (book?.dirty == true) continue
                    var missing = false
                    for (n in
                        updated.journal.notes
                            .filter { it.photoCount != null }
                            .sortedByDescending { it.id in updated.uploads }) {
                        val upload = n.id in updated.uploads
                        if (!upload && n.id in updated.albums) continue
                        try {
                            val ids =
                                withContext(Dispatchers.IO) {
                                    Network.album(
                                        s,
                                        n,
                                        if (upload) updated.albums.getValue(n.id) else null,
                                    )
                                }
                            book?.let {
                                put(
                                    it.copy(
                                        albums = it.albums + (n.id to ids),
                                        uploads = it.uploads - n.id,
                                    )
                                )
                            }
                        } catch (e: Network.Status) {
                            if (e.code == 404) missing = true else throw e
                        }
                    }
                    if (missing) issue = t("Einige Fotos fehlen noch", "Не все фото загружены")
                } while (book?.dirty == true)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (storage !== s) return@launch
                if (e is Network.Status && (e.code == 401 || e.code == 403)) {
                    guestOffer = null
                    prefs.edit { putBoolean("denied:${s.owner}", true) }
                    book?.let { put(it.copy(ready = false)) }
                }
                issue =
                    when ((e as? Network.Status)?.code) {
                        401,
                        403 ->
                            t(
                                "Melde dich für den Abgleich erneut an.",
                                "Войдите снова для синхронизации.",
                            )
                        409 ->
                            t(
                                "Die Einträge stimmen nicht überein. Lade zuerst eine Sicherung herunter.",
                                "Разные версии записей. Скачайте резервную копию.",
                            )
                        413 ->
                            t(
                                "Das Journal ist größer als 4 MB. Bitte sichere deine Daten.",
                                "Дневник больше 4 МБ. Сохраните резервную копию.",
                            )
                        else ->
                            if (e is java.io.IOException)
                                t(
                                    "Du bist offline. Sobald du wieder Netz hast, geht der Abgleich weiter.",
                                    "Нет сети. Синхронизация продолжится при подключении.",
                                )
                            else
                                t(
                                    "Das Konto ist gerade nicht erreichbar. Versuche es erneut.",
                                    "Дневник недоступен. Повторите попытку.",
                                )
                    }
            } finally {
                if (storage === s) syncing = false
            }
        }
    }

    var adding by mutableStateOf(false)

    fun addPhotos(uris: List<Uri>, capture: File? = null) {
        val s = storage ?: return
        val hive = book?.hive?.id ?: return
        if (adding || uris.isEmpty()) return
        adding = true
        viewModelScope.launch {
            try {
                val ids = withContext(Dispatchers.IO) { uris.take(3).map(s::photo) }
                if (storage === s)
                    book?.let { b ->
                        val d = b.drafts[hive] ?: Draft()
                        if (ids.size + d.photos.size > 3)
                            error = t("Maximal drei Fotos", "До трёх фото")
                        put(
                            b.copy(
                                drafts =
                                    b.drafts + (hive to d.copy(photos = (d.photos + ids).take(3)))
                            )
                        )
                    }
            } catch (e: Exception) {
                error = t("Foto konnte nicht geladen werden.", "Не удалось загрузить фото.")
            } finally {
                capture?.delete()
                adding = false
            }
        }
    }

    suspend fun localCopy(): Book =
        withContext(Dispatchers.IO) {
            val target = requireNotNull(storage)
            val local = Storage(getApplication(), "", target.dao)
            val source = local.load()
            source.copy(
                albums =
                    source.albums.mapValues { (_, ids) ->
                        ids.map { target.write(local.image(it).readBytes()) }
                    }
            )
        }
}
