// @module-tag simulation
import { describe, expect, test } from "vitest";
import { decodeKept, encodeKept, fitsShape, keptFormat, keptVersion } from "./keptGame";
import { SHOOTER_PREVIEWS } from "./previewNames";
import { isBoss, newShooter, playerVolley, radiusOf, SHOOTER, shooterAt, shotEvery, stepShooter, type Enemy, type ShooterState } from "./shooter";
import { gunDue, keptShape, nextGun, warnedOf, withGun } from "./shooterDrops";
import { autoStepTo, previewShooter } from "./shooterPreview";
import { flyAs, PILOTS } from "./shooterTestPilots";
import { BOSS_ATTACKS, BOSSES, DROPS, GUN_DROPS, GUNS, SPRAY, WALL, type Gun } from "./shooterTuning";

const FRAME = 1 / 60;
const BOARD = { width: 390, height: 700 };

/** Only what brings a gun comes: no ordinary enemies, and the plane doesn't fire. */
const quiet = (state: ShooterState): ShooterState => ({ ...state, spawnIn: 1e9, fireIn: 1e9 });
const at = (score: number, more: Partial<ShooterState> = {}) => quiet({ ...shooterAt(BOARD.width, BOARD.height, 3, score), ...more });
const play = (state: ShooterState, seconds: number, each: (s: ShooterState) => ShooterState = (s) => s) => {
  let now = state;
  for (let t = 0; t < seconds; t += FRAME) now = { ...stepShooter(each(now), FRAME), over: false };
  return now;
};
const carrierIn = (state: ShooterState) => state.enemies.find((enemy) => enemy.carrier);
/** Shoots down what brings the gun, and says where it was. */
const downed = (state: ShooterState) => {
  const carrier = carrierIn(state);
  if (!carrier) throw new Error("nothing brings a gun");
  const shot = { id: -1, x: carrier.x, y: carrier.y, vx: 0, vy: 0 };
  return stepShooter({ ...state, enemies: [{ ...carrier, hp: 1 }], shots: [shot] }, FRAME);
};
const flyTo = (state: ShooterState): ShooterState => (state.pickup ? { ...state, player: { x: state.pickup.x, y: Math.max(state.pickup.y, 400) } } : state);

