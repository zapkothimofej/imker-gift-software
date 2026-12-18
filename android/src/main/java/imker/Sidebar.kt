package imker.android

import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.layout.*
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.*
import kotlin.math.*

internal val LocalWide = compositionLocalOf { false }
internal val LocalEditing = compositionLocalOf { mutableStateOf(false) }

@Composable
internal fun Logbook.Sidebar(
    b: Book,
    managing: Boolean,
    enabled: Boolean,
    select: (String) -> Unit,
    manage: () -> Unit,
) {
    val groups = remember(b.journal.hives) { b.journal.active.groupBy { it.site?.name.orEmpty() } }
    val open = remember { mutableStateMapOf<String, Boolean>() }
    val positions = remember { mutableMapOf<String, Float>() }
    var dy by remember { mutableFloatStateOf(0f) }
    val reduced = LocalReduced.current
    val scale = LocalDensity.current.density
    val progress = remember(b.hive.id) { Animatable(if (reduced || dy == 0f) 1f else 0f) }
    LaunchedEffect(b.hive.id) {
        open[b.hive.site?.name.orEmpty()] = true
        progress.animateTo(
            1f,
            tween(
                400 + min(240f, abs(dy) * .81f).roundToInt(),
                145,
                CubicBezierEasing(.36f, 0f, .24f, 1f),
            ),
        )
        dy = 0f
    }
    Column(Modifier.width(232.dp).fillMaxHeight().padding(14.dp, 26.dp, 14.dp, 18.dp)) {
        Row(
            Modifier.padding(start = 6.dp, bottom = 30.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Image(painterResource(R.drawable.apiary), null, Modifier.size(38.dp, 31.dp))
            Text(
                t("Imker Logbuch", "Дневник пчеловода"),
                style = type(20, 700, -.7f).copy(lineHeight = 22.sp),
            )
        }
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
            groups.forEach { (site, hives) ->
                val expanded = open[site] ?: hives.any { it.id == b.hive.id }
                Row(
                    Modifier.fillMaxWidth().tap { open[site] = !expanded }.padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        site.ifEmpty {
                            if (groups.size == 1) t("Völker", "Ульи")
                            else t("Ohne Standort", "Без места")
                        },
                        Modifier.weight(1f),
                        type(16, 630),
                    )
                    Glyph(R.drawable.ic_down, size = 16, rotation = if (expanded) 0f else -90f)
                }
                if (expanded)
                    hives.forEach { h ->
                        val active = h.id == b.hive.id
                        Row(
                            Modifier.fillMaxWidth()
                                .zIndex(if (active) 1f else 0f)
                                .onGloballyPositioned {
                                    positions[h.id] = it.positionInRoot().y / scale
                                }
                                .background(
                                    if (active) colors.line.copy(.48f) else Color.Transparent,
                                    RoundedCornerShape(9.dp),
                                )
                                .tap(enabled) {
                                    val from = positions[b.hive.id]
                                    dy =
                                        if (
                                            from != null &&
                                                open[b.hive.site?.name.orEmpty()] != false
                                        )
                                            from - (positions[h.id] ?: from)
                                        else 0f
                                    select(h.id)
                                }
                                .padding(22.dp, 6.dp, 12.dp, 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                t("Volk ", "Улей ") + h.title,
                                Modifier.weight(1f),
                                type(17, if (active) 650 else 460),
                                if (active) colors.ink else colors.muted,
                            )
                            if (active)
                                Image(
                                    painterResource(R.drawable.bee),
                                    null,
                                    Modifier.size(24.dp).graphicsLayer {
                                        val u = progress.value
                                        val wave = sin(2 * PI * u).toFloat()
                                        translationX =
                                            -min(32f, 12 + abs(dy) * .1f) *
                                                sin(PI * u).toFloat() *
                                                scale
                                        translationY = (dy * (1 - u) - 6 * wave) * scale
                                        rotationZ = sign(dy) * 15 * wave
                                    },
                                )
                        }
                    }
                Spacer(Modifier.height(8.dp))
            }
        }
        Row(
            Modifier.fillMaxWidth().tap(enabled, manage).padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Glyph(
                if (managing) R.drawable.ic_book else R.drawable.ic_hive,
                size = 19,
                color = colors.muted,
            )
            Text(
                if (managing) t("Journal", "Журнал")
                else t("Völker verwalten", "Управление ульями"),
                style = type(15, 460),
                color = colors.muted,
            )
        }
    }
    Spacer(Modifier.width(1.dp).fillMaxHeight().background(colors.line))
}
