import { galeLength, skillAim, type PlainsMap } from "../../../shared/plains";
import { isOrbSkill, orbOf, type CastSkill } from "../../../shared/plainsJobs";

type Spot = { x: number; z: number };

/**
 * A held Arcane Orb (or Orb Explosion, or Chain Reaction): the lane its orb will roll along if you let go now, drawn
 * from you as Gale Arrow's held aim is (Daniel, 20 Dec 2026: "show a direction of where it would go when holding onto
 * it ... but there is no charge up"). It is a single press, so the room is told nothing until you let go, and then
 * only the usual cast with its aim: holding longer changes nothing, and nothing here depends on how long it was held.
 */
export type LineAim = { skill: CastSkill; heading: number; length: number; width: number };

/** The skills whose hold draws a lane: the orbs that roll out ahead. Meteor Orb's family is held and aimed at a spot. */
export const aimsLine = (skill: CastSkill | null | undefined): boolean => skill !== null && skill !== undefined && isOrbSkill(skill);

/**
 * The lane a skill ring or key draws as its finger goes down, moves or lifts: an orb's, and only while letting go would
 * cast it. A finger slid off its button casts nothing on lifting (`touchAsk`), so it draws nothing (Fable on #1033).
 */
export const lineHeld = (skill: CastSkill | null | undefined, finger: "down" | "move" | "up", off: boolean): CastSkill | null => (skill && aimsLine(skill) && finger !== "up" && !off ? skill : null);

/** Each input's held orb (a key, a ring) is its own: one let go leaves the others, and the newest still held is drawn. */
export const holdLines = (holds: ReadonlyMap<string, CastSkill>, owner: string, skill: CastSkill | null): Map<string, CastSkill> => {
  const next = new Map(holds);
  next.delete(owner);
  if (skill) next.set(owner, skill);
  return next;
};
export const newestLine = (holds: ReadonlyMap<string, CastSkill>): CastSkill | null => [...holds.values()].at(-1) ?? null;

/**
 * Whether the held lane is drawn this frame: only while letting go would cast the orb, so never at rank 0, when you're
 * down, mid-charge, while it cools down, or while the room is quiet and every press is dropped (Fable on #1033).
 */
export const lineShown = (held: CastSkill | null, level: number, now: { dead: boolean; charging: boolean; stalled: boolean; readyAt: number | undefined; at: number }): CastSkill | null =>
  held !== null && level >= 1 && !now.dead && !now.charging && !now.stalled && now.at >= (now.readyAt ?? 0) ? held : null;

/**
 * Where the orb would roll if it were cast now: the same aim the cast sends (`skillAim`: the stick if pushed, else your
 * lock, else straight ahead), as long as the room rolls it (its length, cut short where the map ends) and as wide.
 */
export const lineAim = (skill: CastSkill, level: number, stick: Spot | null, me: Spot & { heading: number }, locked: Spot | undefined, map: PlainsMap): LineAim | null => {
  if (!isOrbSkill(skill)) return null;
  const aim = skillAim(skill, stick, me, locked);
  const heading = Math.atan2(aim.x, aim.z);
  const orb = orbOf(Math.max(1, level), skill);
  return { skill, heading, length: Math.min(orb.length, galeLength(me, heading, map)), width: orb.radius * 2 };
};

/** What the last drawn frame aimed from: you (your spot and heading) and your lock, as the lane was drawn. */
export type AimSeen = { me: Spot & { heading: number }; locked: Spot | undefined };

/**
 * The aim an orb keeps as it is let go: the lane last drawn, stick, lock or facing alike, so neither a steering key let
 * go nor a turn before the next frame moves it (CodeRabbit on #1033). Other skills, or before any frame, keep none.
 */
export const releaseAim = (skill: CastSkill, stick: Spot | null, seen: AimSeen | null): Spot | undefined => (aimsLine(skill) && seen ? skillAim(skill, stick, seen.me, seen.locked) : undefined);
