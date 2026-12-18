package imker.android

import androidx.activity.compose.LocalActivity
import androidx.compose.runtime.*
import com.clerk.api.Clerk
import com.revenuecat.purchases.*
import com.revenuecat.purchases.Package as Plan
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

private val purchaseLock = Mutex()

@Composable
fun Logbook.PremiumTest(account: String) {
    val activity = LocalActivity.current ?: return
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var plans by remember { mutableStateOf<List<Plan>>(emptyList()) }
    var message by remember { mutableStateOf("") }
    var loaded by remember { mutableStateOf(false) }

    fun run(plan: Plan? = null, restore: Boolean = false) {
        if (busy) return
        busy = true
        plans = emptyList()
        message = ""
        scope.launch {
            try {
                purchaseLock.withLock {
                    suspend fun status() = withContext(Dispatchers.IO) {
                        Network.post(
                            "premium/test", Network.body(emptyMap<String, String>()),
                            mapOf("Authorization" to Network.bearer(account), "X-Medova-User" to account),
                        )
                    }
                    var state = status()
                    val id = state["customer"].asString
                    val key = state["key"].asString
                    check(key.startsWith("test_") && account == Clerk.user?.id)
                    if (!Purchases.isConfigured) {
                        Purchases.configure(PurchasesConfiguration.Builder(activity.applicationContext, key)
                            .appUserID(id).build())
                    }
                    val sdk = Purchases.sharedInstance
                    if (sdk.appUserID != id) sdk.awaitLogIn(id)
                    check(sdk.appUserID == id && account == Clerk.user?.id)
                    if (restore) {
                        sdk.awaitRestore()
                        state = status()
                    } else if (plan != null && !state["active"].asBoolean) {
                        sdk.awaitPurchase(PurchaseParams.Builder(activity, plan).build())
                        state = status()
                    }
                    loaded = true
                    if (state["active"].asBoolean) {
                        message = if (state["cancelled"].asBoolean)
                            t("Gekündigt, bis zum Ablauf aktiv.", "Отменено, действует до конца срока.")
                        else t("Premium im Test aktiv.", "Пробная подписка активна.")
                    } else if (plan != null) {
                        message = t("Noch nicht bestätigt. Bitte aktualisieren.", "Пока не подтверждено. Обновите статус.")
                    } else {
                        val offer = requireNotNull(sdk.awaitOfferings().current)
                        val month = requireNotNull(offer.monthly)
                        val year = requireNotNull(offer.annual)
                        check(month.product.id == "premium_monthly" && year.product.id == "premium_annual")
                        plans = listOf(year, month)
                        message = t("Kein aktives Testabo.", "Нет активной пробной подписки.")
                    }
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                message = if (e is PurchasesTransactionException && e.userCancelled)
                    t("Kauf abgebrochen.", "Покупка отменена.")
                else t("Testshop nicht erreichbar. Erneut versuchen.", "Тестовый магазин недоступен. Повторите попытку.")
            } finally {
                busy = false
            }
        }
    }

    TextButton({ run() }, enabled = !busy) {
        Text(when {
            busy -> t("Wird geprüft …", "Проверка …")
            loaded -> t("Testabo aktualisieren", "Обновить статус подписки")
            else -> t("Premium testen · kostenlos", "Проверить Premium бесплатно")
        })
    }
    if (message.isNotEmpty()) Text(message)
    if (loaded) {
        Text(t("Testmodus · keine Abbuchung", "Тестовый режим · без списаний"))
        plans.forEach { plan ->
            val duration = if (plan.product.id == "premium_annual") t("Jahr", "год") else t("Monat", "месяц")
            Action("${plan.product.price.formatted} / $duration", enabled = !busy) { run(plan) }
        }
        TextButton({ run(restore = true) }, enabled = !busy) {
            Text(t("Käufe wiederherstellen", "Восстановить покупки"))
        }
    }
}
