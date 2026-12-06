import { describe, expect, test } from "vitest";
import { castKnockback, HIT_KNOCKBACK, hitAtMs, KNOCK_MS, swingMs } from "../../../shared/plains";
import { basicKnockbackOf, cleaveArea, healCircle, JOB_IDS, jobSkillRow, rainVolley, skillsOfJob, type Job } from "../../../shared/plainsJobs";
import { ARROW_FLIGHT_MS } from "./fieldEffects";
import {
  LEAD_MS,
  movesOf,
  nextPlaying,
  PREVIEW_FOCUS,
  PREVIEW_HEIGHT,
  PREVIEW_K,
  PREVIEW_REST_MS,
  PREVIEW_WIDTH,
  previewFrame,
  previewLoopMs,
  RAIN_HOLD_MS,
  stillAt,
  type MoveId,
} from "./moveTimeline";
import { fixedCamera } from "./plainsCamera";

const everyMove = JOB_IDS.flatMap((job) => movesOf(job).map((move) => [job, move] as [Job, MoveId]));

const hitTimes = (job: Job, move: MoveId) => {
  const times: number[] = [];
  let last = previewFrame(job, move, 0).snail.hitAt;
  for (let t = 0; t <= previewLoopMs(job, move); t += 1) {
    const hitAt = previewFrame(job, move, t).snail.hitAt;
    if (hitAt !== last) times.push(hitAt);
    last = hitAt;
  }
  return times;
};

const effectTimes = (job: Job, move: MoveId, kind: string) => previewFrame(job, move, previewLoopMs(job, move)).effects.filter((e) => e.kind === kind).map((e) => e.at);

describe("the Moves card's rows", () => {
  test("each class shows its basic attack and then its three skills in the Skills card's order", () => {
    for (const job of JOB_IDS) expect(movesOf(job)).toEqual(["basic", ...skillsOfJob(job)]);
    expect(everyMove).toHaveLength(16);
  });
});

describe("the preview's timeline follows the room's tables", () => {
  test("basic attacks hit when the class's swing lands", () => {
    expect(hitTimes("mage", "basic")).toEqual([LEAD_MS + hitAtMs("mage")]);
    expect(effectTimes("mage", "basic", "shot")).toEqual([LEAD_MS + hitAtMs("mage")]);
    expect(hitTimes("archer", "basic")).toEqual([LEAD_MS + hitAtMs("archer") + ARROW_FLIGHT_MS]);
    expect(hitTimes("rogue", "basic")).toEqual([LEAD_MS + hitAtMs("rogue"), LEAD_MS + swingMs("rogue") + hitAtMs("rogue")]);
    expect(hitTimes("warrior", "basic")).toEqual([LEAD_MS + hitAtMs("warrior")]);
  });

  test("the Rogue's second stab is a critical hit", () => {
    const crits = previewFrame("rogue", "basic", previewLoopMs("rogue", "basic")).crits;
    expect(crits.map((c) => c.at)).toEqual([LEAD_MS + swingMs("rogue") + hitAtMs("rogue")]);
  });

  test("Twin Claw and Double Shot land at their table's hit times", () => {
    expect(effectTimes("mage", "twinclaw", "shot")).toEqual([LEAD_MS + 200, LEAD_MS + 420]);
    expect(hitTimes("mage", "twinclaw")).toEqual([LEAD_MS + 200, LEAD_MS + 420]);
    expect(effectTimes("archer", "doubleshot", "shot")).toEqual([LEAD_MS + 250, LEAD_MS + 450]);
    expect(hitTimes("archer", "doubleshot")).toEqual([LEAD_MS + 250 + ARROW_FLIGHT_MS, LEAD_MS + 450 + ARROW_FLIGHT_MS]);
  });

  test("charged skills hold for as long as the table says", () => {
    const charged = (job: Job, move: MoveId) => {
      let from: number | null = null;
      let until: number | null = null;
      for (let t = 0; t <= previewLoopMs(job, move); t += 1) {
        const charging = previewFrame(job, move, t).fighter.charging;
        if (charging !== null && charging !== undefined && from === null) from = t;
        if ((charging === null || charging === undefined) && from !== null && until === null) until = t;
      }
      return until !== null && from !== null ? until - from : null;
    };
    expect(charged("rogue", "twinstab")).toBe(jobSkillRow("twinstab").minHoldMs);
    expect(charged("warrior", "cleave")).toBe(jobSkillRow("cleave").fullMs);
    expect(charged("mage", "groupheal")).toBe(jobSkillRow("groupheal").fullMs);
    expect(charged("archer", "arrowrain")).toBe(RAIN_HOLD_MS);
  });

  test("Arrow Rain rains four volleys, as long as a half hold lasts", () => {
    const zone = previewFrame("archer", "arrowrain", previewLoopMs("archer", "arrowrain")).effects.find((e) => e.kind === "zone");
    expect(zone?.kind === "zone" ? zone.lasts : null).toBe(rainVolley(1, RAIN_HOLD_MS).lastsMs);
    expect(rainVolley(1, RAIN_HOLD_MS).ticks).toBe(4);
    expect(hitTimes("archer", "arrowrain")).toHaveLength(4);
  });

  test("zones are the size the room makes them at rank 1", () => {
    const size = (job: Job, move: MoveId) => {
      const zone = previewFrame(job, move, previewLoopMs(job, move)).effects.find((e) => e.kind === "zone");
      return zone?.kind === "zone" ? zone.size : null;
    };
    expect(size("mage", "groupheal")).toBe(healCircle(1, jobSkillRow("groupheal").fullMs ?? 0).radius);
    expect(size("warrior", "cleave")).toBe(cleaveArea(1, jobSkillRow("cleave").fullMs ?? 0).reach);
  });

  test("a Mage's or an Archer's basic pushes the snail back less than a Warrior's, by the class's knockback", () => {
    const pushed = (job: Job, move: MoveId) => {
      const settled = hitTimes(job, move).reduce((most, at) => Math.max(most, at), 0) + KNOCK_MS;
      return previewFrame(job, move, settled).snail.x - previewFrame(job, move, 0).snail.x;
    };
    const sword = pushed("warrior", "basic");
    expect(sword).toBeGreaterThan(0);
    for (const job of ["mage", "archer"] as const) {
      expect(basicKnockbackOf(job)).toBeLessThan(HIT_KNOCKBACK);
      expect(pushed(job, "basic") / sword).toBeCloseTo((basicKnockbackOf(job) ?? HIT_KNOCKBACK) / HIT_KNOCKBACK, 5);
    }
    expect(pushed("rogue", "basic") / sword).toBeCloseTo(2, 5);
    expect(pushed("mage", "twinclaw") / sword).toBeCloseTo((2 * castKnockback("twinclaw")) / HIT_KNOCKBACK, 5);
    expect(pushed("archer", "doubleshot") / sword).toBeCloseTo((2 * castKnockback("doubleshot")) / HIT_KNOCKBACK, 5);
  });

  test("Iron Wall glows and Charge rushes with its aura", () => {
    expect(previewFrame("warrior", "ironwall", stillAt("warrior", "ironwall")).fighter.wallUntil).toBeGreaterThan(stillAt("warrior", "ironwall"));
    expect(previewFrame("warrior", "rush", stillAt("warrior", "rush")).fighter.cast?.skill).toBe("rush");
  });
});

