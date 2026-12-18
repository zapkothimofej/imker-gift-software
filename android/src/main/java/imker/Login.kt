package imker.android

import android.content.Intent
import android.net.Uri
import android.os.SystemClock
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.focus.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.input.*
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import androidx.compose.ui.window.*
import com.clerk.api.Clerk
import com.clerk.api.auth.types.VerificationType
import com.clerk.api.network.model.error.ClerkErrorResponse
import com.clerk.api.network.model.verification.Verification
import com.clerk.api.network.serialization.ClerkResult
import com.clerk.api.signin.SignIn
import com.clerk.api.signin.verifyCode
import com.clerk.api.signup.SignUp
import com.clerk.api.signup.sendEmailCode
import com.clerk.api.signup.verifyCode
import com.clerk.api.sso.OAuthProvider
import com.google.gson.JsonObject
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.*
import okhttp3.Request

private class LoginFailure(val reason: String) : Exception()

private fun <T : Any> ClerkResult<T, ClerkErrorResponse>.checked(): T =
    when (this) {
        is ClerkResult.Success -> value
        is ClerkResult.Failure ->
            throw LoginFailure(
                error?.errors?.firstOrNull()?.code
                    ?: if (code == 429) "too_many_requests" else "connection"
            )
    }

internal data class LoginMethods(
    val registration: Boolean,
    val email: Boolean,
    val google: Boolean,
    val apple: Boolean,
)

internal fun loginMethods(env: JsonObject): LoginMethods {
    val factors =
        env.getAsJsonObject("auth_config").getAsJsonArray("first_factors").map { it.asString }
    return LoginMethods(
            env.getAsJsonObject("user_settings").getAsJsonObject("sign_up")["mode"].asString ==
                "public",
            "email_code" in factors,
            "oauth_google" in factors,
            "oauth_apple" in factors,
        )
        .also { check(it.email || it.google || it.apple) }
}

private fun Logbook.reason(code: String) =
    when (code) {
        "form_identifier_not_found",
        "sign_up_restricted",
        "not_allowed_access" ->
            t(
                "Bitte verwende die E-Mail-Adresse deiner Einladung.",
                "Используйте адрес, на который пришло приглашение.",
            )
        "form_identifier_invalid",
        "form_param_format_invalid",
        "email_address_invalid" ->
            t(
                "Bitte gib eine vollständige E-Mail-Adresse ein.",
                "Введите полный адрес электронной почты.",
            )
        "digits" -> t("Bitte gib alle sechs Ziffern ein.", "Введите все шесть цифр.")
        "form_code_incorrect" ->
            t(
                "Der Code stimmt nicht. Prüfe den Code in der neuesten E-Mail.",
                "Код неверный. Проверьте последнее письмо.",
            )
        "verification_expired",
        "verification_failed",
        "verification_attempts_exceeded",
        "sign_in_attempt_not_found" ->
            t(
                "Der Code ist nicht mehr gültig. Fordere einen neuen an.",
                "Код больше не действует. Запросите новый.",
            )
        "too_many_requests",
        "too_many_attempts",
        "user_locked" ->
            t(
                "Zu viele Versuche. Bitte warte etwas und probiere es erneut.",
                "Слишком много попыток. Попробуйте позже.",
            )
        "oauth" ->
            t(
                "Die Anmeldung wurde abgebrochen. Versuche es erneut oder nutze deine E-Mail-Adresse.",
                "Вход не завершён. Попробуйте ещё раз или войдите по почте.",
            )
        else ->
            t(
                "Anmeldung fehlgeschlagen. Prüfe deine Verbindung und versuche es erneut.",
                "Не удалось войти. Проверьте подключение и повторите попытку.",
            )
    }

@Volatile private var cachedLoginMethods: LoginMethods? = null

