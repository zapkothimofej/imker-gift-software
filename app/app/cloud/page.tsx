import { parsePublishableKey } from "@clerk/shared/keys";
import { clerkJSScriptUrl } from "@clerk/shared/loadClerkJsScript";
import { connection } from "next/server";
import { authOptions } from "../../lib/web-auth";
import Cloud from "./cloud";

export const metadata = { robots: { index: false, follow: false } };

// Start the configuration request alongside the browser SDK. Only the public
// capabilities are cached, never cookies, tokens or a user's session.
async function methods(frontendApi: string) {
  try {
    const response = await fetch("https://" + frontendApi + "/v1/environment", {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return null;
    const enabled = authOptions(await response.json());
    return enabled.emailCode || enabled.providers.length ? enabled : null;
  } catch {
    return null;
  }
}

export default async function CloudPage() {
  await connection();
  const key = process.env.CLERK_PUBLISHABLE_KEY;
  const settings = parsePublishableKey(key);
  if (!settings || !key) return <Cloud />;
  return <>
    <link rel="preconnect" href={"https://" + settings.frontendApi} crossOrigin="anonymous" />
    <Cloud publishableKey={key} script={clerkJSScriptUrl({ publishableKey: key })} methods={methods(settings.frontendApi)} />
  </>;
}
