import { describe, expect, test } from "vitest";
import { CHIRP_EVERY_MS, CHIRP_MS, chirpAge } from "./chirp";

const cricket = { id: 3, kind: "track-cricket" as const, moving: false, move: null, bornAt: 0 };
/** Every chirp a monster gives over `ms` from `from`, as the times (to the millisecond) it starts. */
const starts = (monster: Parameters<typeof chirpAge>[0], from: number, ms: number) => {
  const out: number[] = [];
  for (let now = from; now < from + ms; now++) if (chirpAge(monster, now) !== null && chirpAge(monster, now - 1) === null) out.push(now);
  return out;
};

describe("a track cricket chirps standing between leaps (docs/plains/plans/metro.md, \"Monsters\")", () => {
  test("standing, it chirps for CHIRP_MS once every CHIRP_EVERY_MS", () => {
    const at = starts(cricket, 10_000, 6000);
    expect(at.length).toBeGreaterThanOrEqual(3);
    for (let n = 1; n < at.length; n++) expect(at[n] - at[n - 1]).toBe(CHIRP_EVERY_MS);
    expect(chirpAge(cricket, at[0])).toBe(0);
    expect(chirpAge(cricket, at[0] + CHIRP_MS - 10)).toBe(CHIRP_MS - 10);
    expect(chirpAge(cricket, at[0] + CHIRP_MS)).toBeNull();
  });

  test("not walking, leaping, dazed or as it appears, and two don't chirp together", () => {
    const at = starts(cricket, 10_000, CHIRP_EVERY_MS)[0];
    expect(chirpAge({ ...cricket, moving: true }, at)).toBeNull();
    expect(chirpAge({ ...cricket, move: { kind: "leap", at, from: { x: 0, z: 0 }, to: { x: 1, z: 0 } } }, at)).toBeNull();
    expect(chirpAge({ ...cricket, dazedUntil: at + 1 }, at)).toBeNull();
    expect(chirpAge({ ...cricket, dazedUntil: at }, at)).toBe(0);
    expect(chirpAge({ ...cricket, bornAt: at - 100 }, at)).toBeNull();
    expect(starts({ ...cricket, id: 4 }, 10_000, CHIRP_EVERY_MS)[0]).not.toBe(at);
  });

  test("nothing else chirps", () => {
    expect(starts({ ...cricket, kind: "rust-centipede" }, 10_000, 6000)).toEqual([]);
    expect(starts({ ...cricket, kind: "lamp-moth" }, 10_000, 6000)).toEqual([]);
  });
});
