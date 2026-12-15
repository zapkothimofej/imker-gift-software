import { STORAGE_KEY, parseState } from "./hive-state";
import { siteOrigin } from "./brand";

export const legacyOrigin = "https://imker-gift-software.vercel.app";
export const cloudOrigin = siteOrigin;
export const transferFlag = "medova-transfer";
const ownerKey = STORAGE_KEY + ":owner";

// Bind the guest journal to its first account, even if the account has no
// cloud records yet. Existing installations may only have account caches.
export async function claimGuest(userId: string) {
  const claim = () => {
    const owner = localStorage.getItem(ownerKey);
    if (owner !== null) return owner === userId;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith("medova-cloud-v1:") && key !== "medova-cloud-v1:" + userId)
        return false;
    }
    localStorage.setItem(ownerKey, userId);
    return localStorage.getItem(ownerKey) === userId;
  };
  if (navigator.locks) return navigator.locks.request(ownerKey, claim);
  return localStorage.getItem(ownerKey) === userId;
}

// Only the exact Medova window that initiated the handoff can receive data.
export function serveGuest(peer: Window, closeAfter: boolean) {
  const receive = async (event: MessageEvent) => {
    if (event.origin !== cloudOrigin || event.source !== peer ||
        event.data?.type !== "medova-request" || typeof event.data.userId !== "string") return;
    window.removeEventListener("message", receive);
    try {
      const trusted = await claimGuest(event.data.userId);
      const raw = localStorage.getItem(STORAGE_KEY);
      const data = raw && parseState(raw);
      peer.postMessage({ type: "medova-guest", data, trusted, userId: event.data.userId }, cloudOrigin);
    } catch {
      peer.postMessage({ type: "medova-guest", failed: true, userId: event.data.userId }, cloudOrigin);
    }
    if (closeAfter) window.close();
  };
  window.addEventListener("message", receive);
  return () => window.removeEventListener("message", receive);
}
