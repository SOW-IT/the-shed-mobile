import { describe, expect, test } from "vitest";
import { SCORE_LIMITS } from "../../../shared/games";
import { aimAt, askDrop, canDrop, dangerShare, latestChain, newHarvest, overflowLine, overflowing, radiusOf, settleStep, stepHarvest, steerTo, warning, type HarvestState, type Piece } from "./harvest";
import { drillHarvest, previewHarvest } from "./harvestPreview";
import { random } from "./random";
import { chainBonus, GOLDEN, HARVEST, maxHarvestPerSecond, maxHarvestScore, maxPointsPerDrop, PRODUCE, PUMPKIN } from "./harvestTuning";

const W = HARVEST.crate.width;
const FRAME = 1 / 60;

const run = (state: HarvestState, seconds: number, step = stepHarvest) => {
  let s = state;
  for (let left = seconds; left > 1e-9 && !s.over; left -= FRAME) s = step(s, Math.min(FRAME, left));
  return s;
};

const piece = (id: number, kind: number, x: number, y: number, extra: Partial<Piece> = {}): Piece => ({
  id,
  kind,
  x,
  y,
  vx: 0,
  vy: 0,
  r: radiusOf(kind),
  angle: 0,
  spin: 0,
  landed: true,
  ...extra,
});

const withPieces = (pieces: Piece[], extra: Partial<HarvestState> = {}): HarvestState => ({
  ...newHarvest(1),
  pieces,
  nextId: Math.max(0, ...pieces.map((p) => p.id)) + 1,
  ...extra,
});

const dropAt = (state: HarvestState, x: number, kind = state.hold) => askDrop(aimAt({ ...state, hold: kind, readyAt: state.time }, x));

const worstOverlap = (state: HarvestState) => {
  let worst = 0;
  const { pieces } = state;
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      const a = pieces[i];
      const b = pieces[j];
      worst = Math.max(worst, a.r + b.r - Math.hypot(a.x - b.x, a.y - b.y));
    }
  }
  return worst;
};

const lattice = (rows: number) => {
  const pieces: Piece[] = [];
  const gap = 46;
  let id = 1;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < 7; col++) {
      const x = 26 + col * gap + (row % 2) * (gap / 2);
      if (x > W - 26) continue;
      const q = col - Math.floor(row / 2);
      pieces.push(piece(id++, (((q - row) % 3) + 3) % 3, x, 26 + row * gap * 0.87));
    }
  }
  return pieces;
};

describe("the start", () => {
  test("an empty crate, a piece to drop in the middle and the next one shown, both from the smallest few", () => {
    const s = newHarvest(42);
    expect(s.pieces).toEqual([]);
    expect(s.aim).toBe(W / 2);
    expect(s.hold).toBeLessThan(HARVEST.deal.length);
    expect(s.next).toBeLessThan(HARVEST.deal.length);
    expect(s.score).toBe(0);
    expect(canDrop(s)).toBe(true);
    expect(PRODUCE).toHaveLength(11);
    expect(PRODUCE[PUMPKIN]).toBe("pumpkin");
    expect(PRODUCE[GOLDEN]).toBe("golden");
  });

  test("only the smallest five are ever dealt, and each of them is", () => {
    let s = newHarvest(7);
    const seen = new Set<number>();
    for (let i = 0; i < 400; i++) {
      seen.add(s.hold);
      s = { ...askDrop(s), pieces: [], readyAt: 0 };
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4]);
  });
});

