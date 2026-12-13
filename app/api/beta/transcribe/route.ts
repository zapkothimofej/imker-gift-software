import { authorize } from "../../../lib/beta";
import { POST as transcribe } from "../../transcribe/route";

export async function POST(request: Request) {
  const platform = request.headers.get("x-beta-platform");
  if (platform !== "ios" && platform !== "android")
    return new Response(null, { status: 400 });
  try {
    const access = await authorize(request, platform);
    if (access.status !== 200)
      return new Response(null, { status: access.status });
  } catch {
    return new Response(null, { status: 503 });
  }
  return transcribe(request);
}
