import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { FieldEvent, MonsterKind } from "../../../shared/plains";
import type { Job } from "../../../shared/plainsJobs";
import { admitEffect, openGate } from "../../lib/soundMix";
import { cuesOf, FIELD_EFFECTS, HEAR_X, hurtOf, loosedCuesOf, OTHERS_VOLUME, SKILL_SOUND, swingOf } from "./fieldSounds";

const EFFECTS_DIR = join(__dirname, "../../../assets/sounds/effects");

const where: Record<string, { x: number; z: number; job?: Job }> = {
  me: { x: 10, z: 10, job: "warrior" },
  near: { x: 14, z: 12, job: "archer" },
  far: { x: 10 + HEAR_X + 5, z: 10, job: "mage" },
};
const kinds: Record<number, MonsterKind> = { 1: "green-snail", 2: "pig", 3: "giant-snail" };
const seen = { at: (f: string) => where[f] ?? null, jobOf: (f: string) => where[f]?.job, kindOf: (m: number) => kinds[m], hitByMe: () => false, travels: () => true, swung: () => false };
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

  it("plays a monster beaten loud when your hit was in it, this batch or before", () => {
    const kill = (x: number): FieldEvent => ({ kind: "kill", monster: 1, monsterKind: "green-snail", x, z: 10, exp: { me: 5 } });
    expect(cues(hit("me", 1, 11), kill(11)).find((c) => c.sound === "defeated")).toEqual({ sound: "defeated", volume: 1 });
    expect(cuesOf([kill(11)], "me", { ...seen, hitByMe: (m) => m === 1 })).toEqual([{ sound: "defeated", volume: 1 }]);
  });

  it("plays a party mate's kill as theirs: quiet near you, and nothing across the map, though you share its EXP", () => {
    expect(cues({ kind: "kill", monster: 2, monsterKind: "pig", x: 13, z: 10, exp: { me: 5, near: 5 } })).toEqual([{ sound: "defeated", volume: OTHERS_VOLUME }]);
    expect(cues({ kind: "kill", monster: 2, monsterKind: "pig", x: 10 + HEAR_X + 5, z: 10, exp: { me: 5, far: 5 } })).toEqual([]);
  });

  it("plays your hit loud when a mate's hit comes first in the same batch", () => {
    expect(cues(hit("near", 2, 13, { skill: "tripleshot" }), hit("me", 1, 11))).toEqual([
      { sound: "hit", volume: 1 },
      { sound: "hurt-mid", volume: OTHERS_VOLUME },
      { sound: "hurt-small", volume: 1 },
    ]);
  });

  it("keeps your level up and the kill in a full batch: the limit leaves out the hits first", () => {
    // A Fireball you cast a moment ago kills a snail, a pig and a bull, and you level.
    const batch = cues(hit("me", 1, 11), hit("me", 2, 11), hit("me", 3, 11), { kind: "kill", monster: 1, monsterKind: "green-snail", x: 11, z: 10, exp: { me: 5 } }, { kind: "spoil", item: "green-snail-shell", to: "me", x: 11, z: 10 }, { kind: "level", fighter: "me", level: 7 });
    const moments = new Set(["level-up"]);
    let gate = openGate<string>();
    ({ gate } = admitEffect(gate, "skill-fire", 0, 900, true));
    const played = batch.filter((cue) => {
      const admitted = admitEffect(gate, cue.sound, 10, 500, moments.has(cue.sound));
      gate = admitted.gate;
      return admitted.play;
    });
    expect(played.map((c) => c.sound)).toEqual(["hit", "hurt-small", "hurt-mid", "hurt-big", "defeated", "level-up"]);
  });

  it("plays what happens to you only for you, and another player's level up as theirs", () => {
    const mine: FieldEvent[] = [
      { kind: "hurt", fighter: "me", damage: 5 },
      { kind: "died", fighter: "me", lost: 10 },
      { kind: "level", fighter: "me", level: 5 },
      { kind: "spoil", item: "green-snail-shell", to: "me", x: 0, z: 0 },
      { kind: "drink", fighter: "me", potion: "red-potion", healed: 50, left: 2 },
      { kind: "portal", fighter: "me", to: "plains2" },
    ];
    expect(cues(...mine).map((c) => c.sound)).toEqual(["you-hurt", "you-down", "level-up", "pickup", "potion", "arrive"]);
    expect(cuesOf(mine, "me", { ...seen, travels: () => false }).map((c) => c.sound)).not.toContain("arrive");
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

describe("The Sunken Temple", () => {
  it("roars as the idol stirs, wakes and turns angry, and plays the level-up for a win", () => {
    const heard = (event: FieldEvent) => cues(event).map((c) => c.sound);
    expect([heard({ kind: "temple", what: "boss" }), heard({ kind: "temple", what: "wakes" }), heard({ kind: "temple", what: "angry" }), heard({ kind: "temple", what: "won", rewards: { me: { exp: 1, gear: [], first: true } } }), heard({ kind: "temple", what: "cleared" })]).toEqual([["boss-roar"], ["boss-roar"], ["boss-roar"], ["level-up"], []]);
  });

  it("roars as the kettle shuts its lid, and says nothing as it opens", () => {
    expect([cues({ kind: "temple", what: "shuts", dungeon: "cellar" }), cues({ kind: "temple", what: "opens", dungeon: "cellar" })]).toEqual([[{ sound: "boss-roar", volume: 1 }], []]);
  });

  it("sounds a fall and a revival, a teammate's quieter than yours", () => {
    expect(cues({ kind: "down", fighter: "me" })).toEqual([{ sound: "you-down", volume: 1 }]);
    expect(cues({ kind: "down", fighter: "near" })).toEqual([{ sound: "you-down", volume: OTHERS_VOLUME }]);
    expect(cues({ kind: "revived", fighter: "me" })).toEqual([{ sound: "potion", volume: 1 }]);
  });
});

describe("another player's shots", () => {
  it("sound their bow or staff as the shot is loosed, not again when it lands", () => {
    const shot = hit("near", 2, 13);
    const { cues: loosed, swung } = loosedCuesOf([shot, hit("me", 1, 11)], "me", { ...seen, waitOf: () => 0 });
    expect(loosed).toEqual([{ sound: "swing-bow", volume: OTHERS_VOLUME, wait: 0 }]);
    expect(swung).toEqual([shot]);
    expect(cuesOf([shot], "me", { ...seen, swung: (e) => e === shot }).map((c) => c.sound)).toEqual(["hit", "hurt-mid"]);
  });

  it("leaves a sword's swing to its hit", () => {
    expect(loosedCuesOf([hit("near", 2, 13)], "me", { ...seen, jobOf: () => "warrior", waitOf: () => 0 }).swung).toEqual([]);
  });

  it("sound when the shot is loosed, after the room's playout wait", () => {
    expect(loosedCuesOf([hit("near", 2, 13)], "me", { ...seen, waitOf: () => 120 }).cues).toEqual([{ sound: "swing-bow", volume: OTHERS_VOLUME, wait: 120 }]);
  });
});

describe("the effects", () => {
  it("swings by class, with a sword for anyone yet to choose one", () => {
    expect([swingOf("warrior"), swingOf("mage"), swingOf("archer"), swingOf("rogue"), swingOf(undefined)]).toEqual(["swing-sword", "swing-staff", "swing-bow", "swing-dagger", "swing-sword"]);
  });

  it("sounds every boss big when it's hurt", () => {
    for (const kind of ["giant-snail", "giant-monkey", "giant-bull", "golem-king", "great-yeti", "sand-wyrm", "crystal-spider", "runaway-engine", "paper-dragon"] as const) expect(hurtOf(kind), kind).toBe("hurt-big");
  });

  it("has a rendered file and a length for every effect, and no file without one", () => {
    const lengths = JSON.parse(readFileSync(join(EFFECTS_DIR, "lengths.json"), "utf8")) as Record<string, number>;
    const files = readdirSync(EFFECTS_DIR).filter((f) => f.endsWith(".wav")).map((f) => f.replace(/\.wav$/, ""));
    expect(new Set(files)).toEqual(new Set(Object.keys(lengths)));
    for (const name of [...Object.values(SKILL_SOUND), ...FIELD_EFFECTS]) {
      expect(existsSync(join(EFFECTS_DIR, `${name}.wav`)), name).toBe(true);
      expect(lengths[name], name).toBeGreaterThan(0);
    }
  });
});
