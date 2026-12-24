import { parseRoomPath, PlainsRoom, type Claimed, type Joined, type PartyAnswer, type PartyAsked, type Saved, type ServerMessage } from "../../shared/plainsRoom";
import { verifyConvexToken, type Jwk } from "../../shared/plainsToken";
import { signedHeaders } from "../../shared/plainsSignature";
import type { Claim, PlainsMap, QuestId } from "../../shared/plains";
import { arrivals, isHello, messageLimit, networkOf } from "./limits";

export type Socket = {
  accept: () => void;
  send: (data: string) => void;
  close: (code?: number, reason?: string) => void;
  addEventListener: (type: "message" | "close" | "error", listener: (event: { data?: unknown }) => void) => void;
};

type RoomStub = { fetch: (request: Request) => Promise<Response> };
type RoomNamespace = { idFromName: (name: string) => unknown; get: (id: unknown, options?: { locationHint?: string }) => RoomStub };

type Env = { MAP_ROOM: RoomNamespace; CONVEX_SITE_URL: string; PLAINS_SERVER_SECRET: string; LOG_REFUSED_HITS?: string; /** Set by scripts/verify.mjs for its own room, never in wrangler.toml. */ OPEN_CLOSED_MAPS?: string };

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

export class MapRoom {
  private readonly env: Env;
  private readonly arriving = arrivals();
  private room: PlainsRoom<Socket> | null = null;

  constructor(_state: unknown, env: Env) {
    this.env = env;
  }

  private roomFor({ map, copy }: { map: PlainsMap; copy: number }) {
    if (this.room) return this.room;
    const env = this.env;
    this.room = new PlainsRoom<Socket>(map, {
      copy,
      now: () => Date.now(),
      every: (ms, run) => setInterval(run, ms),
      stop: (timer) => clearInterval(timer as ReturnType<typeof setInterval>),
      send: (socket, message: ServerMessage) => sendOrDrop(socket, JSON.stringify(message), () => this.room?.closed(socket)),
      close: (socket, reason) => shut(socket, 1000, reason),
      verify: (token) => verify(token, env.CONVEX_SITE_URL),
      // Only the dev room sets LOG_REFUSED_HITS (wrangler.toml); read with `wrangler tail`.
      ...(env.LOG_REFUSED_HITS === "1" ? { log: (line: string) => console.log(`[plains] ${line}`) } : {}),
      ...(env.OPEN_CLOSED_MAPS === "1" ? { opensClosed: true } : {}),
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
    if (!settled) {
      console.log("[plains] refused: too many arriving from one network");
      return new Response("Too many connections", { status: 429 });
    }
    setTimeout(settled, ADMIT_MS);
    const room = this.roomFor(where);
    const pair = new WebSocketPair();
    const socket = pair[1];
    socket.accept();
    room.open(socket);
    const gone = () => {
      settled();
      room.closed(socket);
    };
    setTimeout(() => room.expire(socket), ADMIT_MS);
    const allowed = messageLimit(() => Date.now());
    let greeted = false;
    let refused = false;
    socket.addEventListener("message", (event) => {
      const { data } = event;
      if (refused) return;
      if (!allowed(data) || typeof data !== "string") {
        refused = true;
        console.log("[plains] refused: messages too long, too many or not text");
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
