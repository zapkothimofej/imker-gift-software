import { NextResponse } from "next/server";

import { limited } from "../../lib/web-requests";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin !== new URL(request.url).origin || request.headers.get("x-imker-dictation") !== "live") {
    return new Response(null, { status: 403 });
  }
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) return new Response(null, { status: 503 });

  if (limited(request, "live")) return new Response(null, { status: 429 });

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
