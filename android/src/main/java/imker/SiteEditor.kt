package imker.android

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.location.LocationManager
import android.net.Uri
import android.os.CancellationSignal
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.location.LocationManagerCompat
import com.google.gson.JsonObject
import java.io.File
import kotlinx.coroutines.*
import okhttp3.Request
import org.osmdroid.config.Configuration
import org.osmdroid.events.MapEventsReceiver
import org.osmdroid.tileprovider.tilesource.TileSourceFactory
import org.osmdroid.util.GeoPoint
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.MapEventsOverlay
import org.osmdroid.views.overlay.Marker

private data class Place(val address: String, val point: Point)

private fun searchPlaces(query: String, ru: Boolean): List<Place> {
    val lang = if (ru) "default" else "de"
    val request =
        Request.Builder()
            .url("https://photon.komoot.io/api/?limit=4&lang=$lang&q=" + Uri.encode(query))
            .header("User-Agent", "Imker Logbuch Android (imker.thimofej.de)")
            .build()
    return Network.client.newCall(request).execute().use { reply ->
        check(reply.isSuccessful)
        json
            .fromJson(reply.body.string(), JsonObject::class.java)["features"]
            .asJsonArray
            .take(4)
            .map {
                val row = it.asJsonObject
                val props = row["properties"].asJsonObject
                fun field(key: String) =
                    props[key]?.takeUnless { it.isJsonNull }?.asString.orEmpty()
                val text =
                    listOf(
                            field("name").takeUnless { it == field("street") }.orEmpty(),
                            (field("street") + " " + field("housenumber")).trim(),
                            (field("postcode") + " " + field("city")).trim(),
                            field("country"),
                        )
                        .filter { it.isNotBlank() }
                        .joinToString(", ")
                val coords = row["geometry"].asJsonObject["coordinates"].asJsonArray
                Place(text.take(500), Point(coords[1].asDouble, coords[0].asDouble))
            }
            .filter { it.point.lat in -90.0..90.0 && it.point.lng in -180.0..180.0 }
    }
}

