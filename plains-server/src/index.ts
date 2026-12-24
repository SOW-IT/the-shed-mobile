import { parseRoomPath, PlainsRoom, type Claimed, type Joined, type PartyAnswer, type PartyAsked, type Saved, type ServerMessage } from "../../shared/plainsRoom";
import { verifyConvexToken, type Jwk } from "../../shared/plainsToken";
import { signedHeaders } from "../../shared/plainsSignature";
import type { Claim, PlainsMap, QuestId } from "../../shared/plains";

export type Socket = {
  accept: () => void;
  send: (data: string) => void;
  close: (code?: number, reason?: string) => void;
  addEventListener: (type: "message" | "close" | "error", listener: (event: { data?: unknown }) => void) => void;
};

type RoomStub = { fetch: (request: Request) => Promise<Response> };
type RoomNamespace = { idFromName: (name: string) => unknown; get: (id: unknown, options?: { locationHint?: string }) => RoomStub };

type Env = { MAP_ROOM: RoomNamespace; CONVEX_SITE_URL: string; PLAINS_SERVER_SECRET: string; LOG_REFUSED_HITS?: string };

const WebSocketPair = Reflect.get(globalThis, "WebSocketPair") as new () => Record<0 | 1, Socket>;

const JWKS_TTL_MS = 10 * 60_000;
const JWKS_REFRESH_MS = 30_000;
const REQUEST_MS = 10_000;
const ADMIT_MS = 10_000;
let jwks: { keys: Jwk[]; at: number } | null = null;

const fetchKeys = async (site: string) => {
  const res = await fetch(`${site}/.well-known/jwks.json`, { signal: AbortSignal.timeout(REQUEST_MS) });
  const body = res.ok ? ((await res.json()) as { keys?: unknown }) : null;
  if (!body || !Array.isArray(body.keys)) throw new Error(`JWKS unavailable (${res.status})`);
  jwks = { keys: body.keys as Jwk[], at: Date.now() };
  return jwks.keys;
};

const keysFor = async (site: string) => (jwks && Date.now() - jwks.at < JWKS_TTL_MS ? jwks.keys : fetchKeys(site));

const tokenKid = (token: string): unknown => {
  try {
    return (JSON.parse(atob(token.split(".")[0].replace(/-/g, "+").replace(/_/g, "/"))) as { kid?: unknown }).kid;
  } catch {
    return undefined;
  }
};

const verify = async (token: string, site: string) => {
  let keys = await keysFor(site);
  const kid = tokenKid(token);
  if (typeof kid === "string" && !keys.some((k) => k.kid === kid) && jwks && Date.now() - jwks.at >= JWKS_REFRESH_MS) keys = await fetchKeys(site);
  return verifyConvexToken(token, keys, site, "convex", Date.now());
};

const signedPost = async (env: Env, path: string, payload: unknown) => {
  const body = JSON.stringify(payload);
  return fetch(`${env.CONVEX_SITE_URL}${path}`, { method: "POST", headers: await signedHeaders(env.PLAINS_SERVER_SECRET, body, Date.now()), body, signal: AbortSignal.timeout(REQUEST_MS) });
};

const joinedFrom = async (res: Response) => {
  if (!res.ok) throw new Error(`join failed (${res.status})`);
  return (await res.json()) as Joined | null;
};

const joinFor = async (env: Env, userId: string, map: PlainsMap) => joinedFrom(await signedPost(env, "/plains/join", { userId, map }));

const admitFor = async (env: Env, userId: string, map: PlainsMap) => {
  const admitted = await signedPost(env, "/plains/admit", { userId, map });
  return admitted.status === 404 ? joinFor(env, userId, map) : joinedFrom(admitted);
};

const saveFor = async (env: Env, userId: string, map: PlainsMap, claim: Claim): Promise<Saved | "rejected"> => {
  const res = await signedPost(env, "/plains/milestone", { userId, map, ...claim });
  if (res.status === 400) return "rejected";
  if (!res.ok) throw new Error(`save failed (${res.status})`);
  return ((await res.json()) as Saved | null) ?? "rejected";
};

const claimFor = async (env: Env, userId: string, map: PlainsMap, quest: QuestId): Promise<Claimed | null> => {
  const res = await signedPost(env, "/plains/claim", { userId, map, quest });
  if (res.status === 400 || res.status === 404) return null;
  if (!res.ok) throw new Error(`claim failed (${res.status})`);
  return (await res.json()) as Claimed | null;
};

const partyFor = async (env: Env, asked: PartyAsked): Promise<PartyAnswer | null> => {
  const res = await signedPost(env, "/plains/party", asked);
  if (res.status === 400 || res.status === 404) return null;
  if (!res.ok) throw new Error(`party failed (${res.status})`);
  return (await res.json()) as PartyAnswer;
};

export const shut = (socket: Socket, code: number, reason: string) => {
  try {
    socket.close(code, reason);
  } catch {
    return;
  }
};

export const sendOrDrop = (socket: Socket, text: string, drop: () => void) => {
  try {
    socket.send(text);
  } catch {
    shut(socket, 1011, "send failed");
    queueMicrotask(drop);
  }
};

