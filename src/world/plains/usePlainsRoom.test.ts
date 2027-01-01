import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AWAY_MS, inBounds, PLAINS, STEP_MS, streamMiddle } from "../../../shared/plains";
import { PlainsRoom, type Joined } from "../../../shared/plainsRoom";
import { randomLook } from "../../../shared/world";
import { grandOf } from "./grand";
import type { Grand } from "./grandPaint";
import { usePlainsRoom as mounted, type Effect } from "./usePlainsRoom";

/** The hook's effects, kept to run once it has returned, as React does after a first render. */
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


const FRAME_MS = 16;
const LOOK = randomLook(() => 0.5);
let leave: (() => void)[] = [];
/** While true, nothing this phone sends reaches the room; what the room sends still arrives. */
let mute = false;
let room: PlainsRoom<string>;
let rogue: Partial<Joined> = {};

class Socket {
  static OPEN = 1;
  static CONNECTING = 0;
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: ((event: { reason: string }) => void) | null = null;
  constructor() {
    open = this;
    setTimeout(() => {
      this.readyState = Socket.OPEN;
      room.open("a");
      this.onopen?.();
    }, 0);
  }
  send(text: string) {
    if (!mute) void room.message("a", text);
  }
  close() {
    this.readyState = 3;
  }
}
let open: Socket | null = null;

beforeEach(() => {
  vi.useFakeTimers({ now: 1_000_000 });
  mute = false;
  rogue = {};
  effects.length = 0;
  leave = [];
  vi.stubGlobal("__DEV__", false);
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => setTimeout(run, FRAME_MS));
  vi.stubGlobal("cancelAnimationFrame", (id: ReturnType<typeof setTimeout>) => clearTimeout(id));
  room = new PlainsRoom<string>("terraces1", {
    now: () => Date.now(),
    every: (ms, run) => setInterval(run, ms),
    stop: (timer) => clearInterval(timer as ReturnType<typeof setInterval>),
    send: (_conn, message) => open?.onmessage?.({ data: JSON.stringify(message) }),
    close: (_conn, reason) => open?.onclose?.({ reason }),
    verify: async () => "a",
    join: async () => ({ name: "A", look: LOOK, level: 40, exp: 0, batch: 1, spoils: {}, ...rogue }),
    save: async (_user, _map, claim) => ({ level: 40, exp: 0, batch: claim.batch, lost: 0, spoils: {} }),
    seed: () => 7,
    opensClosed: true,
  });
});
afterEach(() => {
  for (const stop of leave) stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The real hook, in the real room of The Terraces 1, standing in its stream with no monsters about. */
const inTheStream = async () => {
  const state = mounted("terraces1", () => undefined, false);
  for (const run of effects.splice(0)) {
    const stop = run();
    if (typeof stop === "function") leave.push(stop as () => void);
  }
  await vi.advanceTimersByTimeAsync(200);
  const field = room.current;
  if (!field) throw new Error("the room has no field");
  field.monsters = [];
  const [stream] = PLAINS.terraces1.streams ?? [];
  Object.assign(field.fighters.a, { x: streamMiddle(stream, stream[0].z + 1) ?? NaN, z: stream[0].z + 1 });
  await vi.advanceTimersByTimeAsync(300);
  const shown = () => {
    const me = state.frames.get()?.me;
    if (!me) throw new Error("the phone drew nothing");
    return { x: me.x, z: me.z };
  };
  return { state, shown, there: () => field.fighters.a };
};

const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

test.each([
  ["standing in a stream", null],
  ["pushing the stick", { x: 0, z: 1 }],
] as const)("a phone the room can't hear, but which hears the room, stays where the room holds it: %s (Fable and CodeRabbit on #1090)", async (_what, stick) => {
  const { state, shown, there } = await inTheStream();
  const began = shown();
  if (stick) state.setStick(stick);
  await vi.advanceTimersByTimeAsync(200);
  expect(apart(shown(), began), "it moves while the room hears it").toBeGreaterThan(0.05);

  mute = true;
  await vi.advanceTimersByTimeAsync(AWAY_MS + 1500);
  expect(there().away).toBe(true);
  const held = { x: there().x, z: there().z };
  for (let waited = 0; waited < 1500; waited += STEP_MS) {
    await vi.advanceTimersByTimeAsync(STEP_MS);
    expect(apart(shown(), held), `${waited} ms on`).toBeLessThan(0.1);
  }
  expect({ x: there().x, z: there().z }).toEqual(held);

  mute = false;
  await vi.advanceTimersByTimeAsync(1500);
  expect(there().away).toBe(false);
  expect(apart(shown(), held), "it moves again once heard").toBeGreaterThan(0.3);
});

const { edges } = PLAINS.terraces1.layout;
const FLAT_EDGES = [[-Math.PI / 2, { x: edges.minX, z: -2.7 }], [Math.PI / 2, { x: edges.maxX, z: 7.6 }], [Math.PI, { x: -10.7, z: edges.minZ }]] as const;
test.each(FLAT_EDGES)("a stab whose lunge the edge of the map stops is drawn the way the Rogue faces, %d", async (heading, edge) => {
  rogue = { job: "rogue", classRanks: [{ id: "twinstab", level: 5 }] };
  const { state, there } = await inTheStream();
  Object.assign(there(), inBounds(edge, "terraces1"));
  await vi.advanceTimersByTimeAsync(600);
  state.setStick({ x: Math.sin(heading), z: Math.cos(heading) });
  await vi.advanceTimersByTimeAsync(600);
  state.setStick(null);
  await vi.advanceTimersByTimeAsync(300);
  state.pressSkill("twinstab");
  await vi.advanceTimersByTimeAsync(500);
  state.releaseSkill("twinstab");
  let trail: Extract<Effect, { kind: "trail" }> | undefined;
  let cut: Grand | undefined;
  for (let waited = 0; waited < 500 && !cut; waited += FRAME_MS) {
    await vi.advanceTimersByTimeAsync(FRAME_MS);
    const view = state.frames.get();
    trail ??= view?.effects.find((effect) => effect.kind === "trail");
    cut = view ? grandOf(view).find((item) => item.key.endsWith("-cut0")) : undefined;
  }
  if (!trail || !cut) throw new Error("no stab was drawn");
  expect(apart(trail.from, trail.to)).toBeLessThan(0.01);
  expect(cut.x - trail.to.x).toBeCloseTo(0.55 * Math.sin(heading), 2);
  expect(cut.z - trail.to.z).toBeCloseTo(0.55 * Math.cos(heading), 2);
});
