import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { FieldEvent, MonsterKind } from "../../../shared/plains";
import type { Job } from "../../../shared/plainsJobs";
import { cuesOf, HEAR_X, hurtOf, OTHERS_VOLUME, SKILL_SOUND, swingOf } from "./fieldSounds";

const EFFECTS_DIR = join(__dirname, "../../../assets/sounds/effects");

const where: Record<string, { x: number; z: number; job?: Job }> = {
  me: { x: 10, z: 10, job: "warrior" },
  near: { x: 14, z: 12, job: "archer" },
  far: { x: 10 + HEAR_X + 5, z: 10, job: "mage" },
};
const kinds: Record<number, MonsterKind> = { 1: "green-snail", 2: "pig", 3: "giant-snail" };
const seen = { at: (f: string) => where[f] ?? null, jobOf: (f: string) => where[f]?.job, kindOf: (m: number) => kinds[m] };
const cues = (...events: FieldEvent[]) => cuesOf(events, "me", seen);
const hit = (by: string, monster: number, x: number, extra: Partial<Extract<FieldEvent, { kind: "hit" }>> = {}): FieldEvent => ({ kind: "hit", monster, by, damage: 10, x, z: 10, at: 0, ...extra });

describe("what the field plays", () => {
  it("plays your hit and the monster's hurt, by its size, at full volume", () => {
    expect(cues(hit("me", 1, 11))).toEqual([{ sound: "hit", volume: 1 }, { sound: "hurt-small", volume: 1 }]);
    expect(cues(hit("me", 3, 11, { crit: true }))).toEqual([{ sound: "crit", volume: 1 }, { sound: "hurt-big", volume: 1 }]);
  });

  it("plays another player's swing, hit and the hurt quieter, with their class's swing", () => {
    expect(cues(hit("near", 2, 13))).toEqual([
      { sound: "swing-bow", volume: OTHERS_VOLUME },
      { sound: "hit", volume: OTHERS_VOLUME },
      { sound: "hurt-mid", volume: OTHERS_VOLUME },
    ]);
  });

  it("leaves out another player's swing on a skill's hit: their cast played it", () => {
    expect(cues(hit("near", 2, 13, { skill: "tripleshot" })).map((c) => c.sound)).toEqual(["hit", "hurt-mid"]);
  });

  it("plays nothing of another player's off screen", () => {
    expect(cues(hit("far", 1, 10 + HEAR_X + 5), { kind: "cast", fighter: "far", skill: "fireball", at: 0, x: 10 + HEAR_X + 5, z: 10, heading: 0 }, { kind: "miss", fighter: "far" }, { kind: "level", fighter: "far", level: 9 })).toEqual([]);
  });

  it("plays another player's cast and miss, but not yours: yours played as you made them", () => {
    const cast = (fighter: string): FieldEvent => ({ kind: "cast", fighter, skill: "fireball", at: 0, x: where[fighter].x, z: where[fighter].z, heading: 0 });
    expect(cues(cast("near"), { kind: "miss", fighter: "near" })).toEqual([
      { sound: "skill-fire", volume: OTHERS_VOLUME },
      { sound: "swing-bow", volume: OTHERS_VOLUME },
    ]);
    expect(cues(cast("me"), { kind: "miss", fighter: "me" })).toEqual([]);
  });

  it("plays a monster beaten loud when you shared in it, quiet when someone near beat it", () => {
    expect(cues({ kind: "kill", monster: 1, monsterKind: "green-snail", x: 11, z: 10, exp: { me: 5 } })).toEqual([{ sound: "defeated", volume: 1 }]);
    expect(cues({ kind: "kill", monster: 1, monsterKind: "green-snail", x: 13, z: 10, exp: { near: 5 } })).toEqual([{ sound: "defeated", volume: OTHERS_VOLUME }]);
  });

  it("plays what happens to you only for you", () => {
    const mine: FieldEvent[] = [
      { kind: "hurt", fighter: "me", damage: 5 },
      { kind: "died", fighter: "me", lost: 10 },
      { kind: "level", fighter: "me", level: 5 },
      { kind: "spoil", item: "green-snail-shell", to: "me", x: 0, z: 0 },
      { kind: "drink", fighter: "me", potion: "red-potion", healed: 50, left: 2 },
      { kind: "portal", fighter: "me", to: "plains2" },
    ];
    expect(cues(...mine).map((c) => c.sound)).toEqual(["you-hurt", "you-down", "level-up", "pickup", "potion", "arrive"]);
    const theirs = mine.map((e) => ({ ...e, ...("fighter" in e ? { fighter: "near" } : { to: "near" }) }) as FieldEvent);
    expect(cues(...theirs)).toEqual([{ sound: "level-up", volume: OTHERS_VOLUME }]);
  });

  it("plays a hit a shield took all of in silence, and poison softer", () => {
    expect(cues({ kind: "hurt", fighter: "me", damage: 0, blocked: 12 })).toEqual([]);
    expect(cues({ kind: "hurt", fighter: "me", damage: 2, poison: true })).toEqual([{ sound: "you-hurt", volume: 0.6 }]);
  });

  it("roars when a boss wakes, wherever it is", () => {
    expect(cues({ kind: "boss", monsterKind: "giant-snail", message: "The Giant Snail is here" })).toEqual([{ sound: "boss-roar", volume: 1 }]);
  });
});

describe("the effects", () => {
  it("swings by class, with a sword for anyone yet to choose one", () => {
    expect([swingOf("warrior"), swingOf("mage"), swingOf("archer"), swingOf("rogue"), swingOf(undefined)]).toEqual(["swing-sword", "swing-staff", "swing-bow", "swing-dagger", "swing-sword"]);
  });

  it("sounds every boss big when it's hurt", () => {
    for (const kind of ["giant-snail", "giant-monkey", "giant-bull", "golem-king", "great-yeti", "sand-wyrm", "crystal-spider", "runaway-engine"] as const) expect(hurtOf(kind), kind).toBe("hurt-big");
  });

  it("has a rendered file and a length for every effect a skill or event can play, and no file without one", () => {
    const lengths = JSON.parse(readFileSync(join(EFFECTS_DIR, "lengths.json"), "utf8")) as Record<string, number>;
    const named = new Set([...Object.values(SKILL_SOUND), "hit", "crit", "hurt-small", "hurt-mid", "hurt-big", "defeated", "boss-roar", "you-hurt", "you-down", "level-up", "pickup", "potion", "arrive", "swing-sword", "swing-staff", "swing-bow", "swing-dagger"]);
    for (const name of named) {
      expect(existsSync(join(EFFECTS_DIR, `${name}.wav`)), name).toBe(true);
      expect(lengths[name], name).toBeGreaterThan(0);
    }
    const files = readdirSync(EFFECTS_DIR).filter((f) => f.endsWith(".wav")).map((f) => f.replace(/\.wav$/, ""));
    expect(new Set(files)).toEqual(new Set(Object.keys(lengths)));
  });
});