describe("every loop joins up", () => {
  test.each(everyMove)("%s %s starts and ends with the fighter and the snail at home", (job, move) => {
    const first = previewFrame(job, move, 0);
    const last = previewFrame(job, move, previewLoopMs(job, move));
    expect(last.fighter.x).toBeCloseTo(first.fighter.x, 2);
    expect(last.fighter.z).toBeCloseTo(first.fighter.z, 2);
    expect(last.fighter.heading).toBeCloseTo(first.fighter.heading, 5);
    expect(last.fighter.walking).toBe(false);
    expect(last.snail.x).toBeCloseTo(first.snail.x, 2);
    expect(last.snail.z).toBeCloseTo(first.snail.z, 2);
  });

  test.each(everyMove)("%s %s keeps the fighter and the snail inside the box", (job, move) => {
    const cam = fixedCamera(PREVIEW_WIDTH, PREVIEW_HEIGHT, PREVIEW_K, PREVIEW_FOCUS);
    for (let t = 0; t <= previewLoopMs(job, move); t += 25) {
      const frame = previewFrame(job, move, t);
      for (const at of [frame.fighter, frame.snail]) {
        const foot = cam.project([at.x, 0, at.z]);
        expect(foot.x).toBeGreaterThan(4);
        expect(foot.x).toBeLessThan(PREVIEW_WIDTH - 4);
        expect(foot.y).toBeGreaterThan(30);
        expect(foot.y).toBeLessThan(PREVIEW_HEIGHT - 4);
      }
    }
  });

  test.each(everyMove)("%s %s shows the move in its still frame", (job, move) => {
    const still = stillAt(job, move);
    expect(still).toBeGreaterThan(0);
    expect(still).toBeLessThan(previewLoopMs(job, move));
    const frame = previewFrame(job, move, still);
    const posed = frame.fighter.swingAt !== null || (frame.fighter.cast ?? null) !== null || (frame.fighter.charging ?? null) !== null;
    expect(posed || frame.effects.some((e) => still - e.at < 400)).toBe(true);
  });
});

describe("one row plays at a time", () => {
  const spans = movesOf("mage").map((move) => previewLoopMs("mage", move) + PREVIEW_REST_MS);

  test("a row keeps playing until its loop and the rest are over", () => {
    expect(nextPlaying("mage", { playing: 0, startedAt: 1000 }, 1000 + spans[0] - 1)).toEqual({ playing: 0, startedAt: 1000 });
  });

  test("the rows cycle down the list and back to the top", () => {
    let shown = { playing: 0, startedAt: 0 };
    const seen = [shown.playing];
    for (let n = 0; n < 4; n++) {
      shown = nextPlaying("mage", shown, shown.startedAt + spans[shown.playing]);
      seen.push(shown.playing);
    }
    expect(seen).toEqual([0, 1, 2, 3, 0]);
    expect(shown.startedAt).toBe(spans.reduce((sum, span) => sum + span, 0));
  });

  test("a tapped row starts again from the top of its loop and the cycle carries on from it", () => {
    const tapped = { playing: 2, startedAt: 5000 };
    expect(nextPlaying("mage", tapped, 5000)).toEqual(tapped);
    expect(nextPlaying("mage", tapped, 5000 + spans[2])).toEqual({ playing: 3, startedAt: 5000 + spans[2] });
  });

  test("a long time away lands on the right row without stepping through every loop", () => {
    const cycle = spans.reduce((sum, span) => sum + span, 0);
    expect(nextPlaying("mage", { playing: 1, startedAt: 0 }, 1000 * cycle + 10)).toEqual({ playing: 1, startedAt: 1000 * cycle });
  });
});
