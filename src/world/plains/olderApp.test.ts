import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { layoutRound, PLAINS, PORTAL_STAND_MS, type PlainsMap } from "../../../shared/plains";
import { PlainsRoom, type ServerMessage } from "../../../shared/plainsRoom";
import { randomLook } from "../../../shared/world";

const effects = vi.hoisted(() => [] as (() => unknown)[]);
vi.mock("react", () => ({
  useState: (first: unknown) => [typeof first === "function" ? (first as () => unknown)() : first, () => undefined],
  useRef: (current: unknown) => ({ current }),
  useCallback: (run: unknown) => run,
  useMemo: (make: () => unknown) => make(),
  useEffect: (run: () => unknown) => effects.push(run),
}));
vi.mock("@convex-dev/auth/react", () => ({ useAuthToken: () => "ok:a" }));
vi.mock("react-native", () => ({ AppState: { currentState: "active", addEventListener: () => ({ remove: () => undefined }) } }));
vi.mock("@/env", () => ({ PLAINS_ROOM_URL: "ws://room" }));
vi.mock("@/hooks/useReportAppVersion", () => ({ appVersion: () => "99.0.0" }));
vi.mock("../effects", () => ({ playEffect: () => undefined, preloadEffects: () => undefined }));

const LOOK = randomLook(() => 0.5);
const NEW_MAPS = ["terraces1", "terraces2", "terraces3", "terraces4"] as const;
const NEW_GATES = [["outpost", "terraces1"], ["mountains2", "terraces4"]] as const;
const ROUNDS_OUT: Partial<Record<PlainsMap, number>> = { outpost: 1, mountains2: 2 };

let leave: (() => void)[] = [];
let room: PlainsRoom<string>;
let sent: ServerMessage[] = [];

class Socket {
  static OPEN = 1;
  static CONNECTING = 0;
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: ((event: { reason: string }) => void) | null = null;
  constructor() {
    socket = this;
    setTimeout(() => {
      this.readyState = Socket.OPEN;
      room.open("a");
      this.onopen?.();
    }, 0);
  }
  send(text: string) {
    void room.message("a", text);
  }
  close() {
    this.readyState = 3;
  }
}
let socket: Socket | null = null;

const phone = async ({ older }: { older: boolean }) => {
  vi.resetModules();
  const plains = await import("../../../shared/plains");
  const world = await import("../../../shared/world");
  if (older) {
    const unknown = (to: string) => (NEW_MAPS as readonly string[]).includes(to);
    for (const map of Object.keys(plains.PLAINS) as PlainsMap[]) {
      if (unknown(map)) Reflect.deleteProperty(plains.PLAINS, map);
      else plains.PLAINS[map] = { ...plains.PLAINS[map], portals: plains.PLAINS[map].portals.filter((gate) => !unknown(gate.to)) };
    }
    const places: string[] = Reflect.get(world, "PLACES") as string[];
    for (const map of NEW_MAPS) places.splice(places.indexOf(map), 1);
  }
  return { ...(await import("./usePlainsRoom")), ...(await import("../chatFormat")), ...(await import("../view")), ...(await import("../homeExit")) };
};

const standingIn = async (map: PlainsMap, older: boolean) => {
  const { usePlainsRoom: mounted } = await phone({ older });
  room = new PlainsRoom<string>(map, {
    now: () => Date.now(),
    every: (ms, run) => setInterval(run, ms),
    stop: (timer) => clearInterval(timer as ReturnType<typeof setInterval>),
    send: (_conn, message) => {
      sent.push(message);
      socket?.onmessage?.({ data: JSON.stringify(message) });
    },
    close: (_conn, reason) => socket?.onclose?.({ reason }),
    verify: async () => "a",
    join: async () => ({ name: "A", look: LOOK, level: 40, exp: 0, batch: 1, spoils: {} }),
    save: async (_user, _map, claim) => ({ level: 40, exp: 0, batch: claim.batch, lost: 0, spoils: {} }),
    seed: () => 7,
  });
  const taken: string[] = [];
  const state = mounted(map, (to) => taken.push(to), false);
  for (const run of effects.splice(0)) {
    const stop = run();
    if (typeof stop === "function") leave.push(stop as () => void);
  }
  await vi.advanceTimersByTimeAsync(200);
  const field = room.current;
  if (!field) throw new Error("the room has no field");
  field.monsters = [];
  field.respawns = [];
  return { taken, state, field };
};

beforeEach(() => {
  vi.useFakeTimers({ now: 1_000_000 });
  effects.length = 0;
  leave = [];
  sent = [];
  vi.stubGlobal("__DEV__", false);
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => setTimeout(run, 16));
  vi.stubGlobal("cancelAnimationFrame", (id: ReturnType<typeof setTimeout>) => clearTimeout(id));
});
afterEach(() => {
  for (const stop of leave) stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("an app from before The Blossom Terraces", () => {
  test.each(NEW_GATES)("in %s, standing where the new gate to %s is, stays where it is, still drawn and still playing", async (map, to) => {
    const { taken, state, field } = await standingIn(map, true);
    const gate = PLAINS[map].portals.find((portal) => portal.to === to);
    if (!gate) throw new Error("no gate");
    Object.assign(field.fighters.a, { x: gate.x, z: gate.z });
    await vi.advanceTimersByTimeAsync(PORTAL_STAND_MS * 2);
    expect(JSON.stringify(sent)).toContain(`"to":"${to}"`);
    expect(taken).toEqual([]);
    expect(field.fighters.a).toBeDefined();
    const me = state.frames.get()?.me;
    expect(me && Math.hypot(me.x - gate.x, me.z - gate.z)).toBeLessThan(0.1);
  });

  test.each(NEW_GATES)("(and today's app, on the same spot in %s, is taken to %s)", async (map, to) => {
    const { taken, field } = await standingIn(map, false);
    const gate = PLAINS[map].portals.find((portal) => portal.to === to);
    if (!gate) throw new Error("no gate");
    Object.assign(field.fighters.a, { x: gate.x, z: gate.z });
    await vi.advanceTimersByTimeAsync(PORTAL_STAND_MS * 2);
    expect(new Set(taken)).toEqual(new Set([to]));
  });

  test("isn't turned away from the two maps that gained a gate: their rounds are the ones it draws", () => {
    for (const [map] of NEW_GATES) expect(layoutRound(map), map).toBe(ROUNDS_OUT[map]);
  });

  test("hears someone who is there as being elsewhere, and a home left from there opens on the Garden", async () => {
    const older = await phone({ older: true });
    const today = await phone({ older: false });
    for (const map of NEW_MAPS) {
      expect(older.placeTag(map)).toBe("Elsewhere");
      expect(older.lineWhere({ here: false, place: map })).toBe("elsewhere");
      expect(older.exitOf({ backTo: map })).toBe("garden");
      expect(today.placeTag(map)).toBe(PLAINS[map].title);
      expect(today.exitOf({ backTo: map })).toBe(map);
    }
  });
});
