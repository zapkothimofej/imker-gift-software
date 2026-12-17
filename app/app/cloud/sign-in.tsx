import { useSignIn, useSignUp } from "@clerk/react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Icon } from "../../components/app-icon";
import { STORAGE_KEY } from "../../lib/hive-state";
import { transferFlag } from "../../lib/guest-import";
import { authCode, authMessage, sendCode, verifyCode, type AuthOptions, type Provider } from "../../lib/web-auth";
import { Access, type Locale } from "./access";
import s from "./access.module.css";

type Action = Provider | "send" | "resend" | "verify" | "edit";
type Props = {
  options: AuthOptions;
  locale: Locale;
  onChallenge: (step: "sign-in" | "sign-up") => void;
  interrupted?: boolean;
};

// On phones the browser may discard a tab while the user reads their mail.
// Resume only this tab's active Clerk attempt. Never store the email or code.
const deliveryKey = "imker-login-attempt";
function rememberDelivery(id?: string, at?: number) {
  try {
    if (id && at) sessionStorage.setItem(deliveryKey, JSON.stringify({ id, at }));
    else sessionStorage.removeItem(deliveryKey);
  } catch { /* Sign-in still works without tab storage. */ }
}

function pendingDelivery(signIn: ReturnType<typeof useSignIn>["signIn"]) {
  try {
    const attempt = JSON.parse(sessionStorage.getItem(deliveryKey) ?? "null");
    const verification = signIn.firstFactorVerification;
    if (signIn.id && signIn.id === attempt?.id && signIn.identifier &&
        signIn.status === "needs_first_factor" && verification?.strategy === "email_code" &&
        verification.status === "unverified" && Number.isSafeInteger(attempt.at) &&
        Date.now() >= attempt.at && Date.now() < (verification.expireAt?.getTime() ?? attempt.at + 600000)) {
      return { email: signIn.identifier, at: Number(attempt.at) };
    }
  } catch { /* A missing timestamp should never block a fresh login. */ }
}

function cooldown(at: number) {
  return Math.max(0, Math.ceil((at + 30000 - Date.now()) / 1000));
}

