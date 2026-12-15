import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export async function checkBeta(config, env, request = fetch) {
  const issues = [];
  if (!config.ios?.bundleIdentifier) issues.push("iOS Bundle-ID fehlt");
  if (!config.android?.package) issues.push("Android-Paketname fehlt");
  if (!config.extra?.eas?.projectId) issues.push("EAS-Projekt fehlt");
  if (env.EXPO_PUBLIC_BETA !== "1") issues.push("EXPO_PUBLIC_BETA muss 1 sein");
  if (!/^pk_live_[A-Za-z0-9_-]+={0,2}$/.test(env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? ""))
    issues.push("Öffentlicher Clerk-Produktionsschlüssel fehlt");
  const origin = env.EXPO_PUBLIC_API_URL || "https://imker-gift-software.vercel.app";
  if (!URL.canParse(origin) || new URL(origin).origin !== origin || !origin.startsWith("https://")) {
    issues.push("API benötigt eine HTTPS-Adresse ohne Pfad oder Zugangsdaten");
    return issues;
  }
  if (env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith("pk_live_")) {
    try {
      const probe = await request(origin + "/api/beta", {
        headers: { "x-beta-publishable-key": env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY },
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      });
      if (probe.status !== 204) issues.push("Serverkonfiguration oder Datenbank nicht bereit (" + probe.status + ")");
    } catch {
      issues.push("Serverprüfung fehlgeschlagen");
    }
  }
  for (const route of ["/api/beta", "/api/beta/journal", "/api/beta/transcribe"]) {
    try {
      const response = await request(origin + route, {
        method: "POST",
        headers: { "content-type": "application/json", "x-beta-platform": "ios" },
        body: JSON.stringify({ platform: "ios", action: "check" }),
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      });
      if (response.status !== 401) issues.push(route + " erwartet 401, erhielt " + response.status);
    } catch {
      issues.push(route + " nicht erreichbar");
    }
  }
  return issues;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { expo } = JSON.parse(await readFile(new URL("../app.json", import.meta.url), "utf8"));
  const issues = await checkBeta(expo, process.env);
  if (issues.length) {
    console.error(issues.join("\n"));
    process.exitCode = 1;
  } else console.log("Beta-Build-Konfiguration und anonyme API-Anfragen geprüft.");
}
