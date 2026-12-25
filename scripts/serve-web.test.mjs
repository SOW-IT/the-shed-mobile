import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { fileFor, webServer } from "./serve-web.mjs";

const root = mkdtempSync(join(tmpdir(), "serve-web-"));
const dir = join(root, "dist");
mkdirSync(join(dir, "_expo/static"), { recursive: true });
writeFileSync(join(dir, "index.html"), "<html>app</html>");
writeFileSync(join(dir, "_expo/static/entry.js"), "app()");
writeFileSync(join(root, "secret.txt"), "not served");

describe("fileFor", () => {
  test("a file of the build, or index.html for a route the app draws", () => {
    expect(fileFor(dir, "/_expo/static/entry.js")).toBe(join(dir, "_expo/static/entry.js"));
    expect(fileFor(dir, "/")).toBe(join(dir, "index.html"));
    expect(fileFor(dir, "/games/hop")).toBe(join(dir, "index.html"));
  });

  test("a missing file of the build is a 404, not a page", () => {
    expect(fileFor(dir, "/_expo/static/gone.js")).toBeNull();
    expect(fileFor(dir, "/assets/gone.png")).toBeNull();
  });

  test("nothing outside the folder, and a path that can't be read is a 404", () => {
    expect(fileFor(dir, "/../secret.txt")).toBe(join(dir, "index.html"));
    expect(fileFor(dir, "/%2e%2e%2fsecret.txt")).toBe(join(dir, "index.html"));
    expect(fileFor(dir, "/%E0%A4%A")).toBeNull();
  });
});

describe("webServer", () => {
  const server = webServer(dir);
  let base;
  beforeAll(async () => {
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  afterAll(() => server.close());

  test("serves scripts as scripts and pages as pages", async () => {
    const script = await fetch(`${base}/_expo/static/entry.js?v=1`);
    expect(script.headers.get("content-type")).toContain("text/javascript");
    expect(await script.text()).toBe("app()");
    const page = await fetch(`${base}/world?map=1`);
    expect(page.headers.get("content-type")).toContain("text/html");
    expect(await page.text()).toBe("<html>app</html>");
    expect((await fetch(`${base}/assets/gone.png`)).status).toBe(404);
  });
});