describe("aiming and dropping", () => {
  test("the aim stays where the piece fits inside the crate, by drag or by keys", () => {
    const s = { ...newHarvest(3), hold: 4 };
    expect(aimAt(s, -50).aim).toBe(radiusOf(4));
    expect(aimAt(s, 9999).aim).toBe(W - radiusOf(4));
    const steered = run(steerTo(s, -1), 2);
    expect(steered.aim).toBe(radiusOf(4));
    expect(run(steerTo(steered, 0), 0.5).aim).toBe(radiusOf(4));
  });

  test("a drop lets the piece go at the aim, the next comes up, and another can't follow straight away", () => {
    const s = newHarvest(5);
    const dropped = askDrop(aimAt(s, 100));
    expect(dropped.pieces).toHaveLength(1);
    expect(dropped.pieces[0]).toMatchObject({ kind: s.hold, x: 100, y: HARVEST.crate.drop, landed: false });
    expect(dropped.hold).toBe(s.next);
    expect(canDrop(dropped)).toBe(false);
    const asked = askDrop(dropped);
    expect(asked.pieces).toHaveLength(1);
    expect(asked.dropAsked).toBe(true);
    expect(run(asked, HARVEST.cooldown + 0.05).pieces).toHaveLength(2);
  });

  test("a piece dropped on another's side rolls off it and across the floor, turning the way it goes", () => {
    const start = withPieces([piece(1, 9, 90, 80)]);
    const s = run(dropAt(start, 130, 1), 1.2);
    const rolled = s.pieces.find((p) => p.id !== 1);
    if (!rolled) throw new Error("the dropped piece is gone");
    expect(rolled.x).toBeGreaterThan(220);
    const turning = run(dropAt(start, 130, 1), 0.75).pieces.find((p) => p.id !== 1);
    expect(turning?.vx).toBeGreaterThan(40);
    expect(turning?.spin).toBeGreaterThan(0);
  });

  test("a dropped piece falls, lands on the floor and lies still", () => {
    const s = run(dropAt(newHarvest(9), 170, 2), 3);
    const [p] = s.pieces;
    expect(p.landed).toBe(true);
    expect(p.y).toBeCloseTo(radiusOf(2), 1);
    expect(Math.hypot(p.vx, p.vy)).toBeLessThan(1);
  });
});

describe("merging", () => {
  test("two the same that touch become one of the next size, worth its points", () => {
    const s = run(withPieces([piece(1, 2, 100, 26), piece(2, 2, 152.5, 26)]), 1);
    expect(s.pieces).toHaveLength(1);
    expect(s.pieces[0].kind).toBe(3);
    expect(s.pieces[0].r).toBe(radiusOf(3));
    expect(s.score).toBe(HARVEST.points[3]);
    expect(s.merges).toBe(1);
    expect(s.pops[0]).toMatchObject({ kind: 3, points: HARVEST.points[3], chain: 1 });
  });

  test("two different ones touching stay apart", () => {
    const s = run(withPieces([piece(1, 1, 100, 20), piece(2, 2, 146, 26)]), 2);
    expect(s.pieces.map((p) => p.kind).sort()).toEqual([1, 2]);
    expect(s.score).toBe(0);
  });

  test("the merged piece grows into its size rather than jumping, pushing its neighbours aside", () => {
    const s = withPieces([piece(1, 4, 100, 39), piece(2, 4, 178.5, 39), piece(3, 0, 230, 15)]);
    const first = stepHarvest(s, HARVEST.tick * 2);
    const grown = first.pieces.find((p) => p.kind === 5);
    expect(grown?.r).toBeLessThan(radiusOf(5));
    const later = run(first, 1.5);
    expect(later.pieces.find((p) => p.kind === 5)?.r).toBe(radiusOf(5));
    expect(worstOverlap(later)).toBeLessThan(0.5);
  });

  test("two pumpkins make a golden pumpkin that clears away for the big score", () => {
    const s = run(withPieces([piece(1, PUMPKIN, 89, 89), piece(2, PUMPKIN, 89, 267.5)]), 1);
    expect(s.pieces).toEqual([]);
    expect(s.goldens).toBe(1);
    expect(s.score).toBe(HARVEST.points[GOLDEN]);
    expect(s.pops.at(-1)?.kind).toBe(GOLDEN);
    expect(run(s, HARVEST.goldenShown + 0.1).pops).toEqual([]);
  });

  test("merges soon after one another are a chain with a growing bonus, shown for a moment", () => {
    const s = run(
      withPieces([piece(1, 0, 100, 15), piece(2, 0, 100, 45.5), piece(3, 1, 141, 20)]),
      1
    );
    expect(s.merges).toBe(2);
    expect(s.pieces.map((p) => p.kind)).toEqual([2]);
    const chained = s.pops.filter((pop) => pop.chain >= 2);
    expect(chained.length).toBeGreaterThan(0);
    for (const pop of s.pops) expect(pop.points).toBe(HARVEST.points[pop.kind] + chainBonus(HARVEST.points[pop.kind], pop.chain));
    expect(chainBonus(10, 1)).toBe(0);
    expect(chainBonus(10, 2)).toBe(5);
    expect(chainBonus(10, 3)).toBe(10);
    expect(chainBonus(10, 99)).toBe(chainBonus(10, HARVEST.chain.cap));
    const fresh = run(withPieces([piece(1, 3, 100, 32), piece(2, 3, 164.5, 32)]), 0.1);
    expect(latestChain(fresh)).toBeNull();
    const shown = { ...fresh, pops: [{ id: 9, kind: 4, x: 0, y: 0, at: fresh.time, points: 15, chain: 2 }] };
    expect(latestChain(shown)?.chain).toBe(2);
    expect(latestChain({ ...shown, time: shown.time + HARVEST.popShown + 0.01 })).toBeNull();
  });

  test("a merge a while after the last starts a new chain", () => {
    let s = run(withPieces([piece(1, 2, 60, 26), piece(2, 2, 112.5, 26)]), 2);
    s = run({ ...s, pieces: [...s.pieces, piece(10, 1, 250, 20), piece(11, 1, 290.5, 20)], nextId: 12 }, 1);
    expect(s.pops.map((pop) => pop.chain).at(-1)).toBe(1);
  });
});

