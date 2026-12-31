import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { env } from "./environment";
import { combatOf } from "../shared/plainsCombat";
import { SIGNATURE_HEADER, SIGNED_AT_HEADER, verifyBody } from "../shared/plainsSignature";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const signedBody = async (req: Request): Promise<Record<string, unknown> | null> => {
  const text = await req.text();
  const secret = env("PLAINS_SERVER_SECRET") ?? "";
  if (!(await verifyBody(secret, text, req.headers.get(SIGNED_AT_HEADER), req.headers.get(SIGNATURE_HEADER), Date.now()))) return null;
  try {
    const body: unknown = JSON.parse(text);
    return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

const isCount = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;

/** Each kind's kill times, or null when the body's are malformed. */
const killTimesOf = (times: unknown) => {
  if (typeof times !== "object" || times === null) return null;
  const counted: Record<string, number[]> = {};
  for (const [kind, list] of Object.entries(times)) {
    if (!Array.isArray(list) || !list.every(isCount)) return null;
    counted[kind] = list;
  }
  return counted;
};

const spoilsOf = (spoils: unknown) => {
  if (typeof spoils !== "object" || spoils === null) return null;
  const counts: Record<string, number> = {};
  for (const [id, count] of Object.entries(spoils)) {
    if (!isCount(count)) return null;
    counts[id] = count;
  }
  return counts;
};

type HttpCtx = Parameters<Parameters<typeof httpAction>[0]>[0];

/** A signed room request about one person in one map: the signature and the body are checked in one place for both. */
const personInMap = (answer: (ctx: HttpCtx, asked: { userId: string; map: string }) => Promise<unknown>) =>
  httpAction(async (ctx, req) => {
    const body = await signedBody(req);
    if (!body) return json({ error: "unsigned" }, 401);
    const { userId, map } = body;
    if (typeof userId !== "string" || typeof map !== "string") return json({ error: "bad request" }, 400);
    return json(await answer(ctx, { userId, map }));
  });

/** Older rooms' join: reads the profile and starts no visit. */
export const join = personInMap((ctx, asked) => ctx.runQuery(internal.plains.joinFor, asked));

/** Admission: reads the profile and starts a new visit (ADR 0025). */
export const admit = personInMap((ctx, asked) => ctx.runMutation(internal.plains.admitFor, asked));

export const milestone = httpAction(async (ctx, req) => {
  const body = await signedBody(req);
  if (!body) return json({ error: "unsigned" }, 401);
  const { userId, map, visit, batch, exp, kills, died, fled, hp, party, run } = body;
  const combat = body.combat === undefined ? undefined : combatOf(body.combat, Date.now());
  const spoils = spoilsOf(body.spoils);
  const gear = body.gear === undefined ? {} : spoilsOf(body.gear);
  const potions = body.potions === undefined ? {} : spoilsOf(body.potions);
  const killsBy = body.killsBy === undefined ? undefined : spoilsOf(body.killsBy);
  const killedAt = body.killedAt === undefined ? undefined : killTimesOf(body.killedAt);
  const unseen = Array.isArray(body.unseen) && body.unseen.every((kind: unknown) => typeof kind === "string") ? (body.unseen as string[]) : undefined;
  if (typeof userId !== "string" || typeof map !== "string" || !isCount(batch) || !isCount(exp) || !isCount(kills) || typeof died !== "boolean" || !spoils || !gear || !potions || killsBy === null || killedAt === null || (hp !== undefined && !isCount(hp)) || (visit !== undefined && !isCount(visit)) || (party !== undefined && !isCount(party)) || (run !== undefined && typeof run !== "string")) {
    return json({ error: "bad request" }, 400);
  }
  return json(await ctx.runMutation(internal.plains.saveFor, { userId, map, ...(visit === undefined ? {} : { visit }), batch, exp, kills, ...(killsBy ? { killsBy } : {}), ...(killedAt ? { killedAt } : {}), ...(unseen && unseen.length > 0 ? { unseen } : {}), spoils, ...(Object.keys(gear).length > 0 ? { gear } : {}),
      ...(Object.keys(potions).length > 0 ? { potions } : {}),
      ...(hp === undefined ? {} : { hp }),
      ...(party === undefined ? {} : { party }),
      ...(run === undefined ? {} : { run }),
      ...(combat === undefined ? {} : { combat }),
      died, fled: fled === true }));
});

export const claim = httpAction(async (ctx, req) => {
  const body = await signedBody(req);
  if (!body) return json({ error: "unsigned" }, 401);
  const { userId, map, quest } = body;
  if (typeof userId !== "string" || typeof map !== "string" || typeof quest !== "string") return json({ error: "bad request" }, 400);
  return json(await ctx.runMutation(internal.plains.claimQuestFor, { userId, map, quest }));
});

export const party = httpAction(async (ctx, req) => {
  const body = await signedBody(req);
  if (!body) return json({ error: "unsigned" }, 401);
  if (body.op === "of" && typeof body.userId === "string") return json({ party: await ctx.runQuery(internal.plainsParty.partyFor, { userId: body.userId }) });
  if (body.op === "join" && typeof body.host === "string" && typeof body.guest === "string") return json(await ctx.runMutation(internal.plainsParty.joinParty, { host: body.host, guest: body.guest }));
  return json({ error: "bad request" }, 400);
});
