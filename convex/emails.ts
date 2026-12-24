import { v, type Infer } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { env } from "./environment";

// Resend takes a few requests a second, and a morning's reminders all go at once. Each wait is stretched up to three
// times, by chance, so the ones turned away don't all come back together.
const RETRY_AFTER_MS = [5_000, 30_000, 120_000, 600_000];

/** A later try of the same email. Resend sends one email per key, so a try whose answer was lost can't send it twice. */
const againValidator = v.object({ tries: v.number(), key: v.string() });
type Again = Infer<typeof againValidator>;

/** Null once Resend has it, or when to try again. Throws when there is no use trying again. */
async function post(
  path: "emails" | "emails/batch",
  payload: unknown,
  apiKey: string,
  { tries, key }: Again = { tries: 0, key: crypto.randomUUID() }
): Promise<{ afterMs: number; again: Again } | null> {
  const response = await fetch(`https://api.resend.com/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    body: JSON.stringify(payload),
  }).catch((error: unknown) => String(error));
  if (typeof response !== "string" && response.ok) return null;
  const problem =
    typeof response === "string" ? `Resend didn't answer: ${response}` : `Resend error ${response.status}: ${await response.text()}`;
  const passing =
    typeof response === "string" ||
    response.status === 429 ||
    response.status >= 500 ||
    problem.includes("concurrent_idempotent_requests");
  if (!passing || tries >= RETRY_AFTER_MS.length) throw new Error(problem);
  console.warn(`${problem}. Trying again.`);
  return { afterMs: RETRY_AFTER_MS[tries] * (1 + 2 * Math.random()), again: { tries: tries + 1, key } };
}

export const send = internalAction({
  args: {
    to: v.string(),
    subject: v.string(),
    body: v.string(),
    replyTo: v.optional(v.string()),
    again: v.optional(againValidator),
  },
  handler: async (ctx, args): Promise<null> => {
    const apiKey = env("RESEND_API_KEY");
    const from = env("RESEND_FROM_EMAIL");
    if (!apiKey || !from) {
      console.warn("RESEND_API_KEY/RESEND_FROM_EMAIL not set; skipping email to", args.to);
      return null;
    }
    const retry = await post(
      "emails",
      {
        from,
        to: [args.to],
        subject: args.subject,
        text: args.body,
        ...(args.replyTo ? { reply_to: args.replyTo } : {}),
      },
      apiKey,
      args.again
    );
    if (retry) await ctx.scheduler.runAfter(retry.afterMs, internal.emails.send, { ...args, again: retry.again });
    return null;
  },
});

export const sendBatch = internalAction({
  args: {
    messages: v.array(v.object({ to: v.string(), subject: v.string(), body: v.string() })),
    replyTo: v.optional(v.string()),
    again: v.optional(againValidator),
  },
  handler: async (ctx, args): Promise<null> => {
    const apiKey = env("RESEND_API_KEY");
    const from = env("RESEND_FROM_EMAIL");
    if (!apiKey || !from) {
      console.warn(
        "RESEND_API_KEY/RESEND_FROM_EMAIL not set; skipping",
        args.messages.length,
        "emails"
      );
      return null;
    }
    const retry = await post(
      "emails/batch",
      args.messages.map((message) => ({
        from,
        to: [message.to],
        subject: message.subject,
        text: message.body,
        ...(args.replyTo ? { reply_to: args.replyTo } : {}),
      })),
      apiKey,
      args.again
    );
    if (retry) await ctx.scheduler.runAfter(retry.afterMs, internal.emails.sendBatch, { ...args, again: retry.again });
    return null;
  },
});