describe("pieces are kept", () => {
  test("nothing is lost or made: every drop and merge is counted in what's in the crate", () => {
    let s = newHarvest(11);
    for (let i = 0; i < 60 && !s.over; i++) {
      s = run(dropAt(s, 30 + ((i * 137) % 280)), 0.7);
      const units = s.pieces.reduce((sum, p) => sum + 2 ** p.kind, 0) + s.goldens * 2 ** GOLDEN;
      expect(s.pieces.length).toBe(s.drops - s.merges);
      expect(units).toBe(s.dropped);
    }
  });
});

describe("settling", () => {
  test("a crate of 60 and more settles still, with no piece through a wall or the floor and no overlap you could see", () => {
    const rng = { seed: 5 };
    let pieces: Piece[] = Array.from({ length: 72 }, (_, i) => {
      const kind = i % 4;
      return piece(i + 1, kind, radiusOf(kind) + random(rng) * (W - 2 * radiusOf(kind)), 40 + i * 9, { landed: false });
    });
    for (let i = 0; i < 6 / HARVEST.tick; i++) pieces = settleStep(pieces);
    const crowded = withPieces(pieces);
    expect(crowded.pieces).toHaveLength(72);
    expect(worstOverlap(crowded)).toBeLessThan(1);
    let most = 0;
    let drift = 0;
    let now = pieces;
    for (let frame = 0; frame < 120; frame++) {
      let next = now;
      for (let i = 0; i < FRAME / HARVEST.tick; i++) next = settleStep(next);
      next.forEach((p, i) => {
        most = Math.max(most, Math.hypot(p.x - now[i].x, p.y - now[i].y));
        drift = Math.max(drift, Math.hypot(p.x - pieces[i].x, p.y - pieces[i].y));
        expect(p.x).toBeGreaterThanOrEqual(p.r - 1e-9);
        expect(p.x).toBeLessThanOrEqual(W - p.r + 1e-9);
        expect(p.y).toBeGreaterThanOrEqual(p.r - 1e-9);
      });
      now = next;
    }
    expect(most).toBeLessThan(0.05);
    expect(drift).toBeLessThan(0.5);
    expect(worstOverlap(withPieces(now))).toBeLessThan(1);
  });

  test("a heavy pumpkin dropped on a full crate doesn't push anything through a wall", () => {
    let s = run(withPieces(lattice(8)), 3);
    for (const x of [W / 2, 90, W - 90]) s = run(dropAt(s, x, PUMPKIN - 1), 1.5);
    for (let i = 0; i < 60; i++) {
      s = stepHarvest(s, FRAME);
      for (const p of s.pieces) {
        expect(p.x).toBeGreaterThanOrEqual(p.r - 1e-9);
        expect(p.x).toBeLessThanOrEqual(W - p.r + 1e-9);
        expect(p.y).toBeGreaterThanOrEqual(p.r - 1e-9);
      }
    }
  });

  test("the same seed and the same drops give the same run, frame by frame", () => {
    const play = () => {
      let s = newHarvest(2024);
      const trace: number[] = [];
      for (let i = 0; i < 40 && !s.over; i++) {
        s = run(dropAt(s, 40 + ((i * 89) % 260), s.hold), 0.9);
        trace.push(s.score, s.pieces.length, ...s.pieces.flatMap((p) => [p.x, p.y]));
      }
      return trace;
    };
    expect(play()).toEqual(play());
  });

  test("frames of any length make the same run: the physics steps at its own fixed rate", () => {
    const start = dropAt(withPieces(lattice(4)), 170, 3);
    let even = start;
    for (let i = 0; i < 120; i++) even = stepHarvest(even, FRAME);
    let ragged = start;
    for (let i = 0, left = 2; left > 1e-9; i++) {
      const dt = Math.min(left, [0.01, 0.023, 0.007, 0.033][i % 4]);
      ragged = stepHarvest(ragged, dt);
      left -= dt;
    }
    expect(ragged.ticks).toBe(even.ticks);
    expect(ragged.pieces).toEqual(even.pieces);
  });
});

