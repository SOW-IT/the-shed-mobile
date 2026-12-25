import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { checkSwaps, fileFor, parseSwaps, webServer } from "./serve-web.mjs";

const root = mkdtempSync(join(tmpdir(), "serve-web-"));
const dir = join(root, "dist");
mkdirSync(join(dir, "_expo/static"), { recursive: true });
writeFileSync(join(dir, "index.html"), "<html>app</html>");
writeFileSync(join(dir, "_expo/static/entry.js"), "app()");
writeFileSync(join(dir, "_expo/static/urls.js"), 'connect("http://127.0.0.1:3270", "ws://127.0.0.1:8794", "http://127.0.0.1:3270")');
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

describe("checkSwaps", () => {
  const [convex, room] = ["http://127.0.0.1:3270", "ws://127.0.0.1:8794"];
  const swaps = (...from) => from.map((address) => [address, "http://127.0.0.1:1"]);

  test("passes when a script holds every address, or it may be missing", () => {
    expect(() => checkSwaps(dir, swaps(convex, room))).not.toThrow();
    expect(() => checkSwaps(dir, swaps(convex, "http://127.0.0.1:3271"), ["http://127.0.0.1:3271"])).not.toThrow();
    expect(() => checkSwaps(join(root, "none"), [])).not.toThrow();
  });

  test("an address no script holds, or one a page holds, stops the second lane", () => {
    expect(() => checkSwaps(dir, swaps("http://127.0.0.1:3271"))).toThrow("no script of the build holds http://127.0.0.1:3271");
    const paged = join(root, "paged");
    mkdirSync(paged);
    writeFileSync(join(paged, "index.html"), `<script>connect("${convex}")</script>`);
    expect(() => checkSwaps(paged, swaps(convex))).toThrow("index.html holds");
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

  test("a second lane's scripts hold its own backend's addresses", async () => {
    const lane = webServer(dir, parseSwaps("http://127.0.0.1:3270=http://127.0.0.1:3272,ws://127.0.0.1:8794=ws://127.0.0.1:8795"));
    await new Promise((resolve) => lane.listen(0, "127.0.0.1", resolve));
    const from = `http://127.0.0.1:${lane.address().port}`;
    expect(await (await fetch(`${from}/_expo/static/urls.js`)).text()).toBe('connect("http://127.0.0.1:3272", "ws://127.0.0.1:8795", "http://127.0.0.1:3272")');
    expect(await (await fetch(`${from}/`)).text()).toBe("<html>app</html>");
    lane.close();
    expect(await (await fetch(`${base}/_expo/static/urls.js`)).text()).toContain("3270");
  });

  test("a swap that isn't from=to is refused", () => {
    expect(parseSwaps(undefined)).toEqual([]);
    expect(() => parseSwaps("http://127.0.0.1:3270")).toThrow("from=to");
  });
});
