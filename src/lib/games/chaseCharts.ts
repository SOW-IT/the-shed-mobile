// Garden Dash's pace, drawn: speed against time into a run (this game's
// curve and the one before it), and how the gaps between corners are spread.
// Both are drawn from the game's own tuning (speedAt, makeSegment), so
// `node scripts/chase-charts.mjs` redraws them after any change to it.

import { makeSegment, outOf, speedAt, type Segment } from "./chase";
import { random } from "./random";
import { CHASE } from "./chaseTuning";

/** The speed curve before this one (2.14.59 and earlier): 11 a second, rising toward a top of 25. */
export const OLD_SPEED = { start: 11, top: 25, rise: 500 } as const;
export const oldSpeedAt = (distance: number) =>
  OLD_SPEED.start + (OLD_SPEED.top - OLD_SPEED.start) * (1 - Math.exp(-Math.max(0, distance) / OLD_SPEED.rise));

/** The old gaps between corners: anywhere from 3 to 6.5 seconds' run, evenly. */
const OLD_GAP_SECONDS = [3.0, 6.5] as const;

/**
 * Where runs on the live leaderboard (v2, read 30 Nov 2026: 12 players)
 * ended, as points, and the time into a run on the old curve that a careful
 * run (the autopilot) takes to score them.
 */
export const BOARD_RUNS = [
  { label: "median run", score: 1552, seconds: 67 },
  { label: "top 3", score: 3024, seconds: 117 },
  { label: "best run", score: 9450, seconds: 338 },
] as const;

/** Time, distance and speed along a run with no bursts, a step at a time. */
export const paceAlong = (speedOf: (distance: number) => number, seconds: number, dt = 0.25) => {
  const out: { t: number; d: number; v: number }[] = [];
  let d = 0;
  for (let t = 0; t <= seconds + 1e-9; t += dt) {
    out.push({ t, d, v: speedOf(d) });
    d += speedOf(d) * dt;
  }
  return out;
};

/** The time a run reaches a distance, along a pace. */
const timeAt = (pace: ReturnType<typeof paceAlong>, distance: number) => pace.find((p) => p.d >= distance)?.t ?? null;

// eslint-disable-next-line no-restricted-syntax -- a chart for the PR and docs, drawn to an SVG file: never on an app screen, so no theme
const COLOURS = { old: "#9AA5B1", now: "#C2410C", grid: "#E5E7EB", ink: "#1F2933", soft: "#52606D", cap: "#64748B", world: "#2F855A" };
const FONT = "font-family='-apple-system, Segoe UI, Roboto, sans-serif'";

