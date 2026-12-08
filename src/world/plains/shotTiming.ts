import { hitAtMs, MAX_LEAD_MS, type FieldEvent } from "../../../shared/plains";
import { isJobSkillId, jobSkillRow, loosesOnce, type CastSkill } from "../../../shared/plainsJobs";
import type { SeenFighter } from "../../../shared/plainsRoom";
import { shotOf } from "./fieldEffects";

type Shot = Extract<FieldEvent, { kind: "hit" | "miss" | "shot" }>;
type Shooter = Pick<SeenFighter, "id" | "job" | "swingAt" | "cast">;
export type ShotTime = { wait: number; nth: number };
export type Volleys = Map<string, { castAt: number; n: number }>;

const shooterOf = (event: Shot) => (event.kind === "hit" ? event.by : event.fighter);
const skillOf = (event: Shot) => (event.kind === "miss" ? undefined : event.skill);

const flies = (event: Shot, shooter: Shooter | undefined) => {
  if (event.kind === "shot") return true;
  if (event.kind === "miss") return event.from !== undefined && event.to !== undefined;
  return event.from !== undefined && shotOf(event.skill, shooter?.job) !== null;
};

type ShotCast = Shooter["cast"];

const castLoose = (skill: CastSkill, cast: ShotCast, nth: number) => {
  if (!cast || cast.skill !== skill || !isJobSkillId(skill)) return null;
  const hits = jobSkillRow(skill).hitsAtMs ?? [];
  return nth < hits.length ? cast.at + hits[nth] : null;
};

export const plannedLoose = (skill: CastSkill | undefined, shooter: Shooter | undefined, nth: number) => {
  if (!shooter) return null;
  if (skill === undefined) return shooter.swingAt === null ? null : shooter.swingAt + hitAtMs(shooter.job);
  return castLoose(skill, shooter.cast, nth);
};

const ownWait = (skill: CastSkill | undefined, myCast: ShotCast, nth: number, arrived: number) => {
  const loose = skill === undefined ? null : castLoose(skill, myCast, nth);
  return loose === null ? 0 : Math.min(MAX_LEAD_MS, Math.max(0, Math.round(loose - arrived)));
};

export const looseAt = (planned: number | null, happened: number) => (planned === null ? happened : Math.min(happened + MAX_LEAD_MS, Math.max(happened, planned)));

export const timeShots = (events: readonly FieldEvent[], shooters: readonly Shooter[], me: string, stamp: number, arrived: number, behind: number, volleys: Volleys, myCast: ShotCast = null) => {
  const timed = new Map<FieldEvent, ShotTime>();
  for (const event of events) {
    if (event.kind !== "hit" && event.kind !== "miss" && event.kind !== "shot") continue;
    const by = shooterOf(event);
    const shooter = shooters.find((f) => f.id === by);
    if (!flies(event, shooter)) continue;
    const skill = skillOf(event);
    const castAt = skill !== undefined && shooter?.cast?.skill === skill ? shooter.cast.at : null;
    const was = volleys.get(by);
    // A Piercing Arrow's or a Scatter Shot's hits all left the bow at once: each is that cast's first loose.
    const nth = castAt === null || (skill !== undefined && loosesOnce(skill)) ? 0 : was && was.castAt === castAt ? was.n + 1 : 0;
    if (castAt !== null) volleys.set(by, { castAt, n: nth });
    // A shot that says when it was loosed (Piercing Arrow, Scatter Shot's spare arrows) is timed from then, as its hits are (CodeRabbit on #864).
    const happened = event.kind === "hit" ? event.at : event.kind === "shot" && event.at !== undefined ? event.at : stamp;
    const wait = by === me ? ownWait(skill, myCast, nth, arrived) : Math.max(0, Math.round(looseAt(plannedLoose(skill, shooter, nth), happened) + behind - arrived));
    timed.set(event, { wait, nth });
  }
  return timed;
};
