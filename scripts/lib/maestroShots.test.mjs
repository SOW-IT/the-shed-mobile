import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, test } from "vitest";
import { collectShots, findShot } from "./maestroShots.mjs";

const put = (root, path, body = path) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), body);
};

const fresh = () => mkdtempSync(join(tmpdir(), "maestro-shots-"));

describe("findShot", () => {
  test("finds a screenshot where Maestro 2.12 puts it", () => {
    const root = fresh();
    put(root, "2026-12-08_151839/ios-flow/takeScreenshot/verify-shots/admin-home.frame.png");
    expect(findShot(root, "admin-home.frame.png")).toBe(join(root, "2026-12-08_151839/ios-flow/takeScreenshot/verify-shots/admin-home.frame.png"));
  });

  test("finds a screenshot where Maestro 2.6 puts it", () => {
    const root = fresh();
    put(root, "screenshots/verify-shots/admin-home.frame.png");
    expect(findShot(root, "admin-home.frame.png")).toBe(join(root, "screenshots/verify-shots/admin-home.frame.png"));
  });

  test("ignores Maestro's own screenshots and a folder that isn't there", () => {
    const root = fresh();
    put(root, "2026-12-08_151839/ios-flow/screenshots/admin-home.frame.png");
    expect(findShot(root, "admin-home.frame.png")).toBeNull();
    expect(findShot(join(root, "missing"), "admin-home.frame.png")).toBeNull();
  });
});

describe("collectShots", () => {
  test("moves the flow's screenshots into the folder, keeping subfolders", () => {
    const root = fresh();
    const dest = join(fresh(), "checks");
    put(root, "2026-12-08_151839/hop/takeScreenshot/verify-shots/check-hop-start.png", "start");
    put(root, "2026-12-08_151839/hop/takeScreenshot/verify-shots/more/check-hop-end.png", "end");
    put(root, "2026-12-08_151839/hop/screenshots/screenshot-failed.png");
    expect(collectShots(root, dest).sort()).toEqual(["check-hop-start.png", "more/check-hop-end.png"]);
    expect(readFileSync(join(dest, "check-hop-start.png"), "utf8")).toBe("start");
    expect(readFileSync(join(dest, "more/check-hop-end.png"), "utf8")).toBe("end");
    expect(readdirSync(join(root, "2026-12-08_151839/hop/takeScreenshot/verify-shots"))).toEqual(["more"]);
  });
});
