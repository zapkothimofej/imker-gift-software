import { NextResponse } from "next/server";

// Burst protection per running function. The project key never leaves this route.
const recent = new Map<string, number[]>();

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin !== new URL(request.url).origin || request.headers.get("x-imker-dictation") !== "live") {
    return new Response(null, { status: 403 });
  }
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) return new Response(null, { status: 503 });

  const ip = request.headers.get("x-real-ip") ?? "local";
  const cutoff = Date.now() - 60000;
  for (const [key, times] of recent) {
    if (times[times.length - 1] < cutoff) recent.delete(key);
  }
  const times = (recent.get(ip) ?? []).filter((time) => time > cutoff);
  if (times.length >= 15) return new Response(null, { status: 429 });
  recent.set(ip, [...times, Date.now()]);

  try {
    const response = await fetch("https://api.elevenlabs.io/v1/single-use-token/realtime_scribe", {
      method: "POST",
      headers: { "xi-api-key": apiKey },
      cache: "no-store",
      signal: AbortSignal.timeout(6000)
    });
    if (response.ok) {
      const { token } = await response.json();
      if (typeof token === "string" && token) {
        return NextResponse.json({ token }, { headers: { "Cache-Control": "private, no-store" } });
      }
    }
  } catch {
    // The local recording still works when the token service is unavailable.
  }
  return new Response(null, { status: 502 });
}