/** Speed against minutes into a run, old and new, with the old top speed, where each world starts and where leaderboard runs ended. */
export const speedChartSvg = (minutes = 6) => {
  const W = 760;
  const H = 420;
  const pad = { l: 56, r: 24, t: 28, b: 52 };
  const vMax = 45;
  const x = (t: number) => pad.l + (t / (minutes * 60)) * (W - pad.l - pad.r);
  const y = (v: number) => H - pad.b - (v / vMax) * (H - pad.t - pad.b);
  const old = paceAlong(oldSpeedAt, minutes * 60);
  const now = paceAlong(speedAt, minutes * 60);
  const path = (pace: typeof old) => pace.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join("");
  const parts: string[] = [];
  for (let v = 0; v <= vMax; v += 5) {
    parts.push(`<line x1='${pad.l}' x2='${W - pad.r}' y1='${y(v)}' y2='${y(v)}' stroke='${COLOURS.grid}'/>`);
    parts.push(`<text x='${pad.l - 8}' y='${y(v) + 4}' text-anchor='end' font-size='12' fill='${COLOURS.soft}' ${FONT}>${v}</text>`);
  }
  for (let m = 0; m <= minutes; m++) {
    parts.push(`<line x1='${x(m * 60)}' x2='${x(m * 60)}' y1='${pad.t}' y2='${H - pad.b}' stroke='${COLOURS.grid}'/>`);
    parts.push(`<text x='${x(m * 60)}' y='${H - pad.b + 18}' text-anchor='middle' font-size='12' fill='${COLOURS.soft}' ${FONT}>${m}:00</text>`);
  }
  parts.push(`<text x='${(W + pad.l) / 2}' y='${H - 10}' text-anchor='middle' font-size='13' fill='${COLOURS.ink}' ${FONT}>time into the run (minutes)</text>`);
  parts.push(`<text x='16' y='${(H - pad.b + pad.t) / 2}' text-anchor='middle' font-size='13' fill='${COLOURS.ink}' ${FONT} transform='rotate(-90 16 ${(H - pad.b + pad.t) / 2})'>speed (units a second)</text>`);
  // The old top speed.
  parts.push(`<line x1='${pad.l}' x2='${W - pad.r}' y1='${y(OLD_SPEED.top)}' y2='${y(OLD_SPEED.top)}' stroke='${COLOURS.cap}' stroke-dasharray='6 5'/>`);
  parts.push(`<text x='${x(minutes * 60 * 0.72)}' y='${y(OLD_SPEED.top) - 6}' font-size='12' fill='${COLOURS.cap}' ${FONT}>old top speed (25)</text>`);
  parts.push(`<path d='${path(old)}' fill='none' stroke='${COLOURS.old}' stroke-width='3'/>`);
  parts.push(`<path d='${path(now)}' fill='none' stroke='${COLOURS.now}' stroke-width='3.5'/>`);
  // Where each world starts, on each curve.
  const names = ["Forest", "Farm", "Garden"];
  for (const [pace, colour, above] of [[now, COLOURS.now, true], [old, COLOURS.old, false]] as const) {
    for (let k = 1; ; k++) {
      const t = timeAt(pace, k * CHASE.worlds.span);
      if (t === null) break;
      const v = (pace === now ? speedAt : oldSpeedAt)(k * CHASE.worlds.span);
      parts.push(`<circle cx='${x(t)}' cy='${y(v)}' r='4' fill='white' stroke='${colour}' stroke-width='2'/>`);
      if (k <= 6) parts.push(`<text x='${x(t)}' y='${y(v) + (above ? -9 : 18)}' text-anchor='middle' font-size='10' fill='${COLOURS.world}' ${FONT}>${names[(k - 1) % 3]}</text>`);
    }
  }
  // Where runs on the leaderboard ended, on the old curve.
  BOARD_RUNS.forEach((run, i) => {
    if (run.seconds > minutes * 60) return;
    const v = oldSpeedAt(old.find((p) => p.t >= run.seconds)?.d ?? 0);
    const labelV = 11 - i * 4;
    // Labels step down so they never run into each other; the last one reads leftward, inside the chart.
    const last = i === BOARD_RUNS.length - 1;
    parts.push(`<line x1='${x(run.seconds)}' x2='${x(run.seconds)}' y1='${y(v) + 6}' y2='${y(labelV) + 4}' stroke='${COLOURS.soft}' stroke-dasharray='2 3'/>`);
    parts.push(`<path d='M${x(run.seconds)},${y(v) + 2} l-5,9 h10 z' fill='${COLOURS.soft}'/>`);
    parts.push(`<text x='${x(run.seconds) + (last ? -6 : 6)}' y='${y(labelV) + 4}' text-anchor='${last ? "end" : "start"}' font-size='11' fill='${COLOURS.soft}' ${FONT}>${run.label} on the leaderboard ended here (${run.score.toLocaleString("en-AU")} points)</text>`);
  });
  // The key.
  const key = (row: number, colour: string, text: string, dash = "") =>
    `<line x1='${pad.l + 14}' x2='${pad.l + 44}' y1='${pad.t + 14 + row * 20}' y2='${pad.t + 14 + row * 20}' stroke='${colour}' stroke-width='3.5' ${dash}/><text x='${pad.l + 52}' y='${pad.t + 18 + row * 20}' font-size='13' fill='${COLOURS.ink}' ${FONT}>${text}</text>`;
  parts.push(`<rect x='${pad.l + 6}' y='${pad.t + 2}' width='300' height='68' rx='6' fill='white' opacity='0.92'/>`);
  parts.push(key(0, COLOURS.now, "now: starts at 12.5, no top speed"));
  parts.push(key(1, COLOURS.old, "before: 11, levelling off at 25"));
  parts.push(`<circle cx='${pad.l + 29}' cy='${pad.t + 54}' r='4' fill='white' stroke='${COLOURS.ink}' stroke-width='2'/><text x='${pad.l + 52}' y='${pad.t + 58}' font-size='13' fill='${COLOURS.ink}' ${FONT}>a world starts (every ${CHASE.worlds.span} units)</text>`);
  return `<svg xmlns='http://www.w3.org/2000/svg' width='${W}' height='${H}' viewBox='0 0 ${W} ${H}'><rect width='${W}' height='${H}' fill='white'/>${parts.join("")}</svg>`;
};