describe("frame rate", () => {
  test("a run at 60 frames a second and at 120 ends up the same from the same seed and inputs", () => {
    const play = (fps: number) => {
      let s = newHarvest(4242);
      const frames = 30 * fps;
      for (let frame = 0; frame < frames && !s.over; frame++) {
        const t = frame / fps;
        const second = Math.round(t * 60);
        if (frame % (fps / 60) === 0) {
          if (second % 70 === 0) s = steerTo(s, (second / 70) % 2 === 0 ? -1 : 1);
          if (second % 70 === 20) s = steerTo(s, 0);
          if (second % 35 === 30) s = askDrop(s);
        }
        s = stepHarvest(s, 1 / fps);
      }
      return s;
    };
    const slow = play(60);
    const fast = play(120);
    expect(slow.drops).toBeGreaterThan(20);
    expect(slow.merges).toBeGreaterThan(3);
    expect(fast.ticks).toBe(slow.ticks);
    expect(fast.score).toBe(slow.score);
    expect(fast.aim).toBe(slow.aim);
    expect(fast.pops).toEqual(slow.pops);
    expect(fast.pieces).toEqual(slow.pieces);
  });
});

describe("game over", () => {
  const towering = () => withPieces([piece(1, PUMPKIN, W / 2, 89), piece(2, 8, W / 2, 255), piece(3, 7, W / 2, 398), piece(4, 6, W / 2, 520)]);

  test("something resting above the line warns, then ends the run after a moment", () => {
    let s = run(towering(), 0.5);
    expect(s.over).toBe(false);
    expect(warning(s)).toBe("danger");
    expect(dangerShare(s)).toBeGreaterThan(0);
    s = run(s, HARVEST.danger.hold + 0.5);
    expect(s.over).toBe(true);
    expect(stepHarvest(s, 1)).toBe(s);
    expect(askDrop(s)).toBe(s);
    expect(aimAt(s, 10)).toBe(s);
  });

  test("a pile near the line warns before anything is over it", () => {
    const s = withPieces([piece(1, 9, 89, 89), piece(2, 8, 89, 255), piece(3, 2, 89, HARVEST.crate.line - 40)]);
    expect(warning(s)).toBe("near");
    expect(warning(newHarvest(1))).toBe("calm");
  });

  test("a piece just dropped, still falling past the line, doesn't count", () => {
    let s = withPieces([piece(1, 9, 89, 89), piece(2, 8, W - 77, 77)]);
    s = dropAt(s, W / 2, 4);
    expect(s.pieces.at(-1)?.landed).toBe(false);
    for (let i = 0; i < 6; i++) {
      s = stepHarvest(s, FRAME);
      expect(s.danger).toBe(0);
    }
  });
});

