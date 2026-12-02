import { afterEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import { appStoreLookupUrl } from "./appInstalls";
import { notify } from "./requests";
import { ADMIN, asUser, seeded } from "../test/convexFixture";
import { storeHasNewer } from "../shared/appLinks";
import { updateButtonFor } from "../src/lib/otaUpdateButton";

const EVA = "eva@sow.org.au";
const EVENT = "/event-requests/abc/risk";

describe("app versions", () => {
  test("the app reports its version per kind of phone", async () => {
    const t = await seeded();
    expect(await t.mutation(api.appInstalls.report, { platform: "ios", version: "2.3.1" })).toBeNull();
    await expect(
      asUser(t, EVA).mutation(api.appInstalls.report, { platform: "ios", version: "latest" })
    ).rejects.toThrow(/isn't an app version/);
    await asUser(t, EVA).mutation(api.appInstalls.report, { platform: "ios", version: "2.3.1" });
    await asUser(t, EVA).mutation(api.appInstalls.report, { platform: "ios", version: "2.3.2" });
    const rows = await t.run((ctx) => ctx.db.query("appInstalls").collect());
    expect(rows.map((r) => [r.email, r.platform, r.version])).toEqual([[EVA, "ios", "2.3.2"]]);
  });

  test("emailed and bell links point straight at the page, whatever app version reported in", async () => {
    const t = await seeded();
    await asUser(t, ADMIN).mutation(api.appInstalls.report, { platform: "android", version: "2.9.25" });
    await t.run((ctx) => notify(ctx, { to: ADMIN, subject: "Hi", body: "Body", url: EVENT }));
    await t.run((ctx) => notify(ctx, { to: ADMIN, subject: "No link", body: "Body" }));
    const bodies = await t.run(async (ctx) =>
      (await ctx.db.system.query("_scheduled_functions").collect())
        .map((f) => f.args[0] as { body?: string; subject?: string })
        .filter((a) => a.subject)
        .map((a) => a.body)
    );
    expect(bodies[0]).toMatch(/event-requests\/abc\/risk$/);
    expect(bodies[1]).toMatch(/Open in THE SHED: \S+$/);
    const feed = await asUser(t, ADMIN).query(api.notifications.feed, {
      paginationOpts: { numItems: 10, cursor: null },
      appVersion: "2.9.25",
    });
    expect(feed!.page.map((n) => [n.title, n.url])).toEqual([
      ["No link", null],
      ["Hi", EVENT],
    ]);
  });
});

describe("update status", () => {
  test("names the newer of the recommended and minimum versions as the one to update to", async () => {
    const t = await seeded();
    await t.mutation(internal.appInstalls.setUpdatePolicy, {
      platform: "android",
      recommended: "2.9.1",
      minimum: "2.9.4",
    });
    expect(
      await t.query(api.appInstalls.updateStatus, { platform: "android", version: "2.9.0" })
    ).toEqual({ status: "required", latest: "2.9.4", message: null });
    await t.mutation(internal.appInstalls.setUpdatePolicy, {
      platform: "android",
      recommended: "2.10.0",
    });
    expect(
      await t.query(api.appInstalls.updateStatus, { platform: "android", version: "2.9.4" })
    ).toEqual({ status: "recommended", latest: "2.10.0", message: null });
    await t.mutation(internal.appInstalls.setUpdatePolicy, {
      platform: "android",
      recommended: "2.9.4",
    });
    expect(
      await t.query(api.appInstalls.updateStatus, { platform: "android", version: "2.9.4" })
    ).toEqual({ status: "ok", latest: "2.9.4", message: null });
  });
});

describe("over-the-air versions", () => {
  const policy = (t: Awaited<ReturnType<typeof seeded>>) =>
    t.run((ctx) => ctx.db.query("appUpdatePolicy").collect());

  const afterOta = async () => {
    const t = await seeded();
    await t.mutation(internal.appInstalls.setUpdatePolicy, { platform: "ios", recommended: "2.12.18", minimum: "2.10.0" });
    await t.mutation(internal.appInstalls.raiseLatestOta, { platform: "ios", version: "2.12.40" });
    return t;
  };

  test("an app that doesn't say it takes over-the-air updates is only measured against the store versions", async () => {
    const t = await afterOta();
    expect(await t.query(api.appInstalls.updateStatus, { platform: "ios", version: "2.12.36" })).toEqual({
      status: "ok",
      latest: "2.12.18",
      message: null,
    });
    expect(await t.query(api.appInstalls.updateStatus, { platform: "ios", version: "2.12.10" })).toEqual({
      status: "recommended",
      latest: "2.12.18",
      message: null,
    });
    expect(await t.query(api.appInstalls.updateStatus, { platform: "ios", version: "2.9.0" })).toEqual({
      status: "required",
      latest: "2.12.18",
      message: null,
    });
  });

  test("an app that takes over-the-air updates hears about the newest one apart, never as a store prompt", async () => {
    const t = await afterOta();
    const status = (version: string) =>
      t.query(api.appInstalls.updateStatus, { platform: "ios", version, ota: true });
    expect(await status("2.12.36")).toEqual({
      status: "ok",
      latest: "2.12.18",
      message: null,
      storeVersion: "2.12.18",
      storeLive: null,
      latestOta: "2.12.40",
    });
    expect(await status("2.12.10")).toMatchObject({ status: "recommended", latest: "2.12.18", latestOta: "2.12.40" });
    expect(await status("2.9.0")).toMatchObject({ status: "required", latest: "2.12.18", storeVersion: "2.12.18" });
    await t.mutation(internal.appInstalls.setUpdatePolicy, { platform: "ios", recommended: "2.13.0" });
    expect(await status("2.12.40")).toMatchObject({ status: "recommended", latest: "2.13.0", storeVersion: "2.13.0" });
  });

  test("the store's live version beats the hand-set recommended one, in both directions", async () => {
    const t = await afterOta();
    const status = (version: string) =>
      t.query(api.appInstalls.updateStatus, { platform: "ios", version, ota: true });
    await t.mutation(internal.appInstalls.setUpdatePolicy, { platform: "ios", recommended: "2.14.90" });
    await t.mutation(internal.appInstalls.recordStoreVersion, { platform: "ios", version: "2.11.10" });
    expect(await status("2.11.10")).toMatchObject({ status: "ok", latest: "2.11.10", storeLive: "2.11.10" });
    expect(await t.query(api.appInstalls.updateStatus, { platform: "ios", version: "2.11.10" })).toEqual({
      status: "ok",
      latest: "2.11.10",
      message: null,
    });
    await t.mutation(internal.appInstalls.setUpdatePolicy, { platform: "ios", recommended: "2.9.0" });
    await t.mutation(internal.appInstalls.recordStoreVersion, { platform: "ios", version: "2.14.90" });
    expect(await status("2.11.10")).toMatchObject({ status: "recommended", latest: "2.14.90", storeLive: "2.14.90" });
  });

  test("with no policy every app is up to date", async () => {
    const t = await seeded();
    expect(await t.query(api.appInstalls.updateStatus, { platform: "android", version: "2.12.36" })).toEqual({
      status: "ok",
      latest: null,
      message: null,
    });
    expect(
      await t.query(api.appInstalls.updateStatus, { platform: "android", version: "2.12.36", ota: true })
    ).toEqual({ status: "ok", latest: null, message: null, storeVersion: null, storeLive: null, latestOta: null });
  });

  test("raising it leaves the recommended version, minimum and message alone", async () => {
    const t = await seeded();
    await t.mutation(internal.appInstalls.setUpdatePolicy, {
      platform: "android",
      minimum: "2.10.0",
      recommended: "2.12.9",
      message: "New check-in",
    });
    expect(
      await t.mutation(internal.appInstalls.raiseLatestOta, { platform: "android", version: "2.12.10" })
    ).toEqual({ raised: true, previous: null, latestOta: "2.12.10" });
    expect(
      await t.mutation(internal.appInstalls.raiseLatestOta, { platform: "android", version: "2.12.11" })
    ).toEqual({ raised: true, previous: "2.12.10", latestOta: "2.12.11" });
    expect(
      (await policy(t)).map(({ minimum, recommended, latestOta, message }) => [minimum, recommended, latestOta, message])
    ).toEqual([["2.10.0", "2.12.9", "2.12.11", "New check-in"]]);
  });

  test("sets it when there is no policy yet", async () => {
    const t = await seeded();
    expect(
      await t.mutation(internal.appInstalls.raiseLatestOta, { platform: "ios", version: "2.12.38" })
    ).toEqual({ raised: true, previous: null, latestOta: "2.12.38" });
    expect((await policy(t)).map(({ platform, recommended, latestOta }) => [platform, recommended, latestOta])).toEqual([
      ["ios", undefined, "2.12.38"],
    ]);
  });

  test.each([["2.12.38"], ["2.12.37"], ["2.9.40"]])("never lowers 2.12.38 to %s", async (version) => {
    const t = await seeded();
    await t.mutation(internal.appInstalls.setUpdatePolicy, { platform: "ios", latestOta: "2.12.38" });
    expect(await t.mutation(internal.appInstalls.raiseLatestOta, { platform: "ios", version })).toEqual({
      raised: false,
      previous: "2.12.38",
      latestOta: "2.12.38",
    });
    expect((await policy(t)).map(({ latestOta }) => latestOta)).toEqual(["2.12.38"]);
  });

  test("leaves the other platform alone", async () => {
    const t = await seeded();
    await t.mutation(internal.appInstalls.setUpdatePolicy, { platform: "ios", latestOta: "2.12.1" });
    await t.mutation(internal.appInstalls.raiseLatestOta, { platform: "android", version: "2.12.38" });
    expect(
      (await policy(t)).map(({ platform, latestOta }) => [platform, latestOta]).sort()
    ).toEqual([
      ["android", "2.12.38"],
      ["ios", "2.12.1"],
    ]);
  });

  test("setting the policy by hand keeps it, and can clear it", async () => {
    const t = await afterOta();
    expect(await t.mutation(internal.appInstalls.setUpdatePolicy, { platform: "ios", recommended: "2.12.20" })).toEqual({
      minimum: "2.10.0",
      recommended: "2.12.20",
      latestOta: "2.12.40",
      message: null,
      minimumBuild: null,
      minimumBuildVersion: null,
    });
    await t.mutation(internal.appInstalls.setUpdatePolicy, { platform: "ios", latestOta: null });
    expect((await policy(t)).map(({ latestOta }) => latestOta)).toEqual([undefined]);
  });

  test("setting the policy by hand keeps the store's live version", async () => {
    const t = await afterOta();
    await t.mutation(internal.appInstalls.recordStoreVersion, { platform: "ios", version: "2.11.10" });
    await t.mutation(internal.appInstalls.setUpdatePolicy, { platform: "ios", recommended: "2.12.20" });
    expect((await policy(t)).map(({ storeLive, recommended }) => [storeLive, recommended])).toEqual([
      ["2.11.10", "2.12.20"],
    ]);
  });

  test("refuses something that isn't a version", async () => {
    const t = await seeded();
    await expect(
      t.mutation(internal.appInstalls.raiseLatestOta, { platform: "ios", version: "latest" })
    ).rejects.toThrow(/isn't an app version/);
    await expect(
      t.mutation(internal.appInstalls.setUpdatePolicy, { platform: "ios", latestOta: "soon" })
    ).rejects.toThrow(/isn't an app version/);
    await expect(
      t.mutation(internal.appInstalls.recordStoreVersion, { platform: "ios", version: "soon" })
    ).rejects.toThrow(/isn't an app version/);
    expect(await policy(t)).toEqual([]);
  });
});

describe("the App Store's live version", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const storeLive = (t: Awaited<ReturnType<typeof seeded>>) =>
    t.run(async (ctx) => (await ctx.db.query("appUpdatePolicy").collect()).map((p) => [p.platform, p.storeLive]));

  const answer = (body: unknown, status = 200) =>
    vi.fn(async () => new Response(JSON.stringify(body), { status }));

  test("the hourly lookup records the version Apple has live for the app", async () => {
    const t = await seeded();
    const fetch = answer({ resultCount: 1, results: [{ version: "2.11.10" }] });
    vi.stubGlobal("fetch", fetch);
    await t.action(internal.appInstalls.checkStoreVersions, {});
    expect(String((fetch.mock.calls[0] as unknown[])[0])).toMatch(/itunes\.apple\.com\/lookup\?id=6781592871&country=au&t=\d+$/);
    expect(await storeLive(t)).toEqual([["ios", "2.11.10"]]);
  });

  test("asks for a fresh reply every time, past Apple's cache and the fetch cache", async () => {
    const t = await seeded();
    const fetch = answer({ resultCount: 1, results: [{ version: "2.14.90" }] });
    vi.stubGlobal("fetch", fetch);
    vi.spyOn(Date, "now").mockReturnValueOnce(1_000).mockReturnValueOnce(2_000);
    await t.action(internal.appInstalls.checkStoreVersions, {});
    await t.action(internal.appInstalls.checkStoreVersions, {});
    const [first, second] = fetch.mock.calls.map((call) => call as unknown[]);
    expect(String(first[0])).not.toBe(String(second[0]));
    expect(first[1]).toMatchObject({ cache: "no-store" });
    expect(appStoreLookupUrl(1_000)).toBe("https://itunes.apple.com/lookup?id=6781592871&country=au&t=1000");
  });

  test("a stale lookup never lowers the live version; a newer one is recorded", async () => {
    const t = await seeded();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const lookUp = async (version: string) => {
      vi.stubGlobal("fetch", answer({ resultCount: 1, results: [{ version }] }));
      await t.action(internal.appInstalls.checkStoreVersions, {});
      return storeLive(t);
    };
    await t.mutation(internal.appInstalls.recordStoreVersion, { platform: "ios", version: "2.14.90" });
    expect(await lookUp("2.11.10")).toEqual([["ios", "2.14.90"]]);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("older than 2.14.90"));
    expect(await lookUp("2.14.95")).toEqual([["ios", "2.14.95"]]);
  });

  test("the guard is the lookup's: an older answer writes nothing, an equal one writes nothing, by hand sets any version", async () => {
    const t = await seeded();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const record = (version: string, onlyRaise?: boolean) =>
      t.mutation(internal.appInstalls.recordStoreVersion, { platform: "ios", version, onlyRaise });
    expect(await record("2.14.90", true)).toEqual({ changed: true, previous: null });
    expect(await record("2.11.10", true)).toEqual({ changed: false, previous: "2.14.90" });
    expect(await record("2.14.90", true)).toEqual({ changed: false, previous: "2.14.90" });
    expect(await storeLive(t)).toEqual([["ios", "2.14.90"]]);
    expect(await record("2.11.10")).toEqual({ changed: true, previous: "2.14.90" });
    expect(await storeLive(t)).toEqual([["ios", "2.11.10"]]);
  });

  test("a stale lookup can't lift a minimum store build in force", async () => {
    const t = await seeded();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await t.mutation(internal.appInstalls.setUpdatePolicy, { platform: "ios", minimumBuild: 65 });
    await t.mutation(internal.appInstalls.recordStoreVersion, { platform: "ios", version: "2.14.90" });
    vi.stubGlobal("fetch", answer({ resultCount: 1, results: [{ version: "2.11.10" }] }));
    await t.action(internal.appInstalls.checkStoreVersions, {});
    const check = await t.query(api.appInstalls.updateStatus, {
      platform: "ios",
      version: "2.14.111",
      ota: true,
      build: 64,
    });
    expect(check).toMatchObject({ status: "required", belowMinimumBuild: true, storeLive: "2.14.90" });
  });

  test("a failed or empty lookup keeps the last version", async () => {
    const t = await seeded();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await t.mutation(internal.appInstalls.recordStoreVersion, { platform: "ios", version: "2.11.10" });
    for (const fetch of [
      answer({}, 503),
      answer({ resultCount: 0, results: [] }),
      vi.fn(async () => {
        throw new Error("offline");
      }),
    ]) {
      vi.stubGlobal("fetch", fetch);
      await t.action(internal.appInstalls.checkStoreVersions, {});
    }
    expect(await storeLive(t)).toEqual([["ios", "2.11.10"]]);
  });

  test("writes only when the version changes", async () => {
    const t = await seeded();
    const record = (version: string) => t.mutation(internal.appInstalls.recordStoreVersion, { platform: "ios", version });
    expect(await record("2.11.10")).toEqual({ changed: true, previous: null });
    expect(await record("2.11.10")).toEqual({ changed: false, previous: "2.11.10" });
    expect(await record("2.14.90")).toEqual({ changed: true, previous: "2.11.10" });
    expect(await storeLive(t)).toEqual([["ios", "2.14.90"]]);
  });
});

// What the top bar shows, from the server's answer through to the button, for
// a phone whose over-the-air check has answered. `fetchable` is whether an
// update for this build is on the server.
describe("the top bar's Update button, end to end", () => {
  const SEEN = 1_000;
  const answered = { checked: true, answeredAt: SEEN + 1, inFlight: null };

  const topBar = async ({
    installed,
    latestOta,
    recommended,
    storeLive,
    fetchable,
    otaVersion,
  }: {
    installed: string;
    latestOta?: string;
    recommended?: string;
    storeLive?: string;
    fetchable: boolean;
    otaVersion?: string;
  }) => {
    const t = await seeded();
    await t.mutation(internal.appInstalls.setUpdatePolicy, { platform: "ios", recommended, latestOta });
    if (storeLive) await t.mutation(internal.appInstalls.recordStoreVersion, { platform: "ios", version: storeLive });
    const check = await t.query(api.appInstalls.updateStatus, { platform: "ios", version: installed, ota: true });
    return updateButtonFor({
      dev: false,
      web: false,
      ota: { ...answered, available: fetchable, version: fetchable ? otaVersion : undefined },
      status: check.status,
      latest: check.latest,
      targetSeenAt: SEEN,
      storeNewer: storeHasNewer(installed, check.storeLive),
    });
  };

  test("this morning's production: build 64 (2.11.10), latest over the air 2.14.94 it can't fetch, store 2.11.10: nothing", async () => {
    expect(
      await topBar({ installed: "2.11.10", latestOta: "2.14.94", recommended: "2.11.10", storeLive: "2.11.10", fetchable: false })
    ).toBeNull();
  });

  test("even with the recommended version set ahead of the store by mistake: nothing", async () => {
    expect(
      await topBar({ installed: "2.11.10", latestOta: "2.14.94", recommended: "2.14.90", storeLive: "2.11.10", fetchable: false })
    ).toBeNull();
  });

  test("once the store's live version is newer: the store", async () => {
    expect(
      await topBar({ installed: "2.11.10", latestOta: "2.14.94", recommended: "2.11.10", storeLive: "2.14.90", fetchable: false })
    ).toBe("store");
  });

  test("the store has the same version: nothing", async () => {
    expect(await topBar({ installed: "2.14.90", storeLive: "2.14.90", fetchable: false })).toBeNull();
  });

  test("the new build, with the update fetchable: restart into it", async () => {
    expect(
      await topBar({ installed: "2.14.90", latestOta: "2.14.94", storeLive: "2.14.90", fetchable: true, otaVersion: "2.14.94" })
    ).toBe("restart");
  });

  test("a platform with no store lookup (Android): the hand-set recommended version decides", async () => {
    expect(await topBar({ installed: "2.11.10", recommended: "2.14.90", fetchable: false })).toBe("store");
    expect(await topBar({ installed: "2.11.10", recommended: "2.11.10", latestOta: "2.14.94", fetchable: false })).toBeNull();
  });
});

// The minimum store build (2 Dec 2026): build 65 (2.14.90) waits for the App
// Store while build 64 phones run today's update, so they report 2.14.10x and
// `minimum` can't hold them back.
describe("minimum store build", () => {
  const TODAY = "2.14.106";
  const setBuild = (t: Awaited<ReturnType<typeof seeded>>, args: Record<string, unknown>) =>
    t.mutation(internal.appInstalls.setUpdatePolicy, { platform: "ios", ...args });
  const status = (
    t: Awaited<ReturnType<typeof seeded>>,
    build: number | undefined,
    platform: "ios" | "android" = "ios",
    ota = true
  ) =>
    t.query(api.appInstalls.updateStatus, {
      platform,
      version: TODAY,
      ...(ota ? { ota: true as const } : {}),
      ...(build === undefined ? {} : { build }),
    });
  const liveIos = async () => {
    const t = await seeded();
    await t.mutation(internal.appInstalls.recordStoreVersion, { platform: "ios", version: "2.14.90" });
    await setBuild(t, { minimumBuild: 65 });
    return t;
  };

  test("an older build than the minimum is required to go to the store, whatever its over-the-air version", async () => {
    const t = await liveIos();
    expect(await status(t, 64)).toMatchObject({ status: "required", belowMinimumBuild: true });
    expect(await status(t, 64, "ios", false)).toEqual({
      status: "required",
      latest: "2.14.90",
      message: null,
      belowMinimumBuild: true,
    });
  });

  test("never blocks the minimum build or a newer one", async () => {
    const t = await liveIos();
    for (const build of [65, 66, 120]) {
      const answer = await status(t, build);
      expect(answer.status).toBe("ok");
      expect(answer).not.toHaveProperty("belowMinimumBuild");
    }
  });

  test("apps that send no build (released before it, web, dev, staging, unknown builds) are answered exactly as before", async () => {
    const t = await liveIos();
    expect(await status(t, undefined, "ios", false)).toEqual({ status: "ok", latest: "2.14.90", message: null });
    expect(await status(t, undefined)).toEqual({
      status: "ok",
      latest: "2.14.90",
      message: null,
      storeVersion: "2.14.90",
      storeLive: "2.14.90",
      latestOta: null,
    });
  });

  test("iOS: nothing changes until the App Store has that build's version live", async () => {
    const t = await seeded();
    await setBuild(t, { minimumBuild: 65 });
    expect((await status(t, 64)).status).toBe("ok");
    await t.mutation(internal.appInstalls.recordStoreVersion, { platform: "ios", version: "2.11.10" });
    expect((await status(t, 64)).status).toBe("ok");
    await t.mutation(internal.appInstalls.recordStoreVersion, { platform: "ios", version: "2.14.90" });
    expect((await status(t, 64)).status).toBe("required");
  });

  test("Android: in force as soon as it's set, as there's no store lookup", async () => {
    const t = await seeded();
    await t.mutation(internal.appInstalls.setUpdatePolicy, { platform: "android", minimumBuild: 59 });
    expect(await status(t, 55, "android")).toMatchObject({ status: "required", belowMinimumBuild: true });
    expect((await status(t, 59, "android")).status).toBe("ok");
    expect((await status(t, 55)).status).toBe("ok");
  });

  test("setting it to null lifts the blocker on the open query at once", async () => {
    const t = await liveIos();
    const watched = () => status(t, 64);
    expect((await watched()).status).toBe("required");
    expect(await setBuild(t, { minimumBuild: null })).toMatchObject({ minimumBuild: null, minimumBuildVersion: null });
    expect((await watched()).status).toBe("ok");
  });

  test("other settings leave it alone", async () => {
    const t = await liveIos();
    await setBuild(t, { recommended: "2.14.90", message: "Please update" });
    expect(await status(t, 64)).toMatchObject({ status: "required", message: "Please update" });
  });

  test("refuses a value that isn't a positive whole number", async () => {
    const t = await seeded();
    for (const minimumBuild of [0, -3, 64.5, Number.NaN]) {
      await expect(setBuild(t, { minimumBuild })).rejects.toThrow(/whole number above 0/);
    }
    await expect(
      t.mutation(api.appInstalls.report, { platform: "ios", version: TODAY, build: 0 })
    ).resolves.toBeNull();
    await expect(
      asUser(t, EVA).mutation(api.appInstalls.report, { platform: "ios", version: TODAY, build: 1.5 })
    ).rejects.toThrow(/isn't a store build/);
  });

  test("iOS needs the version the build shipped with, and it must agree with the known builds", async () => {
    const t = await seeded();
    expect(await setBuild(t, { minimumBuild: 65 })).toMatchObject({ minimumBuild: 65, minimumBuildVersion: "2.14.90" });
    await expect(setBuild(t, { minimumBuild: 66 })).rejects.toThrow(/pass minimumBuildVersion/);
    await expect(setBuild(t, { minimumBuild: 65, minimumBuildVersion: "2.14.91" })).rejects.toThrow(/shipped with 2.14.90/);
    await expect(setBuild(t, { minimumBuild: 66, minimumBuildVersion: "soon" })).rejects.toThrow(/isn't an app version/);
    expect(await setBuild(t, { minimumBuild: 66, minimumBuildVersion: "2.15.0" })).toMatchObject({
      minimumBuild: 66,
      minimumBuildVersion: "2.15.0",
    });
  });

  test("Android refuses a minimum newer than any build the app can recognise, and a version to wait for", async () => {
    const t = await seeded();
    const android = (args: Record<string, unknown>) =>
      t.mutation(internal.appInstalls.setUpdatePolicy, { platform: "android", ...args });
    await expect(android({ minimumBuild: 60 })).rejects.toThrow(/can't recognise Android builds after 59/);
    await expect(android({ minimumBuild: 59, minimumBuildVersion: "2.14.104" })).rejects.toThrow(/leave minimumBuildVersion out/);
    expect(await android({ minimumBuild: 59 })).toMatchObject({ minimumBuild: 59, minimumBuildVersion: null });
  });

  test("installs report their build, and installsByBuild counts the last 30 days per build", async () => {
    const t = await seeded();
    await asUser(t, EVA).mutation(api.appInstalls.report, { platform: "ios", version: TODAY, build: 64 });
    await asUser(t, ADMIN).mutation(api.appInstalls.report, { platform: "ios", version: TODAY, build: 65 });
    await asUser(t, ADMIN).mutation(api.appInstalls.report, { platform: "android", version: TODAY, build: 55 });
    await asUser(t, "old@sow.org.au").mutation(api.appInstalls.report, { platform: "ios", version: "2.11.10" });
    await asUser(t, "gone@sow.org.au").mutation(api.appInstalls.report, { platform: "ios", version: TODAY, build: 63 });
    await t.run(async (ctx) => {
      const gone = await ctx.db
        .query("appInstalls")
        .withIndex("by_email_and_platform", (q) => q.eq("email", "gone@sow.org.au").eq("platform", "ios"))
        .unique();
      await ctx.db.patch("appInstalls", gone!._id, { seenAt: Date.now() - 31 * 24 * 60 * 60 * 1000 });
    });
    expect(await t.query(internal.appInstalls.installsByBuild, {})).toEqual([
      { platform: "android", build: 55, installs: 1 },
      { platform: "ios", build: null, installs: 1 },
      { platform: "ios", build: 64, installs: 1 },
      { platform: "ios", build: 65, installs: 1 },
    ]);
    // An app reporting without a build (an older bundle on the same phone) clears the last one.
    await asUser(t, EVA).mutation(api.appInstalls.report, { platform: "ios", version: "2.11.10" });
    const rows = await t.run((ctx) => ctx.db.query("appInstalls").collect());
    expect(rows.find((r) => r.email === EVA)?.build).toBeUndefined();
  });
});