/** The gaps between corners (seconds) along runs laid on seeds 1 to `seeds`, `corners` each. */
export const gapsLaid = (seeds = 200, corners = 40) => {
  const gaps: { seconds: number; kind: Segment["gap"] }[] = [];
  for (let seed = 1; seed <= seeds; seed++) {
    let seg = makeSegment(seed);
    for (let i = 0; i < corners; i++) {
      seg = outOf(seg, seg.turn);
      gaps.push({ seconds: seg.length / speedAt(seg.from), kind: seg.gap });
    }
  }
  return gaps;
};

/** Corner times along one run: the new spread, and the old even one (drawn the old way, on the same seed). */
export const cornerTimes = (seed: number, seconds: number) => {
  // Time to run from one distance to another, step by step as the speed rises (as paceAlong runs).
  const runTime = (from: number, to: number, step = 0.5) => {
    let t = 0;
    for (let d = from; d < to; d += step) t += Math.min(step, to - d) / speedAt(d);
    return t;
  };
  const now: number[] = [];
  let seg = makeSegment(seed);
  let t = runTime(0, seg.length);
  while (t < seconds) {
    now.push(t);
    seg = outOf(seg, seg.turn);
    t += runTime(seg.from, seg.from + seg.length);
  }
  const old: number[] = [];
  const rng = { seed };
  let o = 84 / oldSpeedAt(0);
  while (o < seconds) {
    old.push(o);
    o += OLD_GAP_SECONDS[0] + random(rng) * (OLD_GAP_SECONDS[1] - OLD_GAP_SECONDS[0]);
  }
  return { now, old };
};

