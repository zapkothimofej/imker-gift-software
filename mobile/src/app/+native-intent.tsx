import { callback } from "../social-login";

// Clerk consumes the nonce in the browser session. Keep it out of router history.
export function redirectSystemPath({ path }: { path: string }) {
  return path.split(/[?#]/, 1)[0] === callback ? "/" : path;
}
