import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";

export function arcadeHashes() {
  const folder = new URL("../../assets/images/arcade/", import.meta.url);
  const digest = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
  const images = readdirSync(folder).filter((file) => file.endsWith(".png")).sort();
  return {
    recipe: digest(new URL("../arcade-art.mjs", import.meta.url)),
    images: Object.fromEntries(images.map((file) => [file, digest(new URL(file, folder))])),
  };
}
