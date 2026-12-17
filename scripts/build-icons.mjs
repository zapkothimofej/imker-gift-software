import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

// Keep the installed app and the small illustration in the journal in sync.
const artwork = await readFile(new URL("../public/apiary.svg", import.meta.url), "utf8");
const inside = artwork.slice(artwork.indexOf(">") + 1, artwork.lastIndexOf("</svg>"));
const icon = (edge, size, rounded = false) => {
  const x = 85 - edge / 2;
  const y = 72 - edge / 2;
  const paper = `<rect x="${x}" y="${y}" width="${edge}" height="${edge}" rx="${rounded ? 34 : 0}" fill="#fff1cd"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${x} ${y} ${edge} ${edge}">
${paper}${inside}</svg>\n`;
};

await writeFile(new URL("../public/icon.svg", import.meta.url), icon(150, 512, true));
for (const [file, size, edge] of [
  ["public/apple-touch-icon.png", 180, 160],
  ["public/icon-192.png", 192, 160],
  // Leave room for circular masks, including the leaves at the base.
  ["public/icon-512.png", 512, 198],
]) {
  const target = new URL("../" + file, import.meta.url);
  await sharp(Buffer.from(icon(edge, size))).removeAlpha().png({ compressionLevel: 9 }).toFile(target.pathname);
}
