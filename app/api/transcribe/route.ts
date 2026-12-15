import { recognize } from "../../lib/recognize";
import { limited, sameSite } from "../../lib/web-requests";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!sameSite(request)) return new Response(null, { status: 403 });
  if (Number(request.headers.get("content-length")) > 4_100_000)
    return new Response(null, { status: 413 });
  const inbound = await request.formData().catch(() => null);
  if (!inbound) {
    return NextResponse.json({ error: "Неверный формат аудиозапроса." }, { status: 400 });
  }
  const audio = inbound.get("audio");
  const language = inbound.get("language");
  if (!(audio instanceof File) || audio.size === 0 || !["de", "ru", null].includes(language as string | null)) {
    return new Response(null, { status: 400 });
  }
  if (audio.size > 4_000_000) return new Response(null, { status: 413 });
  if (!/^audio\/(webm|mp4|ogg|wav|x-m4a|mpeg)(;|$)/i.test(audio.type))
    return new Response(null, { status: 415 });
  if (limited(request, "upload")) return new Response(null, { status: 429 });
  return recognize(audio, language);
}
