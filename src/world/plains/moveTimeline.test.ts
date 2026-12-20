import { describe, expect, test } from "vitest";
import { BALLISTA_RING, castKnockback, HIT_KNOCKBACK, hitAtMs, KNOCK_MS, SMOKE_RADIUS, swingMs } from "../../../shared/plains";
import {
  basicKnockbackOf,
  cleaveArea,
  dazeMsOf,
  fallingStar,
  guardianLight,
  guardOf,
  healCircle,
  heldSwing,
  JOB_IDS,
  JOB_SKILL_IDS,
  JOB_SKILL_TABLE,
  jobRadius,
  jobReach,
  jobSkillRow,
  pinMsOf,
  rainVolley,
  sanctuaryCircle,
  shadowStepOf,
  skillsOfJob,
  smokeMsOf,
  upgradesOf,
  wormhole,
  type Job,
  type JobSkillId,
  stormWall,
  leapOf,
} from "../../../shared/plainsJobs";
import { ARROW_FLIGHT_MS, FIREBALL_FLIGHT_MS, NOVA_MS, WAR_CRY_MS } from "./fieldEffects";
import {
  LEAD_MS,
  movesOf,
  nextPlaying,
  PREVIEW_FOCUS,
  PREVIEW_HEIGHT,
  PREVIEW_K,
  PREVIEW_REST_MS,
  PREVIEW_WALL_LENGTH,
  PREVIEW_WIDTH,
  previewFrame,
  previewLoopMs,
  RAIN_HOLD_MS,
  SHOWN_MS,
  stillAt,
  type MoveId,
} from "./moveTimeline";
import { fixedCamera } from "./plainsCamera";

const hitsOf = (id: JobSkillId) => jobSkillRow(id).hitsAtMs ?? [];

const everyMove = JOB_IDS.flatMap((job) => movesOf(job).map((move) => [job, move] as [Job, MoveId]));

const hitTimes = (job: Job, move: MoveId, on = 0) => {
  const times: number[] = [];
  let last = previewFrame(job, move, 0).snails[on].hitAt;
  for (let t = 0; t <= previewLoopMs(job, move); t += 1) {
    const hitAt = previewFrame(job, move, t).snails[on].hitAt;
    if (hitAt !== last) times.push(hitAt);
    last = hitAt;
  }
  return times;
};

const effectTimes = (job: Job, move: MoveId, kind: string) => previewFrame(job, move, previewLoopMs(job, move)).effects.filter((e) => e.kind === kind).map((e) => e.at);

