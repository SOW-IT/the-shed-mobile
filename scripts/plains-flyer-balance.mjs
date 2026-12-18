import { resolve } from "node:path";
import { runnerImport } from "vite";

// node scripts/plains-flyer-balance.mjs [checkout containing shared/]
// Compare identical seeds in two checkouts. Kill times cover wins. Damage and rates include losses and timeouts.
// `--dodge`: the fighter walks out of a ring marked on it (a dive's, its shock wave's, a dropped bone's) and stays out
// until it lands, from 250 ms after the ring shows, as a player who reacts would (Fable on #984: a fighter who never dodges can't show
// whether an attack can be dodged).
const load = async (name) => (await runnerImport(resolve(checkout ?? ".", "shared", name + ".ts"), { configFile: false, logLevel: "silent" })).module;
const dodge = process.argv.includes("--dodge");
const checkout = process.argv.slice(2).find((arg) => !arg.startsWith("--"));
const { PLAINS, levelToEnter, STEP_MS, inBounds, newField, newFighter, addFighter, advance, lockOn, steer, moveSpecOf, markShape } = await load("plains");
const { GEAR, BARE } = await load("plainsGear");
const runs = 500;
/** Where the fighter walks to get out of a ring marked on it, or null when none is. */
const markOn = (m, f, now) => {
  const spec = m.move && moveSpecOf(m.kind, m.move.kind);
  if (!spec) return null;
  // Each ring with when it showed: the wind-up's from the move's start, each later bone's from when it was let go
  // (CodeRabbit on #984), so the fighter reacts to every ring no sooner than 250 ms after it shows.
  const shown = spec.kind === "barrage" ? (m.move.shots?.length ? m.move.shots.map((shot, n) => ({ at: shot.to, since: n === 0 ? m.move.at : shot.at, lands: shot.at + spec.flightMs })).filter((mark) => now < mark.lands) : [{ at: m.move.to, since: m.move.at }]) : markShape(m.move.kind) === "ring" ? [{ at: m.move.to, since: m.move.at }] : [];
  // Out past the ring and staying out until it lands, not back in to hit a flier that waits on its mark.
  const reach = (spec.wave?.radius ?? spec.radius) + 0.3;
  const on = shown.find(({ at, since }) => now >= since + 250 && Math.hypot(f.x - at.x, f.z - at.z) < reach + 0.6)?.at;
  if (!on) return null;
  const off = Math.hypot(f.x - on.x, f.z - on.z);
  const dx = off > 0.01 ? (f.x - on.x) / off : 1;
  const dz = off > 0.01 ? (f.z - on.z) / off : 0;
  return { x: on.x + dx * (reach + 0.8), z: on.z + dz * (reach + 0.8) };
};
const flyers = ["hawk", "bat", "eagle", "vulture", "lamp-moth", "cave-wisp"];
console.log("map kind level weapon kills deaths killSeconds damagePerDuel hitsPerSecond damagePerSecond");
for (const [map, spec] of Object.entries(PLAINS)) {
  for (const kind of new Set(spec.monsters.filter((k) => flyers.includes(k)))) {
    // The wisp keeps its distance and blinks away from melee attackers.
    const job = kind === "cave-wisp" ? "archer" : "warrior";
    const level = levelToEnter(map);
    const power = (s) => s.damage.min + s.damage.max;
    const [sword] = Object.entries(GEAR).filter(([, s]) => s.slot === "sword" && s.job === job && s.damage && s.level <= level).sort(([, a], [, b]) => power(b) - power(a))[0];
    let kills = 0, deaths = 0, damage = 0, hits = 0, killMs = 0, elapsed = 0;
    for (let seed = 1; seed <= runs; seed++) {
      const start = 50000 + seed * 137;
      const field = newField(map, start, seed * 1009);
      const f = newFighter("tester" + seed, { level, exp: 0 }, { x: 0, z: 0 }, start, { ...BARE, sword }, {}, [], job);
      addFighter(field, f);
      const choices = field.monsters.filter((m) => m.kind === kind);
      const m = choices[seed % choices.length];
      // Reserve the other slots so fillMonsters cannot introduce extra opponents during the duel.
      field.respawns = Array(field.monsters.length - 1).fill(Infinity);
      field.monsters = [m];
      for (const train of field.trains ?? []) train.at = Infinity;
      field.drainEels?.fill(Infinity);
      field.bossAt = null;
      m.bornAt = start - 5000;
      const angle = seed * 2.4;
      const at = inBounds({ x: m.x + Math.sin(angle) * 1.5, z: m.z + Math.cos(angle) * 1.5 }, map);
      f.x = at.x;
      f.z = at.z;
      while (!f.dead && field.monsters.includes(m) && field.now - start < 60000) {
        lockOn(field, f.id, m.id);
        const away = dodge ? markOn(m, f, field.now) : null;
        // Back in after a dodge, it walks up before it swings: lock-on swings from just past a Warrior's reach, and each
        // swing roots it, so it would whiff from there for a whole low window.
        const near = !dodge || Math.hypot(m.x - f.x, m.z - f.z) < 1.6;
        steer(field, f.id, away ? { walkTo: away, attack: false } : { walkTo: { x: m.x, z: m.z }, attack: near });
        for (const e of advance(field, field.now + STEP_MS)) {
          if (e.kind === "hurt" && !e.train) {
            hits++;
            damage += e.damage;
          }
        }
      }
      elapsed += field.now - start;
      if (f.dead) deaths++;
      else if (m.hp <= 0) {
        kills++;
        killMs += field.now - start;
      }
    }
    if (!kills) throw new Error("No successful kills on " + map);
    console.log(map, kind, level, sword, kills, deaths, (killMs / kills / 1000).toFixed(2), (damage / runs).toFixed(2), (hits * 1000 / elapsed).toFixed(3), (damage * 1000 / elapsed).toFixed(2));
  }
}
