import { resolve } from "node:path";
import { runnerImport } from "vite";

// node scripts/plains-flyer-balance.mjs [checkout containing shared/]
// Compare identical seeds in two checkouts. Kill times cover wins. Damage and rates include losses and timeouts.
const load = async (name) => (await runnerImport(resolve(process.argv[2] ?? ".", "shared", name + ".ts"), { configFile: false, logLevel: "silent" })).module;
const { PLAINS, levelToEnter, STEP_MS, inBounds, newField, newFighter, addFighter, advance, lockOn, steer } = await load("plains");
const { GEAR, BARE } = await load("plainsGear");
const runs = 500;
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
        steer(field, f.id, { walkTo: { x: m.x, z: m.z }, attack: true });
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
