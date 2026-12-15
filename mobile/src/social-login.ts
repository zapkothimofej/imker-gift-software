export const callback = "imkerjournal://sso-callback";
export const strategies = ["oauth_google", "oauth_apple"] as const;
export type Strategy = (typeof strategies)[number];

export function signInProviders(factors: unknown) {
  return strategies.filter(
    (strategy) => Array.isArray(factors) && factors.includes(strategy),
  );
}

export function loginResult(result: {
  authSessionResult: { type: string } | null;
  createdSessionId: string | null;
  signIn?: { existingSession?: { sessionId: string } | null } | null;
  signUp?: { existingSession?: { sessionId: string } | null } | null;
}) {
  if (
    result.createdSessionId ||
    result.signIn?.existingSession?.sessionId ||
    result.signUp?.existingSession?.sessionId
  )
    return "complete";
  const type = result.authSessionResult?.type;
  return type === "cancel" || type === "dismiss" ? "cancel" : "incomplete";
}