describe("the Moves card's rows", () => {
  test("each class shows its basic attack, its four skills, each skill's two upgrades, then each upgrade's layer 3, in the Skills card's order", () => {
    for (const job of JOB_IDS) {
      const upgrades = skillsOfJob(job).flatMap((id) => upgradesOf(id));
      expect(movesOf(job)).toEqual(["basic", ...skillsOfJob(job), ...upgrades, ...upgrades.flatMap((id) => upgradesOf(id))]);
    }
    expect(movesOf("mage").slice(-8)).toEqual(["clawbarrage", "pyroblast", "singularity", "shockstep", "hallowedground", "lifeward", "meteorshower", "chainreaction"]);
    expect(movesOf("archer").slice(-8)).toEqual(["deadeye", "ballistabolt", "nailingshot", "suppressingfire", "stormwall", "starfall", "skyhunter", "eagleeye"]);
    expect(movesOf("rogue").slice(-8)).toEqual(["flurry", "assassinate", "twinshadows", "smokescreen", "cyclone", "barbedvolley", "shadowdance", "shadowarmy"]);
    expect(movesOf("warrior").slice(-8)).toEqual(["staggerblow", "tempest", "juggernaut", "batteringram", "thornwall", "rallyingcry", "aftershock", "laststand"]);
    expect(everyMove).toHaveLength(84);
  });

  test("the shadows stand by the Rogue while they stab, and copy each stab a moment after it, pushing nothing", () => {
    for (const move of ["shadowclone", "splitshade", "shadowarmy"] as const) {
      const shown = previewFrame("rogue", move, stillAt("rogue", move)).fighter.shadows;
      expect(shown?.skill, move).toBe(move);
      expect(previewFrame("rogue", move, previewLoopMs("rogue", move) - 1).fighter.shadows, move).toBeUndefined();
    }
  });

  test("the Warrior leaps onto the snail as the room would, landing on it, and Aftershock's landing holds it for its second ring", () => {
    for (const move of ["leap", "earthquake", "aftershock", "guardianleap", "laststand"] as const) {
      const still = previewFrame("warrior", move, stillAt("warrior", move));
      expect(still.snails[0].hitAt, move).toBeGreaterThan(0);
      // Landed within the ring the room measures from: the snail is inside it.
      expect(Math.hypot(still.snails[0].x - still.fighter.x, still.snails[0].z - still.fighter.z), move).toBeLessThan(leapOf(1, move).radius);
    }
    const quake = previewFrame("warrior", "aftershock", stillAt("warrior", "aftershock"));
    expect(quake.snails[0].daze).not.toBeNull();
    expect(previewFrame("warrior", "laststand", stillAt("warrior", "laststand")).fighter.steady).toBe(true);
  });

  test("every skill and upgrade in the table has a preview, so a new row can't be added without one", () => {
    const shown = new Set(everyMove.map(([, move]) => move));
    for (const id of JOB_SKILL_IDS) {
      expect(shown.has(id), `${id} is on no class's Moves card`).toBe(true);
      const job = jobSkillRow(id).job;
      expect(() => previewLoopMs(job, id), `${id} has no preview timeline`).not.toThrow();
    }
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

  test("Ballista Bolt's preview leaves the room's shock ring where it hits the first snail, as it hits (CodeRabbit on #1017)", () => {
    const end = previewFrame("archer", "ballistabolt", previewLoopMs("archer", "ballistabolt"));
    const rings = end.effects.filter((e) => e.kind === "stomp");
    expect(rings).toHaveLength(1);
    const [ring] = rings;
    if (ring.kind !== "stomp") throw new Error("not a ring");
    expect(ring.radius).toBe(BALLISTA_RING);
    expect(ring.at).toBe(hitTimes("archer", "ballistabolt")[0]);
    expect(previewFrame("archer", "piercingarrow", previewLoopMs("archer", "piercingarrow")).effects.some((e) => e.kind === "stomp")).toBe(false);
  });

  test("zones are the size the room makes them at rank 1", () => {
    const size = (job: Job, move: MoveId) => {
      const zone = previewFrame(job, move, previewLoopMs(job, move)).effects.find((e) => e.kind === "zone");
      return zone?.kind === "zone" ? zone.size : null;
    };
    expect(size("mage", "groupheal")).toBe(healCircle(1, jobSkillRow("groupheal").fullMs ?? 0).radius);
    expect(size("warrior", "cleave")).toBe(cleaveArea(1, jobSkillRow("cleave").fullMs ?? 0).reach);
    // Storm Wall's wall is too long for the card, so it is scaled with the card's distances; its held aim draws the
    // same length (MovePreview), so the lane doesn't shrink on release (CodeRabbit on #1017).
    expect(size("archer", "stormwall")).toBe(PREVIEW_WALL_LENGTH);
    expect(PREVIEW_WALL_LENGTH).toBeCloseTo(stormWall(1).length * 0.7, 6);
  });

  test("a Mage's or an Archer's basic pushes the snail back less than a Warrior's, by the class's knockback", () => {
    const pushed = (job: Job, move: MoveId) => {
      const settled = hitTimes(job, move).reduce((most, at) => Math.max(most, at), 0) + KNOCK_MS;
      return previewFrame(job, move, settled).snails[0].x - previewFrame(job, move, 0).snails[0].x;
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

describe("each upgrade's preview does what the room does at rank 1", () => {
  const ended = (job: Job, move: MoveId) => previewFrame(job, move, previewLoopMs(job, move));
  const zoneOf = (job: Job, move: MoveId) => {
    const found = ended(job, move).effects.find((e) => e.kind === "zone");
    return found?.kind === "zone" ? found : null;
  };
  const shots = (job: Job, move: MoveId) => ended(job, move).effects.flatMap((e) => (e.kind === "shot" ? [e] : []));
  const lastHit = (job: Job, move: MoveId, on = 0) => hitTimes(job, move, on).reduce((most, at) => Math.max(most, at), 0);
  const settled = (job: Job, move: MoveId) => previewFrame(job, move, Math.max(...ended(job, move).snails.map((_, on) => lastHit(job, move, on))) + KNOCK_MS);
  const during = (job: Job, move: MoveId, test: (frame: ReturnType<typeof previewFrame>, t: number) => boolean) => {
    for (let t = 0; t <= previewLoopMs(job, move); t += 5) if (test(previewFrame(job, move, t), t)) return t;
    return null;
  };

  test("Triple Claw and Triple Shot strike three times at the table's hit times, the third claw drawn as the finisher", () => {
    const claws = hitsOf("tripleclaw").map((ms) => LEAD_MS + ms);
    expect(shots("mage", "tripleclaw").map((e) => [e.at, e.nth ?? 0])).toEqual(claws.map((at, n) => [at, n]));
    expect(hitTimes("mage", "tripleclaw")).toEqual(claws);
    const looses = hitsOf("tripleshot").map((ms) => LEAD_MS + ms);
    expect(shots("archer", "tripleshot").map((e) => e.at)).toEqual(looses);
    expect(hitTimes("archer", "tripleshot")).toEqual(looses.map((at) => at + ARROW_FLIGHT_MS));
  });

  test("a Fireball flies at its hit time and bursts on its target and the snail beside it, as wide as the room says", () => {
    const [ball] = shots("mage", "fireball");
    const release = LEAD_MS + hitsOf("fireball")[0];
    expect(ball).toMatchObject({ shot: "fireball", at: release, burst: jobRadius("fireball", 1) });
    expect(hitTimes("mage", "fireball", 0)).toEqual([release + FIREBALL_FLIGHT_MS]);
    expect(hitTimes("mage", "fireball", 1)).toEqual([release + FIREBALL_FLIGHT_MS]);
    const [target, near] = ended("mage", "fireball").snails;
    expect(Math.hypot(near.x - target.x, near.z - target.z)).toBeLessThan(jobRadius("fireball", 1));
  });

  test("Warp leaves its wormhole where the Mage stood, and each pulse drags the snail in to its middle", () => {
    const hole = wormhole(1);
    expect(zoneOf("mage", "warp")).toMatchObject({ skill: "warp", size: hole.radius, lasts: hole.lastsMs, x: previewFrame("mage", "warp", 0).fighter.x });
    expect(hitTimes("mage", "warp")).toHaveLength(hole.ticks);
    const pulled = settled("mage", "warp").snails[0];
    expect(pulled.x).toBeCloseTo(previewFrame("mage", "warp", 0).fighter.x, 5);
  });

  test("Nova Step bursts where the Mage lands and throws the snail there away from it", () => {
    const landed = previewFrame("mage", "novastep", LEAD_MS + 10).fighter;
    expect(zoneOf("mage", "novastep")).toMatchObject({ skill: "novastep", x: landed.x, z: landed.z, size: jobRadius("novastep", 1), lasts: NOVA_MS });
    expect(hitTimes("mage", "novastep")).toEqual([LEAD_MS + hitsOf("novastep")[0]]);
    const before = previewFrame("mage", "novastep", 0).snails[0];
    expect(Math.abs(settled("mage", "novastep").snails[0].x - landed.x)).toBeGreaterThan(Math.abs(before.x - landed.x));
  });

  test("Sanctuary is aimed while held and laid there for its six seconds; Guardian Light heals round the Mage and shields them", () => {
    const circle = sanctuaryCircle(1);
    const laid = zoneOf("mage", "sanctuary");
    expect(laid).toMatchObject({ skill: "sanctuary", size: circle.radius, lasts: circle.lastsMs });
    const held = previewFrame("mage", "sanctuary", LEAD_MS + 10);
    expect(held.fighter.charged).toBe("sanctuary");
    expect(held.aim).toEqual({ x: laid?.x, z: laid?.z });
    expect(zoneOf("mage", "guardianlight")).toMatchObject({ skill: "guardianlight", size: guardianLight(1).radius });
    expect(previewFrame("mage", "guardianlight", stillAt("mage", "guardianlight")).fighter.shieldUntil).toBe(LEAD_MS + SHOWN_MS);
  });

  test("a Piercing Arrow is one heavy arrow that hits both snails in its line at once", () => {
    const arrows = shots("archer", "piercingarrow");
    expect(arrows).toHaveLength(1);
    expect(arrows[0].heavy).toBe(true);
    const lands = LEAD_MS + hitsOf("piercingarrow")[0] + ARROW_FLIGHT_MS;
    expect(hitTimes("archer", "piercingarrow", 0)).toEqual([lands]);
    expect(hitTimes("archer", "piercingarrow", 1)).toEqual([lands]);
    const [first, second] = ended("archer", "piercingarrow").snails;
    expect(arrows[0].to.x).toBeGreaterThan(Math.max(first.x, second.x));
  });

  test("Pinning Shot pins its snail for the room's time; Scatter Shot looses one arrow at each of three snails", () => {
    const lands = LEAD_MS + hitsOf("pinningshot")[0] + ARROW_FLIGHT_MS;
    expect(during("archer", "pinningshot", (frame) => frame.snails[0].pin !== null)).toBe(lands);
    expect(previewFrame("archer", "pinningshot", lands + pinMsOf(1) - 5).snails[0].pin).not.toBeNull();
    expect(previewFrame("archer", "pinningshot", lands + pinMsOf(1)).snails[0].pin).toBeNull();
    // The room pins before the strike, so the snail takes no push; and the still frame shows the pin, faded in.
    const pinnedAt = previewFrame("archer", "pinningshot", lands + 1).snails[0];
    expect(ended("archer", "pinningshot").snails[0]).toMatchObject({ x: pinnedAt.x, z: pinnedAt.z });
    expect(previewFrame("archer", "pinningshot", stillAt("archer", "pinningshot")).snails[0].pin?.age).toBeGreaterThanOrEqual(140);
    expect(previewFrame("archer", "rollshot", stillAt("archer", "rollshot")).snails[0].hitAt).toBeLessThan(0);
    expect(shots("archer", "scattershot").map((e) => e.rolled)).toEqual([true, true, true]);
    expect(ended("archer", "scattershot").snails).toHaveLength(JOB_SKILL_TABLE.scattershot.fan);
    for (const on of [0, 1, 2]) expect(hitTimes("archer", "scattershot", on)).toEqual([LEAD_MS + hitsOf("scattershot")[0] + ARROW_FLIGHT_MS]);
  });

  test("Arrow Storm rains its own wider volleys; Falling Star's one arrow lands on its mark when the room says", () => {
    const storm = rainVolley(1, RAIN_HOLD_MS, "arrowstorm");
    expect(zoneOf("archer", "arrowstorm")).toMatchObject({ skill: "arrowstorm", size: storm.radius, lasts: storm.lastsMs });
    expect(hitTimes("archer", "arrowstorm")).toHaveLength(storm.ticks);
    const release = LEAD_MS + (jobSkillRow("fallingstar").minHoldMs ?? 0);
    expect(zoneOf("archer", "fallingstar")).toMatchObject({ skill: "fallingstar", size: fallingStar(1).radius, lasts: fallingStar(1).landsMs, at: release });
    expect(hitTimes("archer", "fallingstar", 0)).toEqual([release + fallingStar(1).landsMs]);
    expect(hitTimes("archer", "fallingstar", 1)).toEqual([release + fallingStar(1).landsMs]);
  });

  test("Triple Stab lunges and stabs three times; Backstab lands behind the snail for one critical stab", () => {
    expect(hitTimes("rogue", "triplestab")).toHaveLength(3);
    const hit = LEAD_MS + hitsOf("backstab")[0];
    expect(ended("rogue", "backstab").crits.map((c) => c.at)).toEqual([hit]);
    const stabbing = previewFrame("rogue", "backstab", hit);
    expect(stabbing.fighter.x).toBeGreaterThan(stabbing.snails[0].x);
    expect(stabbing.fighter.heading).toBeCloseTo(-Math.PI / 2, 5);
  });

  test("Shadow Step primes the next stab, which lands as a critical hit; Smoke Bomb's cloud turns the snail away for its time", () => {
    const primed = previewFrame("rogue", "shadowstep", stillAt("rogue", "shadowstep")).fighter.primedUntil;
    expect(primed).toBeGreaterThan(stillAt("rogue", "shadowstep"));
    expect(primed).toBeLessThanOrEqual(LEAD_MS + shadowStepOf(1).ms);
    expect(ended("rogue", "shadowstep").crits).toHaveLength(1);
    expect(zoneOf("rogue", "smokebomb")).toMatchObject({ skill: "smokebomb", size: SMOKE_RADIUS, lasts: smokeMsOf(1) });
    expect(previewFrame("rogue", "smokebomb", 0).snails[0].right).toBe(false);
    expect(previewFrame("rogue", "smokebomb", LEAD_MS).snails[0].right).toBe(true);
    expect(previewFrame("rogue", "smokebomb", LEAD_MS + smokeMsOf(1)).snails[0].right).toBe(false);
  });

  test("Blade Storm hits the snails on both sides three times; Dagger Volley's fan reaches as far as the room's", () => {
    const spins = hitsOf("bladestorm").map((ms) => LEAD_MS + ms);
    expect(hitTimes("rogue", "bladestorm", 0)).toEqual(spins);
    expect(hitTimes("rogue", "bladestorm", 1)).toEqual(spins);
    const [right, left] = settled("rogue", "bladestorm").snails;
    const [rightBefore, leftBefore] = previewFrame("rogue", "bladestorm", 0).snails;
    expect(right.x).toBeGreaterThan(rightBefore.x);
    expect(left.x).toBeLessThan(leftBefore.x);
    expect(zoneOf("rogue", "daggervolley")).toMatchObject({ skill: "daggervolley", size: jobReach("daggervolley", 1), lasts: jobSkillRow("daggervolley").lastsMs });
  });

  test("Crushing Blow and Whirlwind hold the whole charge and land as wide as the room's", () => {
    for (const id of ["crushingblow", "whirlwind"] as const) {
      expect(zoneOf("warrior", id)).toMatchObject({ skill: id, size: heldSwing(id, 1, jobSkillRow(id).fullMs ?? 0).reach });
      expect(previewFrame("warrior", id, LEAD_MS + 10).fighter.charged).toBe(id);
    }
    expect(hitTimes("warrior", "whirlwind", 1)).toEqual(hitTimes("warrior", "whirlwind", 0));
  });

  test("Stunning Charge stuns its snail for the room's time; Trample hits each snail as it reaches it and throws it off its line", () => {
    expect(during("warrior", "stunningcharge", (frame) => frame.snails[0].daze !== null)).toBe(LEAD_MS);
    expect(previewFrame("warrior", "stunningcharge", LEAD_MS + dazeMsOf(1)).snails[0].daze).toBeNull();
    const [first] = hitTimes("warrior", "trample", 0);
    const [second] = hitTimes("warrior", "trample", 1);
    expect(second).toBeGreaterThan(first);
    for (const [on, at] of [[0, first], [1, second]] as const) {
      const frame = previewFrame("warrior", "trample", at);
      expect(frame.fighter.x).toBeGreaterThanOrEqual(previewFrame("warrior", "trample", 0).snails[on].x - 0.01);
    }
    const line = previewFrame("warrior", "trample", 0).fighter.z;
    settled("warrior", "trample").snails.forEach((snail, on) => {
      const before = previewFrame("warrior", "trample", 0).snails[on];
      expect(Math.abs(snail.z - line)).toBeGreaterThan(Math.abs(before.z - line) + 0.5);
    });
  });

  test("Fortress holds steady; War Cry shouts as wide as the room's and the snail turns to face the Warrior", () => {
    expect(previewFrame("warrior", "fortress", stillAt("warrior", "fortress")).fighter).toMatchObject({ wallUntil: LEAD_MS + SHOWN_MS, steady: true });
    expect(previewFrame("warrior", "warcry", stillAt("warrior", "warcry")).fighter.steady).toBeUndefined();
    expect(zoneOf("warrior", "warcry")).toMatchObject({ skill: "warcry", size: guardOf("warcry", 1).radius, lasts: WAR_CRY_MS });
    expect(previewFrame("warrior", "warcry", 0).snails[0].right).toBe(true);
    expect(previewFrame("warrior", "warcry", LEAD_MS).snails[0].right).toBe(false);
    // The room turns only monsters within the rank-1 radius: inside the ring as drawn, and in room units (the preview draws distances at 0.7).
    const { fighter, snails } = previewFrame("warrior", "warcry", 0);
    const apart = Math.hypot(snails[0].x - fighter.x, snails[0].z - fighter.z);
    expect(apart / 0.7).toBeLessThan(guardOf("warcry", 1).radius);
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
    last.snails.forEach((snail, n) => {
      expect(snail.x).toBeCloseTo(first.snails[n].x, 2);
      expect(snail.z).toBeCloseTo(first.snails[n].z, 2);
    });
  });

  test.each(everyMove)("%s %s keeps the fighter and the snail inside the box", (job, move) => {
    const cam = fixedCamera(PREVIEW_WIDTH, PREVIEW_HEIGHT, PREVIEW_K, PREVIEW_FOCUS);
    for (let t = 0; t <= previewLoopMs(job, move); t += 25) {
      const frame = previewFrame(job, move, t);
      for (const at of [frame.fighter, ...frame.snails]) {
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
    for (let n = 0; n < spans.length; n++) {
      shown = nextPlaying("mage", shown, shown.startedAt + spans[shown.playing]);
      seen.push(shown.playing);
    }
    expect(seen).toEqual([...spans.keys(), 0]);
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
