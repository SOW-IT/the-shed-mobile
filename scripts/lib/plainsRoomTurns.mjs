import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

const deltas = async () => {
  const { runnerImport } = await import("vite");
  return (await runnerImport(join(ROOT, "shared/plainsDelta.ts"), { configFile: false, logLevel: "silent" })).module;
};

export const roomReader = ({ mergeDelta, NO_KEYS }) => {
  let me = null;
  let fighters = new Map();
  let monsters = new Map();
  return (payload) => {
    if (typeof payload !== "string" || !payload.startsWith('{"t":')) return null;
    const message = JSON.parse(payload);
    if (message.t === "welcome") {
      me = message.you;
      fighters = new Map();
      monsters = new Map();
    }
    if (message.t !== "state" || me === null) return null;
    const whole = (known, list) => (message.d === 1 ? mergeDelta(known, list, NO_KEYS) : list);
    const seen = { now: message.now, me: whole(fighters, message.fighters).find((f) => f.id === me) ?? null, monsters: whole(monsters, message.monsters) };
    return seen.me ? seen : null;
  };
};

export const watchRoom = async (page, onState) => {
  const shared = await deltas();
  page.on("websocket", (socket) => {
    const read = roomReader(shared);
    socket.on("framereceived", ({ payload }) => {
      const state = read(payload);
      if (state) onState(state);
    });
  });
};

export const turnCounter = (id, { minLeg, takeoffMs, newFlightMs }) => {
  let last = null;
  let lastWay = 0;
  let leg = 0;
  let turns = 0;
  return ({ now, me, monsters }) => {
    const bird = monsters.find((m) => m.id === id);
    const up = bird?.aloftSince ?? null;
    const flying = bird && !me.dead && up !== null && !bird.move && now - up >= takeoffMs;
    if (!flying || (last && up - last.up > newFlightMs)) {
      last = null;
      lastWay = 0;
      leg = 0;
    }
    if (!flying) return turns;
    const angle = Math.atan2(bird.x - me.x, bird.z - me.z);
    const swept = last ? Math.atan2(Math.sin(angle - last.angle), Math.cos(angle - last.angle)) : 0;
    if (swept !== 0) {
      const way = Math.sign(swept);
      if (lastWay !== 0 && way !== lastWay) {
        if (Math.abs(leg) >= minLeg) turns++;
        leg = 0;
      }
      lastWay = way;
      leg += swept;
    }
    last = { angle, up };
    return turns;
  };
};
