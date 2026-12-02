import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import { asUser, newConvex, PINNED_NOW, type T } from "../test/convexFixture";
import { isNapping, NAP_AFTER_MS, napsAt } from "../shared/nap";

const ANNA = "anna@sow.org.au";
const BEN = "ben@sow.org.au";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(PINNED_NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

const later = (ms: number) => vi.setSystemTime(Date.now() + ms);
// convex-test keeps its clock moving forward by a millisecond or so.
const near = (ms: number) => expect.closeTo(ms, -2);

const writes = (t: T) => t.run(async (ctx) => (await ctx.db.query("worldState").collect()).map((row) => row._creationTime + JSON.stringify(row)));

describe("napping", () => {
  test("Ben sees Anna nap after 20 seconds still, and a stamp keeps her awake", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    const ben = asUser(t, BEN);
    const a = await anna.mutation(api.world.join, {});
    await ben.mutation(api.world.join, {});
    // What Ben's phone has of her: the row, which is also her walk.
    const seen = async () => {
      const row = (await ben.query(api.world.state, { memberId: a.memberId }))!;
      return { ...row, walk: row };
    };

    // Joining walks her in; 20 seconds after she gets there, she naps.
    const naps = napsAt(await seen())!;
    expect(naps).toBeGreaterThanOrEqual(PINNED_NOW + NAP_AFTER_MS);
    vi.setSystemTime(naps - 1000);
    expect(isNapping(await seen(), Date.now())).toBe(false);
    later(2000);
    expect(isNapping(await seen(), Date.now())).toBe(true);

    // Busy in a menu: her phone stamps when she did it, and she's awake again.
    const at = Date.now() - 500;
    expect(await anna.mutation(api.world.active, { at })).toMatchObject({ ok: true });
    expect((await seen()).activeAt).toEqual(near(at));
    expect(isNapping(await seen(), Date.now())).toBe(false);
  });

  test("a stamp is clamped to the last 20 seconds, and one close to the last writes nothing", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    const ben = asUser(t, BEN);
    const a = await anna.mutation(api.world.join, {});
    await ben.mutation(api.world.join, {});
    const seen = async () => (await ben.query(api.world.state, { memberId: a.memberId }))!;

    await anna.mutation(api.world.active, { at: Date.now() + 60_000 });
    expect((await seen()).activeAt).toEqual(near(Date.now()));
    later(30_000);
    await anna.mutation(api.world.active, { at: 0 });
    expect((await seen()).activeAt).toEqual(near(Date.now() - NAP_AFTER_MS));

    const before = await writes(t);
    await anna.mutation(api.world.active, { at: Date.now() - NAP_AFTER_MS + 1000 });
    expect(await writes(t)).toEqual(before);
  });

  test("standing still writes nothing", async () => {
    const t = newConvex();
    const anna = asUser(t, ANNA);
    await anna.mutation(api.world.join, {});
    const before = await writes(t);
    later(NAP_AFTER_MS * 3);
    expect(await writes(t)).toEqual(before);
  });

  test("someone not in the World can't stamp", async () => {
    const t = newConvex();
    await expect(asUser(t, ANNA).mutation(api.world.active, { at: Date.now() })).rejects.toThrow();
  });
});