/** The longest message a phone sends is its hello, with a sign-in token of about 1 KB. */
export const MESSAGE_CHARS = 16_384;
/** A phone sends at most one message a frame, and all it kept at once when its connection comes back. */
export const MESSAGES_A_SECOND = 300;
export const MESSAGES_AT_ONCE = 1500;
/** How many phones on one network may be between connecting and saying who they are. */
export const ARRIVING_CAP = 10;

/** Whether a socket's messages are the size and number a phone sends. Once it says no, the socket is to be closed. */
export const messageLimit = (now: () => number) => {
  let left = MESSAGES_AT_ONCE;
  let at = now();
  return (data: unknown) => {
    const time = now();
    left = Math.min(MESSAGES_AT_ONCE, left + (Math.max(0, time - at) / 1000) * MESSAGES_A_SECOND);
    at = time;
    if (typeof data !== "string" || data.length > MESSAGE_CHARS || left < 1) return false;
    left--;
    return true;
  };
};

/** One home or venue: an IPv4 address, or the first 56 bits of an IPv6 one, about what one home is given. */
export const networkOf = (address: string | null) => {
  if (!address) return "unknown";
  if (!address.includes(":")) return address;
  const [head, tail = ""] = address.toLowerCase().split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const zeros = address.includes("::") ? Math.max(0, 8 - start.length - end.length) : 0;
  const groups = [...start, ...Array.from({ length: zeros }, () => "0"), ...end];
  return groups.slice(0, 4).map((group) => group.padStart(4, "0")).join("").slice(0, 14);
};

export const isHello = (data: string) => {
  try {
    return (JSON.parse(data) as { t?: unknown } | null)?.t === "hello";
  } catch {
    return false;
  }
};

/** Counts the sockets of each network that haven't said hello yet. `arrive` gives what to call once one has, or null when there are too many. */
export const arrivals = () => {
  const counts = new Map<string, number>();
  return {
    arrive: (network: string): (() => void) | null => {
      const here = counts.get(network) ?? 0;
      if (here >= ARRIVING_CAP) return null;
      counts.set(network, here + 1);
      let arriving = true;
      return () => {
        if (!arriving) return;
        arriving = false;
        const left = (counts.get(network) ?? 1) - 1;
        if (left > 0) counts.set(network, left);
        else counts.delete(network);
      };
    },
  };
};

export class MapRoom {
  private readonly env: Env;
  private readonly arriving = arrivals();
  private room: PlainsRoom<Socket> | null = null;

  constructor(_state: unknown, env: Env) {
    this.env = env;
  }

  private roomFor(map: PlainsMap) {
    if (this.room) return this.room;
    const env = this.env;
    this.room = new PlainsRoom<Socket>(map, {
      now: () => Date.now(),
      every: (ms, run) => setInterval(run, ms),
      stop: (timer) => clearInterval(timer as ReturnType<typeof setInterval>),
      send: (socket, message: ServerMessage) => sendOrDrop(socket, JSON.stringify(message), () => this.room?.closed(socket)),
      close: (socket, reason) => shut(socket, 1000, reason),
      verify: (token) => verify(token, env.CONVEX_SITE_URL),
      // Only the dev room sets LOG_REFUSED_HITS (wrangler.toml); read with `wrangler tail`.
      ...(env.LOG_REFUSED_HITS === "1" ? { log: (line: string) => console.log(`[plains] ${line}`) } : {}),
      join: (userId) => joinFor(env, userId, map),
      admit: (userId) => admitFor(env, userId, map),
      save: (userId, savedMap, claim: Claim) => saveFor(env, userId, savedMap, claim),
      claim: (userId, claimedMap, quest: QuestId) => claimFor(env, userId, claimedMap, quest),
      party: (asked) => partyFor(env, asked),
      seed: () => Math.floor(Math.random() * 2 ** 31),
      wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    });
    return this.room;
  }

  async fetch(request: Request) {
    const where = parseRoomPath(new URL(request.url).pathname);
    if (!where || request.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket to a map room", { status: 426 });
    const settled = this.arriving.arrive(networkOf(request.headers.get("CF-Connecting-IP")));
    if (!settled) return new Response("Too many connections", { status: 429 });
    const room = this.roomFor(where.map);
    const pair = new WebSocketPair();
    const socket = pair[1];
    socket.accept();
    room.open(socket);
    const gone = () => {
      settled();
      room.closed(socket);
    };
    setTimeout(() => {
      settled();
      room.expire(socket);
    }, ADMIT_MS);
    const allowed = messageLimit(() => Date.now());
    let greeted = false;
    let refused = false;
    socket.addEventListener("message", (event) => {
      const { data } = event;
      if (refused) return;
      if (!allowed(data) || typeof data !== "string") {
        refused = true;
        shut(socket, 1008, "not a phone's messages");
        gone();
        return;
      }
      if (!greeted && isHello(data)) {
        greeted = true;
        settled();
      }
      void room.message(socket, data);
    });
    socket.addEventListener("close", gone);
    socket.addEventListener("error", gone);
    return new Response(null, { status: 101, webSocket: pair[0] } as ResponseInit);
  }
}

export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") return new Response("ok");
    const where = parseRoomPath(url.pathname);
    if (!where) return new Response("Not found", { status: 404 });
    const stub = env.MAP_ROOM.get(env.MAP_ROOM.idFromName(`${where.map}/${where.copy}`), { locationHint: "oc" });
    return stub.fetch(request);
  },
};