describe("winning Shooter's guns", () => {
  test("a score alone never gives a gun, however high", () => {
    const run = play({ ...newShooter(BOARD.width, BOARD.height, 1), spawnIn: 1e9, fireIn: 1e9, killPoints: 50_000 }, 3);
    expect(run.score).toBeGreaterThan(50_000);
    expect(run.gun).toBe("single");
    expect(carrierIn(run)?.kind).toBe("big");
  });

  test("each gun's carrier comes at its score and not before, the last two brought by mini bosses", () => {
    expect(GUNS.slice(1)).toEqual(Object.keys(GUN_DROPS));
    for (const gun of ["double", "diagonal", "triple", "spray"] as const) {
      const before = GUNS[GUNS.indexOf(gun) - 1];
      const { from, kind, hp } = GUN_DROPS[gun];
      expect(carrierIn(play(at(from - 100, { gun: before }), 1))).toBeUndefined();
      const carrier = carrierIn(play(at(from, { gun: before }), 1));
      expect(carrier).toMatchObject({ kind, hp });
      expect(isBoss({ kind })).toBe(gun === "triple" || gun === "spray");
    }
    expect(carrierIn(play(at(90_000, { gun: "spray" }), 1))).toBeUndefined();
  });

  test("shot down, it drops the gun where it was; the plane flies into it and has it for the run", () => {
    const down = downed(play(at(3000), 4));
    expect(down.pickup).not.toBeNull();
    expect(down.gun).toBe("single");
    expect(down.score).toBeGreaterThanOrEqual(3000 + 0);
    expect(down.killPoints).toBe(GUN_DROPS.double.points);
    const won = play(down, 5, flyTo);
    expect(won).toMatchObject({ gun: "double", pickup: null, gunWon: false });
    expect(play(won, 60).gun).toBe("double");
  });

  test("guns come one at a time and in order, with a rest between, even far past their scores", () => {
    let state = at(80_000, { gun: "single" });
    const won: Gun[] = [];
    let since = Infinity;
    for (let t = 0; t < 120 && state.gun !== "spray"; t += FRAME) {
      const held = state.gun;
      expect(state.enemies.filter((enemy) => enemy.carrier).length + (state.pickup ? 1 : 0)).toBeLessThanOrEqual(1);
      const carrier = carrierIn(state);
      if (carrier) expect(since).toBeGreaterThanOrEqual(DROPS.restAfterGun - 2 * FRAME);
      state = { ...stepShooter(carrier && carrier.y > 100 ? { ...state, shots: [{ id: -1, x: carrier.x, y: carrier.y, vx: 0, vy: 0 }], enemies: [{ ...carrier, hp: 1 }] } : flyTo(state), FRAME), over: false };
      since += FRAME;
      if (state.gun === held) continue;
      won.push(state.gun);
      since = 0;
    }
    expect(won).toEqual(["double", "diagonal", "triple", "spray"]);
  });

  test("a carrier flies off if it isn't shot down, and another comes after a short wait", () => {
    let state = at(3000);
    let left = 0;
    for (let t = 0; t < 30 && !left; t += FRAME) {
      state = { ...stepShooter(state, FRAME), over: false };
      if (t > 1 && !carrierIn(state)) left = t;
    }
    expect(left).toBeGreaterThan(DROPS.carrierStays);
    expect(carrierIn(play(state, DROPS.comesBackAfter - 0.5))).toBeUndefined();
    expect(carrierIn(play(state, DROPS.comesBackAfter + 0.5))?.kind).toBe("big");
  });

  test("a missed pickup falls again after a short wait, with nothing more to beat", () => {
    // The plane keeps to a corner the pickup isn't in.
    const away = (s: ShooterState) => ({ ...s, player: { x: (s.pickup?.x ?? 0) > 195 ? 20 : 370, y: 100 } });
    const missed = play(downed(play(at(17_500, { gun: "diagonal" }), 4)), 10, away);
    expect(missed).toMatchObject({ pickup: null, gunWon: true, gun: "diagonal" });
    const again = play(missed, DROPS.comesBackAfter);
    expect(again.pickup).not.toBeNull();
    expect(carrierIn(again)).toBeUndefined();
    expect(play(again, 10, flyTo).gun).toBe("triple");
  });

  test("a boss stays until it's beaten, inside the board, and ordinary enemies come less often meanwhile", () => {
    const boss = play(at(25_000, { gun: "triple" }), 60, (s) => {
      const enemy = carrierIn(s);
      if (enemy && enemy.y > 0) expect(Math.abs(enemy.x - BOARD.width / 2)).toBeLessThanOrEqual(BOARD.width / 2 - radiusOf(enemy));
      return s;
    });
    expect(carrierIn(boss)?.kind).toBe("tempest");
    const comers = (gun: Gun) => {
      let state: ShooterState = { ...at(25_000, { gun }), spawnIn: 0 };
      const ids = new Set<number>();
      for (let t = 0; t < 20; t += FRAME) {
        state = { ...stepShooter({ ...state, fireIn: 1e9 }, FRAME), over: false };
        for (const enemy of state.enemies) if (!enemy.carrier) ids.add(enemy.id);
      }
      return ids.size;
    };
    expect(comers("triple")).toBeLessThan(comers("spray") / 1.8);
  });
});

describe("the guns", () => {
  test("one shot, two, two and the diagonals, three and the diagonals, then the spray", () => {
    expect(GUNS.map((gun) => playerVolley(gun).length)).toEqual([1, 2, 4, 5, 2]);
    const slanted = (gun: Gun) => playerVolley(gun).filter(({ angle }) => angle !== 0).map(({ angle }) => Math.sign(angle));
    expect(slanted("double")).toEqual([]);
    expect(slanted("diagonal")).toEqual([-1, 1]);
    expect(slanted("triple")).toEqual([-1, 1]);
  });

  test("the spray fires more than twice as often, sweeps to both sides, and never fires backwards", () => {
    expect(shotEvery("spray")).toBeLessThan(SHOOTER.shotEvery / 2);
    const angles = Array.from({ length: 200 }, (_, i) => playerVolley("spray", (i / 200) * SPRAY.seconds)[0].angle);
    expect(Math.min(...angles)).toBeCloseTo(-SPRAY.reach, 2);
    expect(Math.max(...angles)).toBeCloseTo(SPRAY.reach, 2);
    // Fewer shots on the board than the all-around gun it replaces, which had up to 64.
    let most = 0;
    play({ ...at(30_000, { gun: "spray" }), fireIn: 0 }, 5, (s) => {
      most = Math.max(most, s.shots.length);
      return s;
    });
    expect(most).toBeGreaterThan(20);
    expect(most).toBeLessThan(50);
  });
});

