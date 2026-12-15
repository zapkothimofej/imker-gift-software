import { authorize, reserveDictation } from "../../../lib/beta";
import { recognize } from "../../../lib/recognize";

export async function POST(request: Request) {
  const platform = request.headers.get("x-beta-platform");
  if (platform !== "ios" && platform !== "android")
    return new Response(null, { status: 400 });
  if (!request.headers.get("authorization")?.startsWith("Bearer "))
    return new Response(null, { status: 401 });
  if (Number(request.headers.get("content-length")) > 3_100_000)
    return new Response(null, { status: 413 });
  try {
    const { seat, status } = await authorize(request, platform);
    if (!seat) return new Response(null, { status });
    const data = await request.formData().catch(() => null);
    const audio = data?.get("audio");
    const language = data?.get("language");
    if (!(audio instanceof File) || !audio.size || (language !== "de" && language !== "ru"))
      return new Response(null, { status: 400 });
    if (audio.size > 3_000_000) return new Response(null, { status: 413 });
    if (audio.type !== "audio/mp4" || (await audio.slice(4, 8).text()) !== "ftyp")
      return new Response(null, { status: 415 });
    if (!process.env.ELEVENLABS_API_KEY) return new Response(null, { status: 503 });
    if (!(await reserveDictation(seat.id))) return new Response(null, { status: 429 });
    return await recognize(audio, language);
  } catch {
    return new Response(null, { status: 503 });
  }
}
