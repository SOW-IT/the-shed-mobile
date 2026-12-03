import { parseRoomPath, PlainsRoom, type Joined, type Saved, type ServerMessage } from "../../shared/plainsRoom";
import { verifyConvexToken, type Jwk } from "../../shared/plainsToken";
import { signedHeaders } from "../../shared/plainsSignature";
import type { Claim, PlainsMap } from "../../shared/plains";

type Socket = {
  accept: () => void;
  send: (data: string) => void;
  close: (code?: number, reason?: string) => void;
  addEventListener: (type: "message" | "close" | "error", listener: (event: { data?: unknown }) => void) => void;
};

type RoomStub = { fetch: (request: Request) => Promise<Response> };
type RoomNamespace = { idFromName: (name: string) => unknown; get: (id: unknown, options?: { locationHint?: string }) => RoomStub };

type Env = { MAP_ROOM: RoomNamespace; CONVEX_SITE_URL: string; PLAINS_SERVER_SECRET: string };

const WebSocketPair = Reflect.get(globalThis, "WebSocketPair") as new () => Record<0 | 1, Socket>;

const JWKS_TTL_MS = 10 * 60_000;
let jwks: { keys: Jwk[]; at: number } | null = null;

const keysFor = async (site: string) => {
  if (jwks && Date.now() - jwks.at < JWKS_TTL_MS) return jwks.keys;
  const res = await fetch(`${site}/.well-known/jwks.json`);
  const body = res.ok ? ((await res.json()) as { keys?: unknown }) : null;
  if (!body || !Array.isArray(body.keys)) throw new Error(`JWKS unavailable (${res.status})`);
  jwks = { keys: body.keys as Jwk[], at: Date.now() };
  return jwks.keys;
};

const signedPost = async <T>(env: Env, path: string, payload: unknown): Promise<T | null> => {
  const body = JSON.stringify(payload);
  const res = await fetch(`${env.CONVEX_SITE_URL}${path}`, { method: "POST", headers: await signedHeaders(env.PLAINS_SERVER_SECRET, body, Date.now()), body });
  return res.ok ? ((await res.json()) as T | null) : null;
};

export class MapRoom {
  private readonly env: Env;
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
      send: (socket, message: ServerMessage) => {
        try {
          socket.send(JSON.stringify(message));
        } catch {
          return;
        }
      },
      close: (socket, reason) => {
        try {
          socket.close(1000, reason);
        } catch {
          return;
        }
      },
      verify: async (token) => verifyConvexToken(token, await keysFor(env.CONVEX_SITE_URL), env.CONVEX_SITE_URL, "convex", Date.now()),
      join: (userId) => signedPost<Joined>(env, "/plains/join", { userId, map }),
      save: (userId, savedMap, claim: Claim) => signedPost<Saved>(env, "/plains/milestone", { userId, map: savedMap, ...claim }),
      seed: () => Math.floor(Math.random() * 2 ** 31),
      wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    });
    return this.room;
  }

  async fetch(request: Request) {
    const where = parseRoomPath(new URL(request.url).pathname);
    if (!where || request.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket to a map room", { status: 426 });
    const room = this.roomFor(where.map);
    const pair = new WebSocketPair();
    const socket = pair[1];
    socket.accept();
    room.open(socket);
    socket.addEventListener("message", (event) => {
      if (typeof event.data === "string") void room.message(socket, event.data);
    });
    socket.addEventListener("close", () => room.closed(socket));
    socket.addEventListener("error", () => room.closed(socket));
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