@Composable
fun Logbook.Login(close: () -> Unit) {
    val context = LocalContext.current
    val initialized by Clerk.isInitialized.collectAsState()
    var methods by remember { mutableStateOf(cachedLoginMethods) }
    var unavailable by remember { mutableStateOf(false) }
    var refresh by remember { mutableIntStateOf(0) }
    var emailOpen by remember { mutableStateOf(false) }
    var address by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var create by remember { mutableStateOf(false) }
    var signIn by remember { mutableStateOf<SignIn?>(null) }
    var signUp by remember { mutableStateOf<SignUp?>(null) }
    var action by remember { mutableStateOf("") }
    var problem by remember { mutableStateOf("") }
    var deadline by remember { mutableLongStateOf(0L) }
    var remaining by remember { mutableIntStateOf(0) }
    var delivery by rememberSaveable { mutableStateOf("") }
    var sentAt by rememberSaveable { mutableLongStateOf(0L) }
    // Only the SDK owns the identifier and verification state. Never persist the code.
    LaunchedEffect(initialized) {
        if (!initialized || delivery.isEmpty()) return@LaunchedEffect
        val client = Clerk.client
        val login =
            client.signIn?.takeIf {
                it.id == delivery && it.status == SignIn.Status.NEEDS_FIRST_FACTOR
            }
        val signup =
            client.signUp?.takeIf { it.id == delivery && "email_address" in it.unverifiedFields }
        val check = login?.firstFactorVerification ?: signup?.verifications?.get("email_address")
        val email = login?.identifier ?: signup?.emailAddress
        val now = System.currentTimeMillis()
        if (
            !email.isNullOrBlank() &&
                check?.strategy == "email_code" &&
                check.status == Verification.Status.UNVERIFIED &&
                now in sentAt until (check.expireAt ?: (sentAt + 600000))
        ) {
            signIn = login
            signUp = signup
            create = signup != null
            address = email
            emailOpen = true
            deadline = SystemClock.elapsedRealtime() + (sentAt + 30000 - now).coerceIn(0L, 30000L)
        } else delivery = ""
    }
    val sent = signIn != null || signUp != null
    val working = action.isNotEmpty()
    val scope = rememberCoroutineScope()
    LaunchedEffect(refresh, initialized) {
        unavailable = false
        if (!initialized) {
            delay(12000)
            unavailable = true
            return@LaunchedEffect
        }
        try {
            val loaded =
                withContext(Dispatchers.IO) {
                    val call =
                        Network.client.newCall(
                            Request.Builder()
                                .url("https://clerk.imker.thimofej.de/v1/environment")
                                .build()
                        )
                    call.timeout().timeout(6, TimeUnit.SECONDS)
                    call.execute().use { reply ->
                        check(reply.isSuccessful)
                        loginMethods(json.fromJson(reply.body.string(), JsonObject::class.java))
                    }
                }
            cachedLoginMethods = loaded
            methods = loaded
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (methods == null) unavailable = true
        }
    }
    LaunchedEffect(deadline) {
        do {
            remaining =
                ((deadline - SystemClock.elapsedRealtime() + 999) / 1000).toInt().coerceAtLeast(0)
            if (remaining > 0) delay(250)
        } while (remaining > 0)
    }
    fun attempt(step: String, block: suspend () -> Unit) {
        if (working) return
        action = step
        problem = ""
        scope.launch {
            try {
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                problem =
                    reason(if (step == "oauth") "oauth" else (e as? LoginFailure)?.reason.orEmpty())
            } finally {
                action = ""
            }
        }
    }
    suspend fun activate(id: String?) {
        requireNotNull(id)
        if (Clerk.session?.id != id) Clerk.auth.setActive(id).checked()
    }
    fun send() {
        val user = address.trim()
        if (!android.util.Patterns.EMAIL_ADDRESS.matcher(user).matches()) {
            problem = reason("email_address_invalid")
            return
        }
        attempt("send") {
            if (create)
                signUp =
                    (signUp ?: Clerk.auth.signUp { email = user }.checked())
                        .sendEmailCode()
                        .checked()
            else signIn = Clerk.auth.signInWithOtp { email = user }.checked()
            code = ""
            delivery = signIn?.id ?: signUp?.id.orEmpty()
            sentAt = System.currentTimeMillis()
            remaining = 30
            deadline = SystemClock.elapsedRealtime() + 30000
        }
    }
    fun submit() {
        if (!sent) {
            send()
            return
        }
        if (code.length != 6) {
            problem = reason("digits")
            return
        }
        attempt("verify") {
            activate(
                if (create)
                    signUp!!.verifyCode(code, VerificationType.EMAIL).checked().createdSessionId
                else signIn!!.verifyCode(code).checked().createdSessionId
            )
        }
    }
    fun back() {
        if (working) return
        problem = ""
        if (sent) {
            delivery = ""
            signIn = null
            signUp = null
            code = ""
        } else if (emailOpen) {
            emailOpen = false
            create = false
        } else close()
    }
    Dialog(
        { back() },
        DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false),
    ) {
        BoxWithConstraints(Modifier.fillMaxSize().background(colors.paper).safeDrawingPadding()) {
            val compact = maxHeight < 710.dp
            val landscape = minOf(maxHeight * .26f, maxWidth * .47f)
            val paper = colors.paper
            val dark = isSystemInDarkTheme()
            Column(
                Modifier.fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .heightIn(min = this@BoxWithConstraints.maxHeight),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Row(
                    Modifier.fillMaxWidth()
                        .padding(horizontal = 22.dp, vertical = if (compact) 12.dp else 17.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(
                        Modifier.weight(1f).heightIn(min = 44.dp).tap(!working, close),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(7.dp),
                    ) {
                        Image(painterResource(R.drawable.apiary), null, Modifier.size(33.dp, 27.dp))
                        Text(
                            t("Imker Logbuch", "Дневник пчеловода"),
                            style = type(if (ru) 18 else 21, 650, -.8f),
                        )
                    }
                    TextButton({
                        ru = !ru
                        settings()
                    }) {
                        Text(if (ru) "RU ⌄" else "DE ⌄", style = type(14, 600), color = colors.ink)
                    }
                }
                Spacer(
                    Modifier.height(
                        if (compact) 16.dp
                        else minOf(72.dp, this@BoxWithConstraints.maxHeight * .08f)
                    )
                )
                Column(
                    Modifier.widthIn(max = 450.dp).fillMaxWidth().padding(horizontal = 20.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    val options = methods
                    val choose = options != null && !emailOpen && (options.google || options.apple)
                    when {
                        unavailable -> {
                            Heading(t("Anmeldung nicht verfügbar", "Вход недоступен"))
                            Text(
                                t("Prüfe deine Internetverbindung.", "Проверьте подключение."),
                                Modifier.padding(vertical = 12.dp),
                            )
                            Action(t("Erneut versuchen", "Повторить"), Modifier.fillMaxWidth()) {
                                refresh++
                            }
                            TextButton(close) {
                                Text(t("Lokales Journal öffnen", "Открыть местный журнал"))
                            }
                        }
                        options == null -> {
                            LoadingBee(t("Logbuch wird geladen …", "Загрузка…"))
                        }
                        else -> {
                            if (choose) {
                                Image(
                                    painterResource(R.drawable.bee),
                                    null,
                                    Modifier.size(if (compact) 36.dp else 46.dp).rotate(-12f),
                                )
                                Spacer(Modifier.height(if (compact) 6.dp else 12.dp))
                            }
                            val title =
                                when {
                                    choose -> t("Anmelden", "Войти")
                                    sent -> t("Code eingeben", "Введите код")
                                    create -> t("Konto erstellen", "Создать аккаунт")
                                    else -> t("Mit E-Mail anmelden", "Войти по почте")
                                }
                            Text(
                                title,
                                style =
                                    type(if (compact) 37 else 42, 640, -2.1f)
                                        .copy(lineHeight = 43.sp, textAlign = TextAlign.Center),
                            )
                            val message =
                                when {
                                    sent ->
                                        t(
                                            "Der sechsstellige Code steht im Betreff der E-Mail an",
                                            "Шесть цифр вы найдёте в теме письма на адрес",
                                        ) + "\n" + address.trim()
                                    !options.registration ->
                                        t(
                                            "Melde dich mit der E-Mail-Adresse deiner Einladung an.",
                                            "Используйте адрес из приглашения.",
                                        )
                                    create ->
                                        t(
                                            "Wir senden dir einen Bestätigungscode.",
                                            "Мы отправим код подтверждения.",
                                        )
                                    else ->
                                        t(
                                            "Melde dich an oder erstelle ein Konto.",
                                            "Войдите или создайте аккаунт.",
                                        )
                                }
                            Text(
                                message,
                                Modifier.widthIn(max = if (sent) 370.dp else 260.dp)
                                    .padding(top = 14.dp, bottom = if (compact) 18.dp else 28.dp),
                                type(16).copy(textAlign = TextAlign.Center, lineHeight = 24.sp),
                                colors.muted,
                            )
                            if (choose) {
                                for ((provider, name, logo) in
                                    listOf(
                                        Triple(OAuthProvider.GOOGLE, "Google", R.drawable.google),
                                        Triple(OAuthProvider.APPLE, "Apple", R.drawable.apple),
                                    )) {
                                    if (
                                        if (provider == OAuthProvider.GOOGLE) !options.google
                                        else !options.apple
                                    )
                                        continue
                                    Row(
                                        Modifier.fillMaxWidth().panel(16).heightIn(min = 54.dp).tap(
                                            !working
                                        ) {
                                            attempt("oauth") {
                                                val oauth =
                                                    Clerk.auth.signInWithOAuth(provider).checked()
                                                activate(
                                                    oauth.signIn?.createdSessionId
                                                        ?: oauth.signUp?.createdSessionId
                                                )
                                            }
                                        },
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement =
                                            Arrangement.spacedBy(
                                                12.dp,
                                                Alignment.CenterHorizontally,
                                            ),
                                    ) {
                                        Image(
                                            painterResource(logo),
                                            null,
                                            Modifier.size(21.dp),
                                            colorFilter =
                                                if (dark && name == "Apple")
                                                    ColorFilter.tint(colors.ink)
                                                else null,
                                        )
                                        Text(
                                            t("Mit $name fortfahren", "Войти через $name"),
                                            style = type(18, 620, 0f),
                                        )
                                    }
                                    Spacer(Modifier.height(10.dp))
                                }
                                if (options.email)
                                    Row(
                                        Modifier.padding(top = 6.dp)
                                            .fillMaxWidth()
                                            .heightIn(min = 54.dp)
                                            .background(honey, RoundedCornerShape(16.dp))
                                            .primaryTap(!working) {
                                                emailOpen = true
                                                problem = ""
                                            },
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement =
                                            Arrangement.spacedBy(
                                                12.dp,
                                                Alignment.CenterHorizontally,
                                            ),
                                    ) {
                                        Glyph(R.drawable.ic_mail, size = 21, color = brown)
                                        Text(
                                            t("Mit E-Mail fortfahren", "Войти по почте"),
                                            style = type(18, 620, 0f),
                                            color = brown,
                                        )
                                    }
                            } else {
                                val label =
                                    if (sent) t("E-Mail-Code", "Код из письма")
                                    else t("E-Mail-Adresse", "Электронная почта")
                                Text(
                                    label,
                                    Modifier.fillMaxWidth().padding(bottom = 7.dp),
                                    type(17, 610),
                                )
                                key(sent) {
                                    val request = remember { FocusRequester() }
                                    var focused by remember { mutableStateOf(false) }
                                    val value = if (sent) code else address
                                    val style =
                                        if (sent)
                                            type(25, 625, 8f)
                                                .copy(
                                                    textAlign = TextAlign.Center,
                                                    fontFeatureSettings = "tnum",
                                                )
                                        else type(17, 400, -.17f)
                                    BasicTextField(
                                        value,
                                        {
                                            if (sent) code = it.filter(Char::isDigit).take(6)
                                            else address = it.take(254)
                                            problem = ""
                                        },
                                        Modifier.fillMaxWidth()
                                            .focusRequester(request)
                                            .onFocusChanged { focused = it.isFocused }
                                            .semantics { contentDescription = label },
                                        readOnly = working,
                                        singleLine = true,
                                        textStyle = style.copy(color = colors.ink),
                                        cursorBrush = SolidColor(colors.accent),
                                        keyboardOptions =
                                            KeyboardOptions(
                                                keyboardType =
                                                    if (sent) KeyboardType.Number
                                                    else KeyboardType.Email,
                                                imeAction = ImeAction.Done,
                                            ),
                                        keyboardActions = KeyboardActions(onDone = { submit() }),
                                        decorationBox = { input ->
                                            Box(
                                                Modifier.fillMaxWidth()
                                                    .heightIn(min = 56.dp)
                                                    .panel(
                                                        16,
                                                        stroke =
                                                            if (problem.isNotEmpty()) colors.rust
                                                            else if (focused) colors.accent
                                                            else colors.line,
                                                    )
                                                    .padding(horizontal = 16.dp),
                                                contentAlignment = Alignment.CenterStart,
                                            ) {
                                                if (value.isEmpty())
                                                    Text(
                                                        if (sent) "000000"
                                                        else
                                                            t(
                                                                "name@beispiel.de",
                                                                "name@example.com",
                                                            ),
                                                        Modifier.fillMaxWidth(),
                                                        style,
                                                        colors.muted,
                                                    )
                                                input()
                                            }
                                        },
                                    )
                                    if (sent) LaunchedEffect(Unit) { request.requestFocus() }
                                }
                                if (problem.isNotBlank())
                                    Text(
                                        problem,
                                        Modifier.fillMaxWidth().padding(top = 8.dp),
                                        small,
                                        colors.rust,
                                    )
                                Spacer(Modifier.height(16.dp))
                                Action(
                                    when {
                                        action == "send" -> t("Code wird gesendet …", "Отправляем…")
                                        action == "verify" -> t("Code wird geprüft …", "Проверяем…")
                                        sent -> t("Anmelden", "Войти")
                                        else ->
                                            t("Code per E-Mail erhalten", "Получить код на почту")
                                    } + "  →",
                                    Modifier.fillMaxWidth(),
                                    !working,
                                ) {
                                    submit()
                                }
                                if (sent) {
                                    TextButton({ send() }, enabled = !working && remaining == 0) {
                                        Text(
                                            if (remaining > 0)
                                                t(
                                                    "Neuer Code in $remaining s",
                                                    "Новый код через $remaining с",
                                                )
                                            else t("Code erneut senden", "Отправить новый код")
                                        )
                                    }
                                } else if (options.registration)
                                    TextButton(
                                        {
                                            create = !create
                                            problem = ""
                                        },
                                        enabled = !working,
                                    ) {
                                        Text(
                                            if (create)
                                                t("Ich habe schon ein Konto", "У меня есть аккаунт")
                                            else t("Neues Konto erstellen", "Создать аккаунт")
                                        )
                                    }
                                TextButton({ back() }, enabled = !working) {
                                    Text(
                                        "←  " +
                                            if (sent) t("Adresse ändern", "Изменить адрес")
                                            else t("Zurück", "Назад"),
                                        style = type(18, 620),
                                        color = colors.ink,
                                    )
                                }
                            }
                            if (choose && problem.isNotEmpty()) AlertText(problem)
                            if (action == "oauth") Waiting()
                            TextButton({
                                runCatching {
                                    context.startActivity(
                                        Intent(
                                            Intent.ACTION_VIEW,
                                            Uri.parse("https://imker.thimofej.de/daten"),
                                        )
                                    )
                                }
                                    .onFailure { problem = reason("connection") }
                            }) {
                                Text(
                                    t("Datenschutz", "Конфиденциальность"),
                                    style =
                                        type(14).copy(textDecoration = TextDecoration.Underline),
                                    color = colors.muted,
                                )
                            }
                        }
                    }
                }
                Spacer(Modifier.weight(1f))
                if (!compact)
                    Box(Modifier.fillMaxWidth().height(landscape)) {
                        Image(
                            painterResource(R.drawable.bienenwiese),
                            null,
                            Modifier.fillMaxSize().alpha(if (dark) .46f else 1f),
                            contentScale = ContentScale.Crop,
                            alignment = BiasAlignment(-.68f, 1f),
                        )
                        Spacer(
                            Modifier.fillMaxSize()
                                .background(
                                    Brush.verticalGradient(0f to paper, .35f to Color.Transparent)
                                )
                        )
                    }
            }
        }
    }
}