/** How the gaps between corners are spread, old and new, and one run's corners on a timeline. */
export const gapChartSvg = () => {
  const W = 760;
  const H = 400;
  const pad = { l: 56, r: 24, t: 28, b: 150 };
  const most = 10;
  const bin = 0.5;
  const bins = most / bin;
  const gaps = gapsLaid();
  const counts = Array.from({ length: bins }, () => ({ short: 0, medium: 0, long: 0 }));
  for (const g of gaps) {
    if (g.kind === "first") continue;
    counts[Math.min(bins - 1, Math.floor(g.seconds / bin))][g.kind]++;
  }
  const share = (n: number) => n / gaps.length;
  const oldShare = bin / (OLD_GAP_SECONDS[1] - OLD_GAP_SECONDS[0]);
  const top = Math.max(oldShare, ...counts.map((c) => share(c.short + c.medium + c.long))) * 1.1;
  const x = (s: number) => pad.l + (s / most) * (W - pad.l - pad.r);
  const y = (f: number) => H - pad.b - (f / top) * (H - pad.t - pad.b);
  const parts: string[] = [];
  for (let s = 0; s <= most; s++) parts.push(`<text x='${x(s)}' y='${H - pad.b + 16}' text-anchor='middle' font-size='12' fill='${COLOURS.soft}' ${FONT}>${s}s</text>`);
  parts.push(`<line x1='${pad.l}' x2='${W - pad.r}' y1='${y(0)}' y2='${y(0)}' stroke='${COLOURS.soft}'/>`);
  parts.push(`<text x='${(W + pad.l) / 2}' y='${H - pad.b + 32}' text-anchor='middle' font-size='13' fill='${COLOURS.ink}' ${FONT}>gap between corners (seconds at the speed there), share of gaps</text>`);
  // eslint-disable-next-line no-restricted-syntax -- the chart's own colours, as COLOURS above
  const tone = { short: "#C2410C", medium: "#F59E0B", long: "#FCD34D" };
  counts.forEach((c, i) => {
    let base = 0;
    for (const kind of ["short", "medium", "long"] as const) {
      const f = share(c[kind]);
      if (f === 0) continue;
      parts.push(`<rect x='${x(i * bin) + 1}' y='${y(base + f)}' width='${x(bin) - x(0) - 2}' height='${y(base) - y(base + f)}' fill='${tone[kind]}'/>`);
      base += f;
    }
  });
  // The old even spread, as an outline.
  parts.push(`<path d='M${x(OLD_GAP_SECONDS[0])},${y(0)} V${y(oldShare)} H${x(OLD_GAP_SECONDS[1])} V${y(0)}' fill='none' stroke='${COLOURS.old}' stroke-width='2.5' stroke-dasharray='6 4'/>`);
  const label = (row: number, fill: string, text: string, outline = false) =>
    `<rect x='${W - pad.r - 250}' y='${pad.t + row * 20}' width='14' height='12' fill='${outline ? "none" : fill}' stroke='${outline ? fill : "none"}' stroke-width='2' ${outline ? "stroke-dasharray='4 3'" : ""}/><text x='${W - pad.r - 230}' y='${pad.t + 10 + row * 20}' font-size='12' fill='${COLOURS.ink}' ${FONT}>${text}</text>`;
  const { gaps: tuned } = CHASE.segment;
  parts.push(label(0, tone.short, `short, ${tuned.short.seconds.join("–")} s (${Math.round(tuned.short.weight * 100)}%)`));
  parts.push(label(1, tone.medium, `medium, ${tuned.medium.seconds.join("–")} s (${Math.round(tuned.medium.weight * 100)}%)`));
  parts.push(label(2, tone.long, `long, ${tuned.long.seconds.join("–")} s (${Math.round(tuned.long.weight * 100)}%)`));
  parts.push(label(3, COLOURS.old, "before: 3–6.5 s, evenly", true));
  // One run's first minute and a half of corners, old and new.
  const span = 90;
  const { now, old } = cornerTimes(7, span);
  const tx = (t: number) => pad.l + (t / span) * (W - pad.l - pad.r);
  const lane = (row: number, times: number[], colour: string, text: string) => {
    const ly = H - 62 + row * 32;
    const ticks = times.map((t) => `<line x1='${tx(t)}' x2='${tx(t)}' y1='${ly - 9}' y2='${ly + 9}' stroke='${colour}' stroke-width='3'/>`).join("");
    return `<text x='${pad.l - 8}' y='${ly + 4}' text-anchor='end' font-size='12' fill='${COLOURS.ink}' ${FONT}>${text}</text><line x1='${pad.l}' x2='${W - pad.r}' y1='${ly}' y2='${ly}' stroke='${COLOURS.grid}' stroke-width='2'/>${ticks}`;
  };
  parts.push(`<text x='${pad.l}' y='${H - 90}' font-size='13' fill='${COLOURS.ink}' ${FONT}>one run's corners, first ${span} seconds (each tick is a corner)</text>`);
  parts.push(lane(0, now, tone.short, "now"));
  parts.push(lane(1, old, COLOURS.old, "before"));
  return `<svg xmlns='http://www.w3.org/2000/svg' width='${W}' height='${H}' viewBox='0 0 ${W} ${H}'><rect width='${W}' height='${H}' fill='white'/>${parts.join("")}</svg>`;
};
