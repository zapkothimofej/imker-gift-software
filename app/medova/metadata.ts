import type { Metadata } from "next";
import { appName, siteOrigin } from "../lib/brand";

export const pages = { de: siteOrigin + "/", ru: siteOrigin + "/ru" };

export function landingMetadata(language: keyof typeof pages): Metadata {
  const german = language === "de";
  const title = german ? "Imker Logbuch · Die Stockkarte zum Diktieren" : "Дневник пчеловода · Голосовые записи на пасеке";
  const description = german
    ? "Diktiere deine Durchsicht am Bienenstand und behalte den Plan für jedes Volk im Blick. Auf Deutsch und Russisch, direkt im Browser."
    : "Диктуйте результаты осмотра и смотрите план на следующий визит по каждому улью. На русском и немецком языках.";
  const cover = {
    url: siteOrigin + "/logbuch-" + language + ".png",
    width: 1200, height: 630,
    alt: german ? "Was war noch mal bei Volk 3? Bienenstöcke auf einer Obstwiese." :
      "Что там было в улье № 3? Ульи в яблоневом саду.",
  };
  return {
    title, description,
    alternates: { canonical: pages[language], languages: pages },
    openGraph: {
      type: "website", title, description, url: pages[language],
      siteName: appName[language], locale: german ? "de_DE" : "ru_RU",
      alternateLocale: german ? "ru_RU" : "de_DE", images: [cover],
    },
    twitter: { card: "summary_large_image", title, description, images: [cover] },
  };
}
