import type { SignInFutureResource, SignUpFutureResource } from "@clerk/shared/types";
import type { Translate } from "../hooks/use-language";

export const providers = ["oauth_google", "oauth_apple"] as const;
export type Provider = (typeof providers)[number];
export type AuthOptions = { registration: boolean; emailCode: boolean; providers: Provider[] };

// The development and production instances can have different access policies.
// Only offer authentication factors, never a provider enabled solely for linking.
export function authOptions(environment: unknown): AuthOptions {
  const config = environment as {
    auth_config?: { first_factors?: unknown };
    user_settings?: { sign_up?: { mode?: unknown } };
  };
  const enabled = config?.auth_config?.first_factors;
  const mode = config?.user_settings?.sign_up?.mode;
  if (!Array.isArray(enabled) || typeof mode !== "string") throw new Error("Missing sign-in options");
  return {
    registration: mode === "public",
    emailCode: enabled.includes("email_code"),
    providers: providers.filter(name => enabled.includes(name)),
  };
}

export function authCode(error: unknown) {
  const issue = error as { errors?: { code?: string }[]; code?: string; status?: number };
  if (issue?.status === 429) return "too_many_requests";
  return issue?.errors?.[0]?.code ?? issue?.code ?? "connection";
}

export function authMessage(code: string, t: Translate) {
  switch (code) {
    case "form_identifier_not_found":
    case "not_allowed_access":
    case "sign_up_restricted":
      return t("Используйте адрес, на который пришло приглашение.", "Bitte verwende die E-Mail-Adresse deiner Einladung.");
    case "form_param_format_invalid":
    case "form_identifier_invalid":
    case "email_address_invalid":
      return t("Введите полный адрес электронной почты.", "Bitte gib eine vollständige E-Mail-Adresse ein.");
    case "form_code_incorrect":
      return t("Код неверный. Проверьте последнее письмо.", "Der Code stimmt nicht. Prüfe den Code in der neuesten E-Mail.");
    case "verification_expired":
    case "verification_failed":
    case "verification_attempts_exceeded":
    case "sign_in_attempt_not_found":
      return t("Код больше не действует. Запросите новый.", "Der Code ist nicht mehr gültig. Fordere einen neuen an.");
    case "too_many_requests":
    case "too_many_attempts":
    case "user_locked":
      return t("Слишком много попыток. Попробуйте позже.", "Zu viele Versuche. Bitte warte etwas und probiere es erneut.");
    case "digits":
      return t("Введите все шесть цифр.", "Bitte gib alle sechs Ziffern ein.");
    case "oauth":
      return t("Вход не завершён. Попробуйте ещё раз или войдите по почте.", "Die Anmeldung wurde abgebrochen. Versuche es erneut oder nutze deine E-Mail-Adresse.");
    case "offline":
      return t("Нет интернета. Подключитесь к сети и повторите попытку.", "Du bist offline. Prüfe die Verbindung und versuche es erneut.");
    default:
      return t("Не удалось войти. Проверьте подключение и повторите попытку.", "Anmeldung fehlgeschlagen. Prüfe deine Verbindung und versuche es erneut.");
  }
}

type SignIn = Pick<SignInFutureResource, "create" | "emailCode" | "status" | "finalize">;
type SignUp = Pick<SignUpFutureResource, "create" | "status" | "finalize">;

export async function sendCode(signIn: SignIn, email: string, registration: boolean) {
  const start = await signIn.create({ identifier: email, ...(registration ? { signUpIfMissing: true } : {}) });
  if (start.error) throw start.error;
  const sent = await signIn.emailCode.sendCode();
  if (sent.error) throw sent.error;
}

// No registration before proof of mailbox ownership. A normal invalid code must
// never fall through to sign-up. Let Clerk handle any additional requirements.
export async function verifyCode(signIn: SignIn, signUp: SignUp, code: string, registration: boolean) {
  const result = await signIn.emailCode.verifyCode({ code });
  if (result.error) {
    if (!registration || authCode(result.error) !== "sign_up_if_missing_transfer") throw result.error;
    const created = await signUp.create({ transfer: true });
    if (created.error) throw created.error;
    if (signUp.status !== "complete") return "sign-up";
    const active = await signUp.finalize();
    if (active.error) throw active.error;
  } else {
    if (signIn.status !== "complete") return "sign-in";
    const active = await signIn.finalize();
    if (active.error) throw active.error;
  }
  return "complete";
}
