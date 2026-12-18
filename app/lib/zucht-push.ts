import { sendNotification } from "web-push";
import { parseSubscription } from "./zucht-push-validation";

export function pushConfig() {
  const publicKey = process.env.ZUCHT_VAPID_PUBLIC_KEY,
    privateKey = process.env.ZUCHT_VAPID_PRIVATE_KEY;
  return publicKey && privateKey
    ? { publicKey, privateKey, subject: "https://imker.thimofej.de" }
    : null;
}
export async function sendPush(
  input: unknown,
  message: { title: string; body: string },
) {
  const vapidDetails = pushConfig();
  if (!vapidDetails) throw Error("VAPID missing");
  const subscription = parseSubscription(input);
  try {
    await sendNotification(subscription, JSON.stringify(message), {
      vapidDetails,
      TTL: 14400,
      timeout: 8000,
      urgency: "normal",
    });
    return "sent";
  } catch (e) {
    const status = (e as { statusCode?: number })?.statusCode;
    return status === 404 || status === 410 ? "expired" : "retry";
  }
}