describe("score limits", () => {
  test("no run can beat the server's limits: every point is a merge, and pieces can't come faster than the cooldown", () => {
    const limit = SCORE_LIMITS[2].harvest;
    expect(maxPointsPerDrop()).toBeLessThanOrEqual(100);
    expect(maxHarvestPerSecond()).toBeLessThanOrEqual(limit.perSecond);
    expect(maxHarvestScore()).toBeLessThanOrEqual(limit.max);
  });

});

describe("previews and drills", () => {
  test("the over drill is a column where nothing can merge, with two blueberries about to land on top, so it ends by itself with their point", () => {
    const s = drillHarvest("over");
    const { pieces } = s;
    const column = pieces.filter((p) => p.landed);
    expect(new Set(column.map((p) => p.kind)).size).toBe(column.length);
    expect(pieces.filter((p) => !p.landed).map((p) => p.kind)).toEqual([0, 0]);
    expect(warning(s)).toBe("near");
    const alone = run(s, 3);
    expect(alone.over).toBe(true);
    expect(alone.merges).toBe(1);
    expect(alone.score).toBe(1);
    expect(alone.score).toBeLessThanOrEqual(100 + SCORE_LIMITS[2].harvest.perSecond * alone.time);
  });

  test("the game-over line names the biggest piece in the crate, not one that was only dealt, on a drill's pile and on a restored run", () => {
    const over = run(drillHarvest("over"), 4);
    expect(over.over).toBe(true);
    expect(overflowLine(over)).toBe("The crate overflowed. The biggest in it was a lettuce.");
    const small = run(askDrop(aimAt({ ...newHarvest(3), hold: 0 }, 100)), 1);
    expect(overflowLine(small)).toBe("The crate overflowed. The biggest in it was a blueberry.");
    const restored = JSON.parse(JSON.stringify(withPieces([piece(1, 1, 60, 20), piece(2, 5, 200, 47), piece(3, 3, 300, 32)]))) as HarvestState;
    expect(overflowLine(restored)).toBe("The crate overflowed. The biggest in it was an onion.");
    expect(overflowLine({ ...restored, goldens: 1 })).toBe("The crate overflowed. You made a golden pumpkin.");
    expect(overflowLine({ ...restored, goldens: 2 })).toBe("The crate overflowed. You made 2 golden pumpkins.");
  });

  test("the ladder lights the five that are dealt, and a size once it's grown", () => {
    expect(newHarvest(1).biggest).toBe(HARVEST.deal.length - 1);
    const grown = run(withPieces([piece(1, 4, 100, 39), piece(2, 4, 178.5, 39)]), 1);
    expect(grown.biggest).toBe(5);
  });

  test("the merge drill deals two radishes, and every preview is a still moment", () => {
    expect(drillHarvest("merge")).toMatchObject({ hold: 2, next: 2, pieces: [] });
    expect(drillHarvest("full").pieces.length).toBeGreaterThanOrEqual(50);
    expect(warning(previewHarvest("warning"))).toBe("danger");
    expect(latestChain(previewHarvest("chain"))?.chain).toBe(3);
    expect(previewHarvest("golden").pops.at(-1)?.kind).toBe(GOLDEN);
    expect(previewHarvest("start").pieces).toEqual([]);
    expect(previewHarvest("pile").pieces.length).toBeGreaterThan(5);
    expect(previewHarvest("full").pieces.length).toBeGreaterThanOrEqual(50);
  });

  test("the overflowing pieces are the ones resting over the line, only while it warns", () => {
    const s = run(withPieces([piece(1, PUMPKIN, W / 2, 89), piece(2, 8, W / 2, 255), piece(3, 7, W / 2, 398), piece(4, 6, W / 2, 520)]), 0.5);
    expect(overflowing(s)).toEqual([4]);
    expect(overflowing(newHarvest(1))).toEqual([]);
  });
});