@SuppressLint("MissingPermission")
@Composable
fun Logbook.SiteEditor(b: Book, h: Hive, close: () -> Unit) {
    val context = LocalContext.current
    var name by remember { mutableStateOf(h.site?.name.orEmpty()) }
    var address by remember { mutableStateOf(h.site?.address.orEmpty()) }
    var point by remember { mutableStateOf(h.site?.point) }
    var map by remember { mutableStateOf(false) }
    var query by remember { mutableStateOf("") }
    var suggestions by remember { mutableStateOf(emptyList<Place>()) }
    var status by remember { mutableStateOf("") }
    var choosing by remember { mutableStateOf(false) }
    var history by remember { mutableStateOf(false) }
    val sites = b.journal.active.mapNotNull { it.site }.distinct()
    var signal by remember { mutableStateOf<CancellationSignal?>(null) }
    var accuracy by remember { mutableStateOf<Int?>(null) }
    fun cancelGps() {
        signal?.cancel()
        signal = null
        status = ""
    }
    DisposableEffect(Unit) { onDispose { signal?.cancel() } }
    LaunchedEffect(signal) {
        val pending = signal ?: return@LaunchedEffect
        delay(15000)
        if (signal === pending) {
            cancelGps()
            status = t("Kein Empfang. Nutze die Karte.", "Нет сигнала. Выберите точку на карте.")
        }
    }
    LaunchedEffect(query) {
        suggestions = emptyList()
        if (query.trim().length < 3) return@LaunchedEffect
        status = t("Suche läuft …", "Идёт поиск …")
        try {
            suggestions = withContext(Dispatchers.IO) { searchPlaces(query.trim(), ru) }
            status = if (suggestions.isEmpty())
                t("Keine Treffer. Du kannst die Adresse so speichern.", "Ничего не найдено. Адрес можно сохранить как есть.")
            else ""
            if (suggestions.isEmpty()) query = ""
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            query = ""
            status =
                t(
                    "Suche nicht verfügbar. Freie Eingabe möglich.",
                    "Поиск недоступен. Введите адрес вручную.",
                )
        }
    }
    fun choose(site: Site) {
        cancelGps()
        accuracy = null
        map = false
        name = site.name
        address = site.address
        point = site.point
        query = ""
        choosing = false
        status = ""
    }
    val group = b.journal.active.filter { h.site != null && it.site == h.site }
    val draft = Site(name.trim(), address.trim(), point)
    var confirmGroup by remember(draft, group) { mutableStateOf(false) }
    fun save(site: Site?, all: Boolean = false) {
        if (h !in b.journal.hives) {
            status = t("Volk wurde bereits geändert", "Семья уже изменена")
            return
        }
        if (site != h.site) {
            val rows = b.journal.hives.map { row ->
                if (row == h || (all && row in group)) row.change("move", site = site) else row
            }
            put(b.commit(b.journal.copy(hives = rows)))
        }
        close()
    }
    val gps =
        rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
            grants ->
            val pending = signal ?: return@rememberLauncherForActivityResult
            val fine = grants[Manifest.permission.ACCESS_FINE_LOCATION] == true
            if (!fine && grants[Manifest.permission.ACCESS_COARSE_LOCATION] != true) {
                signal = null
                status = t("Kein Zugriff. Nutze die Karte.", "Нет доступа. Выберите точку на карте.")
            } else {
                val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
                val failed =
                    t(
                        "Standort nicht verfügbar. Wähle einen Punkt auf der Karte.",
                        "Геопозиция недоступна. Выберите точку на карте.",
                    )
                try {
                    val provider =
                        if (fine && manager.isProviderEnabled(LocationManager.GPS_PROVIDER))
                            LocationManager.GPS_PROVIDER
                        else LocationManager.NETWORK_PROVIDER

                    status = t("Standort wird ermittelt …", "Определяем местоположение …")
                    LocationManagerCompat.getCurrentLocation(
                        manager,
                        provider,
                        pending,
                        context.mainExecutor,
                    ) { location ->
                        if (pending !== signal || pending.isCanceled) return@getCurrentLocation
                        signal = null
                        status = when {
                            location == null || !location.hasAccuracy() -> failed
                            location.accuracy > 50 -> t(
                                "GPS ± ${location.accuracy.toInt()} m. Bitte erneut messen oder Karte nutzen.",
                                "GPS ± ${location.accuracy.toInt()} м. Повторите замер или выберите точку на карте.",
                            )
                            else -> {
                                accuracy = kotlin.math.ceil(location.accuracy).toInt()
                                point = Point(location.latitude, location.longitude)
                                ""
                            }
                        }
                    }
                } catch (e: Exception) {
                    signal = null
                    status = failed
                }
            }
        }
    if (confirmGroup) Confirm(
        t("Standort für alle ändern?", "Изменить место для всех?"),
        draft.name + " · " + group.joinToString { it.title },
        t("Speichern", "Сохранить"),
        { confirmGroup = false },
    ) { save(draft, true) }
    Sheet(close) {
        Column(
            Modifier.fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(start = 22.dp, end = 22.dp, top = 17.dp, bottom = 8.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            SheetTitle(t("Standort · Volk ", "Место · Улей ") + h.title, close)
            if (sites.isNotEmpty()) {
                Text(t("Vorhandenen Stand übernehmen", "Выбрать место"), style = small)
                if (sites.size > 3) Secondary(t("Standort auswählen", "Выбрать место") + "  ⌄", Modifier.fillMaxWidth()) { choosing = !choosing }
                if (sites.size <= 3 || choosing) sites.forEach { site ->
                    TextButton({ choose(site) }) { Text(site.selectionLabel(sites)) }
                }
            }
            Field(
                name,
                { name = it.take(100) },
                Modifier.fillMaxWidth(),
                label = { Text(t("Name des Stands", "Название места"), style = type(18, 600)) },
                singleLine = true,
                placeholder = t("z. B. Garten", "Например, сад"),
            )
            Field(
                address,
                {
                    address = it.take(500)
                    query = ""
                    cancelGps()
                },
                Modifier.fillMaxWidth(),
                label = {
                    Text(t("Adresse (optional)", "Адрес (необязательно)"), style = type(18, 600))
                },
                singleLine = true,
            )
            if (address.trim().length >= 3 && query.isEmpty() && point == null) {
                TextButton({ query = address.trim() }) {
                    Text(t("Adresse über Photon suchen", "Найти адрес через Photon"))
                }
            }
            suggestions.forEach { place ->
                TextButton({
                    query = ""
                    address = place.address
                    point = place.point
                }) {
                    Text(place.address)
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Secondary(if (signal != null) t("Abbrechen", "Отмена") else t("Hier bin ich", "Я здесь"), Modifier.weight(1f)) {
                    query = ""
                    status = ""
                    if (signal != null) {
                        cancelGps()
                        return@Secondary
                    }
                    signal = CancellationSignal()
                    gps.launch(
                        arrayOf(
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION,
                        )
                    )
                }
                Secondary(
                    if (map) t("Karte schließen", "Закрыть карту")
                    else t("Karte öffnen", "Открыть карту"),
                    Modifier.weight(1f),
                ) {
                    cancelGps()
                    query = ""
                    map = !map
                }
            }
            if (status.isNotEmpty()) Text(status, style = small)
            if (map) {
                Text(
                    t(
                        "Tippe auf die Karte für den Standort.",
                        "Нажмите на карту, чтобы выбрать место.",
                    ),
                    style = small,
                )
                SiteMap(point) {
                    cancelGps()
                    accuracy = null
                    query = ""
                    status = ""
                    point = it
                }
                Text("© OpenStreetMap", style = small, color = colors.muted)
            }
            point?.let { p ->
                Text((accuracy?.let { "GPS ± $it m · " } ?: "") + t("Routenziel", "Цель маршрута"), style = small)
                Text("%.5f, %.5f".format(p.lat, p.lng), style = small, color = colors.muted)
                TextButton({ cancelGps(); point = null; accuracy = null }) {
                    Text(t("Punkt entfernen", "Убрать точку"), color = colors.rust)
                }
            }
            Action(t("Speichern", "Сохранить"), Modifier.fillMaxWidth(), name.isNotBlank() && signal == null) {
                save(draft)
            }
            if (group.size > 1 && draft != h.site && name.isNotBlank() && signal == null) {
                Secondary(t("Für alle ${group.size} Völker speichern", "Для всех ульев (${group.size})"), Modifier.fillMaxWidth()) {
                    confirmGroup = true
                }
            }
            if (h.site != null)
                TextButton({ save(null) }) {
                    Text(t("Standort entfernen", "Убрать место"), color = colors.rust)
                }
            val moves = h.changes.filter { it.kind == "move" }
            if (moves.isNotEmpty())
                TextButton({ history = !history }) { Text(t("Standortverlauf", "История")) }
            if (history)
                moves.asReversed().forEach { m ->
                    Text(
                        shortDate(m.at) + " · " + (m.site?.name ?: t("Ohne Standort", "Без места")),
                        style = small,
                    )
                }
        }
    }
}

@Composable
private fun SiteMap(point: Point?, select: (Point) -> Unit) {
    val listener by rememberUpdatedState(select)
    AndroidView(
        modifier = Modifier.fillMaxWidth().height(235.dp).clip(RoundedCornerShape(16.dp)),
        factory = { ctx ->
            Configuration.getInstance().apply {
                userAgentValue = "Imker Logbuch Android (imker.thimofej.de)"
                osmdroidBasePath = File(ctx.cacheDir, "map")
                osmdroidTileCache = File(osmdroidBasePath, "tiles")
            }
            MapView(ctx).apply {
                setTileSource(TileSourceFactory.MAPNIK)
                setTilesScaledToDpi(true)
                setMultiTouchControls(true)
                controller.setZoom(if (point == null) 6.0 else 16.0)
                controller.setCenter(GeoPoint(point?.lat ?: 51.0, point?.lng ?: 10.0))
                overlays.add(
                    MapEventsOverlay(
                        object : MapEventsReceiver {
                            override fun longPressHelper(p: GeoPoint) = false

                            override fun singleTapConfirmedHelper(p: GeoPoint): Boolean {
                                listener(Point(p.latitude, ((p.longitude + 540) % 360) - 180))
                                return true
                            }
                        }
                    )
                )
                tag = Marker(this).apply { setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_BOTTOM) }
                setOnTouchListener { view, _ ->
                    view.parent.requestDisallowInterceptTouchEvent(true)
                    false
                }
            }
        },
        onRelease = { it.onDetach() },
        update = { view ->
            val marker = view.tag as Marker
            if (point == null) view.overlays.remove(marker)
            else {
                val pos = GeoPoint(point.lat, point.lng)
                if (marker !in view.overlays || marker.position != pos) {
                    marker.position = pos
                    if (marker !in view.overlays) view.overlays.add(marker)
                    if (!view.boundingBox.contains(pos)) view.controller.setCenter(pos)
                }
            }
            view.invalidate()
        },
    )
}

internal fun Site.selectionLabel(options: List<Site>): String =
    if (options.count { it.name == name } == 1) name
    else listOfNotNull(name, address.takeIf { it.isNotBlank() }, point?.let { "%.5f, %.5f".format(it.lat, it.lng) }).joinToString(" · ")
