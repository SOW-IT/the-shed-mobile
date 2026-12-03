import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { env } from "./environment";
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

const spoilsOf = (spoils: unknown) => {
  if (typeof spoils !== "object" || spoils === null) return null;
  const counts: Record<string, number> = {};
  for (const [id, count] of Object.entries(spoils)) {
    if (!isCount(count)) return null;
    counts[id] = count;
  }
  return counts;
};

export const join = httpAction(async (ctx, req) => {
  const body = await signedBody(req);
  if (!body) return json({ error: "unsigned" }, 401);
  const { userId, map } = body;
  if (typeof userId !== "string" || typeof map !== "string") return json({ error: "bad request" }, 400);
  return json(await ctx.runQuery(internal.plains.joinFor, { userId, map }));
});

export const admit = httpAction(async (ctx, req) => {
  const body = await signedBody(req);
  if (!body) return json({ error: "unsigned" }, 401);
  const { userId, map } = body;
  if (typeof userId !== "string" || typeof map !== "string") return json({ error: "bad request" }, 400);
  return json(await ctx.runMutation(internal.plains.admitFor, { userId, map }));
});

export const milestone = httpAction(async (ctx, req) => {
  const body = await signedBody(req);
  if (!body) return json({ error: "unsigned" }, 401);
  const { userId, map, visit, batch, exp, kills, died, fled, hp } = body;
  const spoils = spoilsOf(body.spoils);
  const gear = body.gear === undefined ? {} : spoilsOf(body.gear);
  const potions = body.potions === undefined ? {} : spoilsOf(body.potions);
  const killsBy = body.killsBy === undefined ? undefined : spoilsOf(body.killsBy);
  if (typeof userId !== "string" || typeof map !== "string" || !isCount(batch) || !isCount(exp) || !isCount(kills) || typeof died !== "boolean" || !spoils || !gear || !potions || killsBy === null || (hp !== undefined && !isCount(hp)) || (visit !== undefined && !isCount(visit))) {
    return json({ error: "bad request" }, 400);
  }
  return json(await ctx.runMutation(internal.plains.saveFor, { userId, map, ...(visit === undefined ? {} : { visit }), batch, exp, kills, ...(killsBy ? { killsBy } : {}), spoils, ...(Object.keys(gear).length > 0 ? { gear } : {}),
      ...(Object.keys(potions).length > 0 ? { potions } : {}),
      ...(hp === undefined ? {} : { hp }),
      died, fled: fled === true }));
});