describe("mini bosses", () => {
  const boss = (kind: "gunship" | "tempest", volleys: number, more: Partial<Enemy> = {}): Enemy => ({
    id: 900, kind, x: 195, y: DROPS.hoverY, vx: 0, vy: 0, hp: 100, fireIn: 0, volleys, carrier: { age: 5, hp: 100 }, ...more,
  });
  const fight = (enemy: Enemy) => at(0, { gun: enemy.kind === "gunship" ? "diagonal" : "triple", enemies: [enemy] });

  test("each attack is shown before its first bullet, for as long as its warning", () => {
    for (const kind of ["gunship", "tempest"] as const) {
      BOSSES[kind].attacks.forEach((attack, i) => {
        let state = fight(boss(kind, i));
        let warned = 0;
        while (state.bullets.length === 0 && warned < 5) {
          state = { ...stepShooter(state, FRAME), over: false };
          if (state.bullets.length === 0) expect(state.enemies[0].attack?.kind).toBe(attack);
          warned += FRAME;
        }
        expect(state.bullets.length).toBeGreaterThan(0);
        expect(warned).toBeGreaterThanOrEqual(BOSSES[kind].tell);
      });
    }
  });

  test("every wall has one gap the plane fits through, on the narrowest board and the widest", () => {
    for (const width of [301, 390, 420]) {
      for (let seed = 1; seed <= 20; seed++) {
        const start = { ...newShooter(width, 700, seed), spawnIn: 1e9, fireIn: 1e9, gun: "triple" as const, enemies: [boss("tempest", 1, { x: width / 2 })] };
        const state = play(start, BOSSES.tempest.tell + 0.1);
        const xs = [0, ...state.bullets.map((b) => b.x).sort((a, b) => a - b), width];
        const gaps = xs.slice(1).map((x, i) => x - xs[i]).filter((gap) => gap > WALL.spacing * 1.5);
        expect(gaps).toHaveLength(1);
        expect(gaps[0]).toBeGreaterThanOrEqual(WALL.gap / 2 + SHOOTER.planeSize / 2);
      }
    }
  });

  test("a second wall's gap can be reached from the first one's", () => {
    const { every, speed } = BOSS_ATTACKS.walls;
    const moved = Array.from({ length: 40 }, (_, seed) => {
      const start = { ...at(0, { gun: "triple", enemies: [boss("tempest", 1)] }), seed: seed + 1 };
      const state = play(start, BOSSES.tempest.tell + every + 0.1);
      const rows = [...new Set(state.bullets.map((b) => Math.round(b.y)))].sort((a, b) => b - a);
      expect(rows).toHaveLength(2);
      const [first, second] = rows.map((y) => {
        const xs = [0, ...state.bullets.filter((b) => Math.round(b.y) === y).map((b) => b.x).sort((a, b) => a - b), BOARD.width];
        const i = xs.findIndex((x, n) => n > 0 && x - xs[n - 1] > WALL.spacing * 1.5);
        expect(i).toBeGreaterThan(0);
        return (xs[i] + xs[i - 1]) / 2;
      });
      // How fast the plane has to go from gap to gap: an easy drag is 300 a second.
      return Math.abs(first - second) / ((rows[0] - rows[1]) / speed);
    });
    expect(Math.max(...moved)).toBeLessThan(120);
    expect(Math.max(...moved)).toBeGreaterThan(30);
  });

  test("the next wall's gap is warned of where the wall then opens", () => {
    let state = play(fight(boss("tempest", 1)), BOSSES.tempest.tell + 0.1);
    const warned = warnedOf(state.enemies[0]);
    expect(warned).toMatchObject({ kind: "walls", left: 1 });
    state = play({ ...state, bullets: [] }, BOSS_ATTACKS.walls.every);
    expect(state.bullets.length).toBeGreaterThan(5);
    for (const { x } of state.bullets) expect(Math.abs(x - (warned?.aim ?? x))).toBeGreaterThan(WALL.gap / 2);
    expect(warnedOf(state.enemies[0])).toBeNull();
  });

  test("below half its HP a boss rests less", () => {
    const restAfter = (hp: number) => {
      const state = play(fight(boss("tempest", 2, { hp })), BOSSES.tempest.tell + 1.1);
      return state.enemies[0].attack ?? state.enemies[0].fireIn;
    };
    expect(restAfter(100)).toBeGreaterThan(restAfter(40) as number);
  });
});

