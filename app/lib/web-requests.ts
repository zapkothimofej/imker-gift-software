type Operation = "upload" | "live" | "translate";

// A small burst guard per running function. Count live and fallback requests
// separately so a connection failure does not consume two upload attempts.
const recent = new Map<string, number[]>();

export function sameSite(request: Request) {
  const origin = request.headers.get("origin");
  return request.headers.get("sec-fetch-site") !== "cross-site" &&
    (!origin || origin === new URL(request.url).origin);
}

export function limited(request: Request, operation: Operation) {
  const ip = request.headers.get("x-vercel-forwarded-for") ?? request.headers.get("x-real-ip") ?? "local";
  const key = operation + ":" + ip;
  const now = Date.now();
  const times = (recent.get(key) ?? []).filter(time => time > now - 60_000);
  if (times.length >= 15) return true;
  if (recent.size >= 1024 && !recent.has(key)) recent.delete(recent.keys().next().value!);
  recent.set(key, [...times, now]);
  return false;
}
