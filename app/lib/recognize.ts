import { NextResponse } from "next/server";

export async function recognize(audio: File, language: FormDataEntryValue | null) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) return new Response(null, { status: 503 });

  const outbound = new FormData();
  outbound.append("model_id", "scribe_v3");
  outbound.append("language_code", language === "de" ? "de" : "ru");
  outbound.append("tag_audio_events", "false");
  outbound.append("no_verbatim", "true");
  const extensions: Record<string, string> = {
    "audio/mp4": "mp4", "audio/x-m4a": "m4a", "audio/ogg": "ogg", "audio/wav": "wav", "audio/mpeg": "mp3",
  };
  outbound.append("file", audio, "recording." + (extensions[audio.type.split(";")[0].toLowerCase()] ?? "webm"));
  try {
    const response = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
      method: "POST",
      headers: { "xi-api-key": apiKey },
      body: outbound,
      cache: "no-store",
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) return new Response(null, { status: response.status === 429 ? 429 : 502 });
    const text = (await response.json())?.text;
    if (typeof text !== "string" || !text.trim()) return new Response(null, { status: 422 });
    return NextResponse.json({ text: text.trim() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return new Response(null, { status: 502 });
  }
}
