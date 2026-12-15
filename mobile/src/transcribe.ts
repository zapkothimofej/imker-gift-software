import { Platform } from "react-native";
import { File, UploadType } from "expo-file-system";

const server =
  process.env.EXPO_PUBLIC_API_URL || "https://imker-gift-software.vercel.app";

export class DictationLimit extends Error {}

export async function transcribe(
  uri: string,
  language: "ru" | "de",
  signal: AbortSignal,
  token?: string,
) {
  const endpoint =
    server + (token ? "/api/beta/transcribe" : "/api/transcribe");
  const result = await new File(uri).upload(endpoint, {
    headers: token
      ? { Authorization: "Bearer " + token, "x-beta-platform": Platform.OS }
      : undefined,
    uploadType: UploadType.MULTIPART,
    fieldName: "audio",
    mimeType: "audio/mp4",
    parameters: { language },
    signal,
    sessionType: "foreground",
  });
  if (result.status === 429 && token) throw new DictationLimit();
  if (result.status !== 200) throw new Error("HTTP " + result.status);
  const payload = JSON.parse(result.body);
  if (typeof payload?.text !== "string") throw new Error("Missing transcript");
  return payload.text.trim() as string;
}
