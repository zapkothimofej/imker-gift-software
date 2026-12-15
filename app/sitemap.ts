import type { MetadataRoute } from "next";
import { pages } from "./medova/metadata";

export default function sitemap(): MetadataRoute.Sitemap {
  return Object.values(pages).map(url => ({ url, alternates: { languages: pages } }));
}