export function SignInForm({ options, locale, onChallenge, interrupted }: Props) {
  const { t } = locale;
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();
  const [pending] = useState(() => options.emailCode && !interrupted ? pendingDelivery(signIn) : undefined);
  const [email, setEmail] = useState(pending?.email ?? "");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(!!pending);
  const [emailOpen, setEmailOpen] = useState(!!pending);
  const choosing = !sent && !emailOpen && options.providers.length > 0;
  const [local, setLocal] = useState(false);
  const [action, setAction] = useState<Action>();
  const [error, setError] = useState(interrupted ? "oauth" : "");
  const [remaining, setRemaining] = useState(() => cooldown(pending?.at ?? 0));
  const [delivery, setDelivery] = useState(pending?.at ?? 0);
  const field = useRef<HTMLInputElement>(null);
  const lock = useRef(false);
  const busy = action !== undefined;
  const domainStart = email.lastIndexOf("@") + 1;
  const initial = useRef(true);

  useEffect(() => {
    try { setLocal(!!localStorage.getItem(STORAGE_KEY) || !!sessionStorage.getItem(transferFlag)); } catch {}
  }, []);

  useEffect(() => {
    if (!sent || !delivery) return;
    const update = () => {
      const seconds = cooldown(delivery);
      setRemaining(seconds);
      if (seconds === 0) clearInterval(timer);
    };
    const timer = setInterval(update, 1000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [delivery, sent]);

  useEffect(() => {
    if (initial.current) { initial.current = false; return; }
    if (matchMedia("(pointer:fine)").matches) field.current?.focus();
  }, [sent, delivery, choosing]);

  async function run(next: Action, work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setError("");
    setAction(next);
    try {
      if (!navigator.onLine && next !== "edit") { setError("offline"); return; }
      await work();
    } catch (issue) {
      const id = authCode(issue);
      if (id === "session_exists") { location.replace("/app/cloud"); return; }
      setError(next.startsWith("oauth_") ? "oauth" : id);
      if (next === "verify") field.current?.select();
    } finally {
      lock.current = false;
      setAction(undefined);
    }
  }

  function send(again: boolean) {
    if (again && remaining > 0) return;
    const address = email.trim();
    if (!address || (!again && !field.current?.validity.valid)) {
      setError("form_param_format_invalid");
      field.current?.focus();
      return;
    }
    void run(again ? "resend" : "send", async () => {
      await sendCode(signIn, address, options.registration);
      setEmail(address);
      setCode("");
      setRemaining(30);
      const at = Date.now();
      rememberDelivery(signIn.id, at);
      setDelivery(at);
      setSent(true);
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!sent) return send(false);
    if (!/^[0-9]{6}$/.test(code)) {
      setError("digits");
      field.current?.focus();
      return;
    }
    void run("verify", async () => {
      const result = await verifyCode(signIn, signUp, code, options.registration);
      rememberDelivery();
      if (result !== "complete") onChallenge(result);
    });
  }

  function oauth(strategy: Provider) {
    void run(strategy, async () => {
      const { error } = await signIn.sso({
        strategy,
        redirectUrl: "/app/cloud",
        redirectCallbackUrl: "/app/cloud?sso=1",
      });
      if (error) throw error;
      if (signIn.status === "needs_second_factor" || signIn.status === "needs_client_trust") onChallenge("sign-in");
    });
  }

  return (
    <Access locale={locale}>
      {choosing && <img className={s.bee} src="/bee.svg" width="46" height="46" alt="" />}
      <h1>{sent ? t("Введите код", "Code eingeben") : choosing ? t("Войти", "Anmelden") : t("Войти по почте", "Mit E-Mail anmelden")}</h1>
      {sent ? (
        <p>{t("Шесть цифр вы найдёте в теме письма на адрес", "Der sechsstellige Code steht im Betreff der E-Mail an")}
          <strong className={s.address} dir="ltr">{email.slice(0, domainStart)}<wbr />{email.slice(domainStart)}</strong>
        </p>
      ) : (
        <p>{options.registration
          ? t("При первом входе мы создадим ваш аккаунт.", "Beim ersten Anmelden erstellen wir dein Konto.")
          : t("Используйте адрес из приглашения.", "Melde dich mit der E-Mail-Adresse deiner Einladung an.")}</p>
      )}
      {!choosing && options.emailCode && <form onSubmit={submit} noValidate aria-busy={busy}>
        <label htmlFor="access-field">{sent ? t("Код из письма", "E-Mail-Code") : t("Электронная почта", "E-Mail-Adresse")}</label>
        {sent ? (
          <input key="code" ref={field} id="access-field" name="code" type="text" inputMode="numeric"
            autoComplete="one-time-code" enterKeyHint="go" placeholder="000000" pattern="[0-9]{6}"
            className={s.code} required readOnly={busy} value={code}
            aria-invalid={!!error} aria-describedby={error ? "access-error" : undefined}
            onChange={(e) => { setError(""); setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6)); }} />
        ) : (
          <input key="email" ref={field} id="access-field" name="email" type="email" autoComplete="email"
            inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            enterKeyHint="send" placeholder={t("name@example.com", "name@beispiel.de")} required
            readOnly={busy} value={email} maxLength={254}
            aria-invalid={!!error} aria-describedby={error ? "access-error" : undefined}
            onChange={(e) => { setError(""); setEmail(e.target.value); }} />
        )}
        {error && <p id="access-error" role="alert">{authMessage(error, t)}</p>}
        <div id="clerk-captcha" />
        <button className="primary honey" type="submit" disabled={busy}>
          {action === "send" ? t("Отправляем…", "Code wird gesendet …") :
            action === "verify" ? t("Проверяем…", "Code wird geprüft …") :
            sent ? t("Войти", "Anmelden") : t("Получить код на почту", "Code per E-Mail erhalten")}
          <Icon name="next" size={20} />
        </button>
      </form>}
      {sent ? (
        <div className={s.resend}>
          <button type="button" className={s.textButton} disabled={busy || remaining > 0} onClick={() => send(true)}>
            {action === "resend" ? t("Отправляем…", "Code wird gesendet …") : remaining
              ? t("Новый код через ", "Neuer Code in ") + remaining + t(" с", " s")
              : t("Отправить новый код", "Code erneut senden")}
          </button>
          <button className={s.textButton} type="button" disabled={busy}
            onClick={() => void run("edit", async () => {
              await signIn.reset();
              rememberDelivery();
              setCode("");
              setSent(false);
            })}>
            <Icon name="back" size={17} />{t("Изменить адрес", "Adresse ändern")}
          </button>
        </div>
      ) : (
        <>
          {choosing && <div className={s.social}>
            {options.providers.map(provider => {
              const name = provider === "oauth_apple" ? "Apple" : "Google";
              return <button key={provider} disabled={busy} type="button" onClick={() => oauth(provider)}>
                <img src={provider === "oauth_apple" ? "/apple.png" : "/google.png"} width="21" height="21" alt="" />
                {action === provider ? t("Открываем ", "Weiter zu ") + name + " …" :
                  t("Войти через " + name, "Mit " + name + " fortfahren")}
              </button>;
            })}
            {error && <p role="alert">{authMessage(error, t)}</p>}
          </div>}
          {choosing && options.emailCode && (
            <button type="button" className="primary honey" disabled={busy}
              onClick={() => { setError(""); setEmailOpen(true); }}>
              <Icon name="mail" size={21} />{t("Войти по почте", "Mit E-Mail fortfahren")}
            </button>
          )}
          {!choosing && options.providers.length > 0 && (
            <button type="button" className={s.textButton} disabled={busy}
              onClick={() => { setError(""); setEmailOpen(false); }}>
              <Icon name="back" size={18} />{t("Назад", "Zurück")}
            </button>
          )}
          {local && <small className={s.notice}>{t(
            "При первом входе местные записи копируются в аккаунт. Оригинал останется в браузере.",
            "Beim ersten Anmelden wird dein lokales Journal ins Konto kopiert. Das Original bleibt in diesem Browser."
          )}</small>}
          <a className={s.info} href="/daten" target="_blank" rel="noopener">
            {t("Защита данных", "Datenschutz")}
          </a>
        </>
      )}
    </Access>
  );
}
