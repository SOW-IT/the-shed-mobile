import { afterEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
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
    expect(String((fetch.mock.calls[0] as unknown[])[0])).toMatch(/itunes\.apple\.com\/lookup\?id=6781592871&country=au/);
    expect(await storeLive(t)).toEqual([["ios", "2.11.10"]]);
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
