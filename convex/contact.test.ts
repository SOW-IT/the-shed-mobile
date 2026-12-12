import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import { newConvex, type T } from "../test/convexFixture";

const EMAIL_A = "alice@example.com";
const EMAIL_B = "bob@example.com";

describe("contact.submit rate limiting", () => {
  let t: T;
  const send = vi.fn<(url: string, options: { body: string }) => Promise<Response>>();

  beforeEach(() => {
    vi.stubEnv("RESEND_API_KEY", "test-key");
    vi.stubEnv("RESEND_FROM_EMAIL", "sow@test.com");
    send.mockReset().mockImplementation(() => Promise.resolve(new Response("{}")));
    vi.stubGlobal("fetch", send);
    vi.useFakeTimers();
    t = newConvex();
  });

  // A submission schedules its two emails. Left running, they reached the real Resend and logged its refusal after the
  // file had closed, which failed the whole run with every test passing (run 48942666479, 12 Dec 2026).
  afterEach(async () => {
    try {
      await t.finishAllScheduledFunctions(vi.runAllTimers);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });

  test("accepts a valid public contact message", async () => {
    const res = await t.mutation(api.contact.submit, {
      email: EMAIL_A,
      message: "Hello from SOW",
    });
    expect(res).toBeNull();
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const emails = send.mock.calls.map(([url, { body }]) => ({ url, to: (JSON.parse(body) as { to: string[] }).to }));
    expect(emails).toHaveLength(2);
    expect(emails.every(({ url }) => url === "https://api.resend.com/emails")).toBe(true);
    expect(emails.flatMap(({ to }) => to)).toContain(EMAIL_A);
  });

  test("rejects invalid emails", async () => {
    await expect(
      t.mutation(api.contact.submit, {
        email: "not-an-email",
        message: "Hi",
      })
    ).rejects.toThrow("valid email address");
  });

  test("rejects short/long messages", async () => {
    await expect(
      t.mutation(api.contact.submit, { email: EMAIL_A, message: "x" })
    ).rejects.toThrow("message");

    await expect(
      t.mutation(api.contact.submit, {
        email: EMAIL_A,
        message: "x".repeat(5001),
      })
    ).rejects.toThrow("shorten it");
  });

  test("blocks a fourth submission in the same hour", async () => {
    for (const idx of [0, 1, 2]) {
      await t.mutation(api.contact.submit, {
        email: EMAIL_B,
        message: `msg ${idx}`,
      });
    }

    await expect(
      t.mutation(api.contact.submit, {
        email: EMAIL_B,
        message: "spam",
      })
    ).rejects.toThrow("wait an hour");
  });

  test("rate limit is per-email, not global", async () => {
    for (const idx of [0, 1, 2]) {
      await t.mutation(api.contact.submit, {
        email: EMAIL_A,
        message: `msg ${idx}`,
      });
    }

    const res = await t.mutation(api.contact.submit, {
      email: EMAIL_B,
      message: "different sender",
    });

    expect(res).toBeNull();
  });

  test("global cap blocks a flood even when every sender address is different", async () => {
    await t.run(async (ctx) => {
      const now = Date.now();
      for (let i = 0; i < 30; i++) {
        await ctx.db.insert("contactRateLimit", {
          fromEmail: `abuser${i}@example.com`,
          submittedAt: now - i * 1000,
        });
      }
    });
    await expect(
      t.mutation(api.contact.submit, {
        email: "abuser-next@example.com",
        message: "yet another",
      })
    ).rejects.toThrow(/a lot of messages/);
  });

  test("stale rate-limit rows are pruned on submit", async () => {
    await t.run(async (ctx) => {
      await ctx.db.insert("contactRateLimit", {
        fromEmail: "old@example.com",
        submittedAt: Date.now() - 2 * 60 * 60 * 1000,
      });
    });
    await t.mutation(api.contact.submit, {
      email: EMAIL_A,
      message: "fresh message",
    });
    const rows = await t.run((ctx) => ctx.db.query("contactRateLimit").take(10));
    expect(rows.map((r) => r.fromEmail)).toEqual([EMAIL_A]);
  });
});
