import type { WebAccount } from "./web-sync";

export const pendingSignOut = "imker-pending-signout";
export const offlineKey = "imker-verified-account";

export function offlineIdentity(): Pick<WebAccount, "userId" | "email"> | null {
  try {
    const identity = JSON.parse(localStorage.getItem(offlineKey) ?? "null");
    return typeof identity?.userId === "string" && identity.userId && typeof identity.email === "string"
      ? { userId: identity.userId, email: identity.email } : null;
  } catch { return null; }
}

export function forgetOffline(userId?: string) {
  try {
    if (!userId || offlineIdentity()?.userId === userId) localStorage.removeItem(offlineKey);
  } catch { /* No offline access when storage is disabled. */ }
}
