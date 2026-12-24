import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PINNED } from "./pinnedBrowser.mjs";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = join(ROOT, "assets/images/plains");

export const load = async (file) => {
  const { runnerImport } = await import("vite");
  return (await runnerImport(join(ROOT, file), { configFile: false, logLevel: "silent" })).module;
};

export const seeded = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

export const creature = (name, body, ink, size = 256) => ({
  name,
  svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="display:block"><g stroke="${ink}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`,
  width: size,
  height: size,
});

export const drawPictures = async (pictures) => {
  const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1].split(",") : null;
  const wanted = pictures.filter((picture) => !only || only.includes(picture.name));
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  try {
    for (const { name, svg, width, height } of wanted) {
      const page = await browser.newPage({ ...PINNED, viewport: { width, height }, deviceScaleFactor: 1 });
      await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${svg}</body></html>`);
      writeFileSync(join(OUT, name), await page.locator("svg").screenshot(name.endsWith(".jpg") ? { type: "jpeg", quality: 82 } : { omitBackground: true }));
      await page.close();
    }
  } finally {
    await browser.close();
  }
  console.log(`Drew ${wanted.map((picture) => picture.name).join(", ")}`);
};
