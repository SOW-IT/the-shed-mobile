import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "./_generated/api";
import { newConvex } from "../test/convexFixture";

const MESSAGE = { to: "rachel@sow.org.au", subject: "Hello", body: "There" };

type Sent = { url: string; key: string | null; body: unknown };

/** Resend, answering each try with the next of `answers` ("down" is no answer at all), then 200. */
const resend = (...answers: (number | "down")[]) => {
  const sent: Sent[] = [];
  vi.stubGlobal("fetch", async (url: string, init: { headers: HeadersInit; body: string }) => {
    sent.push({ url, key: new Headers(init.headers).get("Idempotency-Key"), body: JSON.parse(init.body) });
    const answer = answers.shift() ?? 200;
    if (answer === "down") throw new TypeError("fetch failed");
    return new Response("{}", { status: answer });
  });
  return sent;
};

describe("sending an email", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv("RESEND_API_KEY", "test");
    vi.stubEnv("RESEND_FROM_EMAIL", "shed@example.com");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  test("sends once when it goes through", async () => {
    const sent = resend();
    const t = newConvex();
    await t.action(internal.emails.send, MESSAGE);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(sent.map((s) => s.body)).toEqual([
      { from: "shed@example.com", to: ["rachel@sow.org.au"], subject: "Hello", text: "There" },
    ]);
  });

  test.each([[429], [500], [503], ["down" as const]])("tries again after %s, with the same key so it can't arrive twice", async (answer) => {
    const sent = resend(answer, answer);
    const t = newConvex();
    await t.action(internal.emails.send, { ...MESSAGE, replyTo: "henry@sow.org.au" });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(sent).toHaveLength(3);
    expect(sent[0].key).toBeTruthy();
    expect(sent[1]).toEqual(sent[0]);
    expect(sent[2]).toEqual(sent[0]);
  });

  test("a batch is tried again whole", async () => {
    const sent = resend(429);
    const t = newConvex();
    await t.action(internal.emails.sendBatch, { messages: [MESSAGE, { ...MESSAGE, to: "henry@sow.org.au" }] });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual(sent[0]);
    expect(sent[0].body).toHaveLength(2);
  });

  test("two emails never share a key", async () => {
    const sent = resend();
    const t = newConvex();
    await t.action(internal.emails.send, MESSAGE);
    await t.action(internal.emails.send, MESSAGE);
    expect(new Set(sent.map((s) => s.key)).size).toBe(2);
  });

  test("an email Resend refuses is an error at once, not a retry", async () => {
    const sent = resend(422);
    const t = newConvex();
    await expect(t.action(internal.emails.send, MESSAGE)).rejects.toThrow("Resend error 422");
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(sent).toHaveLength(1);
  });

  test("gives up with an error after the last try", async () => {
    const sent = resend(429, 429);
    const t = newConvex();
    await expect(t.action(internal.emails.send, { ...MESSAGE, again: { tries: 4, key: "k" } })).rejects.toThrow("Resend error 429");
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(sent).toHaveLength(1);
  });
});