describe("a kept or part-way run", () => {
  test("a run started at a score has the guns won before it, and the next one comes", () => {
    expect([0, 3000, 3001, 10_000, 10_001, 17_501, 25_001].map(gunDue)).toEqual(["single", "single", "double", "double", "diagonal", "triple", "spray"]);
    expect(nextGun("spray")).toBeUndefined();
  });

  test("the gun, the pickup and a boss's fight all come back as they were", () => {
    for (const preview of SHOOTER_PREVIEWS) {
      const state = previewShooter(preview, BOARD.width, BOARD.height);
      const saved = encodeKept({ format: keptFormat("shooter"), kind: "shooter", version: keptVersion("shooter"), owner: null, savedAt: 1, state });
      const back = withGun(decodeKept(saved, "shooter")?.state as ShooterState);
      expect(back).toEqual(state);
      expect(stepShooter(back, FRAME)).toEqual(stepShooter(state, FRAME));
    }
  });

  test("a save from before the bosses is read, and an app from then lets a new one go", () => {
    const save = (format: number) => encodeKept({ format, kind: "shooter", version: keptVersion("shooter"), owner: null, savedAt: 1, state: at(0) });
    expect(decodeKept(save(1), "shooter")?.state).toEqual(at(0));
    // That app reads format 1 only, and has no picture for a boss.
    expect(keptFormat("shooter")).toBeGreaterThan(1);
    expect(decodeKept(save(keptFormat("shooter") + 1), "shooter")).toBeNull();
  });

  test("a run kept before guns were won goes on with the gun its score would have won", () => {
    const { gun: _gun, pickup: _pickup, gunWon: _won, gunWait: _wait, ...old } = shooterAt(BOARD.width, BOARD.height, 2, 12_000);
    const fresh = newShooter(BOARD.width, BOARD.height, 1);
    expect(fitsShape(old, fresh)).toBe(false);
    expect(fitsShape(old, keptShape(fresh))).toBe(true);
    const { player: _player, ...broken } = old;
    expect(fitsShape(broken, keptShape(fresh))).toBe(false);
    expect(withGun(old as ShooterState)).toMatchObject({ score: 12_000, gun: "diagonal", pickup: null, gunWon: false, gunWait: 0 });
  });
});

describe("test builds", () => {
  test("each preview shows its moment", () => {
    const seen = Object.fromEntries(SHOOTER_PREVIEWS.map((name) => [name, previewShooter(name, BOARD.width, BOARD.height)]));
    expect(carrierIn(seen.carrier)?.kind).toBe("big");
    expect(seen.pickup.pickup).not.toBeNull();
    for (const kind of ["fan", "wall", "spiral"] as const) expect(warnedOf(seen[`warn-${kind}`].enemies[0])?.kind).toBe(kind);
    for (const gun of GUNS) expect(seen[gun]).toMatchObject({ gun, over: false });
    for (const kind of ["gunship", "tempest"] as const) {
      expect(carrierIn(seen[kind])?.kind).toBe(kind);
      expect(seen[kind].bullets.length).toBeGreaterThan(5);
    }
  });

  test("a run that flies itself wins every gun and ends at its score", () => {
    const step = autoStepTo(45_000);
    let state = newShooter(BOARD.width, BOARD.height, 1);
    while (!state.over && state.time < 900) state = step(state, FRAME);
    expect(state).toMatchObject({ over: true, gun: "spray" });
  });
});

describe("the pace, flown by simulated players", () => {
  const fly = (pilot: keyof typeof PILOTS, seed: number) => {
    let state = newShooter(400, 700, seed * 7919);
    const hands = flyAs(PILOTS[pilot], radiusOf, (enemy) => !!enemy.carrier);
    while (!state.over && state.score < 30_000) state = stepShooter(hands(state), FRAME);
    return state.score;
  };
  const middle = (scores: number[]) => scores.sort((a, b) => a - b)[Math.floor(scores.length / 2)];

  // On 200 runs each: 7,500 and 12,200. Before guns were won: 7,700 and 24,800.
  test("a decent player gets past the double, and a good one to the diagonal but seldom through both bosses", () => {
    const decent = middle(Array.from({ length: 24 }, (_, i) => fly("decent", i + 1)));
    const good = Array.from({ length: 24 }, (_, i) => fly("good", i + 1));
    expect(decent).toBeGreaterThan(4_500);
    expect(decent).toBeLessThan(11_000);
    expect(middle(good)).toBeGreaterThan(8_500);
    expect(good.filter((score) => score >= 30_000).length).toBeLessThan(10);
  }, 120_000);
});
