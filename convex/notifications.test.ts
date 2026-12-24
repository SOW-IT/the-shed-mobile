import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  consumeNotificationDeepLink,
  isAllowedDeepLink,
  threadDeepLinkKey,
} from "../shared/deepLinks";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { designRequestUrl } from "./designRequests";
import { requestUrl } from "./requests";
import { newConvex } from "../test/convexFixture";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("emails.send (Resend action)", () => {
  test("no-ops without API credentials", async () => {
    const t = newConvex();
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("RESEND_FROM_EMAIL", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    const result = await t.action(internal.emails.send, {
      to: "x@sow.org.au",
      subject: "Hi",
      body: "Body",
    });
    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
  });

  test("POSTs to Resend when configured", async () => {
    const t = newConvex();
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("RESEND_FROM_EMAIL", "noreply@sow.org.au");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    await t.action(internal.emails.send, {
      to: "x@sow.org.au",
      subject: "Subject",
      body: "Body",
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers.Authorization).toBe("Bearer re_test");
    const sent = JSON.parse(init.body);
    expect(sent).toMatchObject({
      from: "noreply@sow.org.au",
      to: ["x@sow.org.au"],
      subject: "Subject",
      text: "Body",
    });
  });

  test("throws on a non-ok Resend response so scheduled sends surface as failed", async () => {
    const t = newConvex();
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("RESEND_FROM_EMAIL", "noreply@sow.org.au");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 422,
        text: () => Promise.resolve("bad request"),
      })
    );
    await expect(
      t.action(internal.emails.send, {
        to: "x@sow.org.au",
        subject: "S",
        body: "B",
      })
    ).rejects.toThrow(/Resend error 422/);
  });
});

describe("emails.sendBatch (Resend batch action)", () => {
  const messages = [
    { to: "a@sow.org.au", subject: "S", body: "B1" },
    { to: "b@sow.org.au", subject: "S", body: "B2" },
  ];

  test("no-ops without API credentials", async () => {
    const t = newConvex();
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("RESEND_FROM_EMAIL", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await t.action(internal.emails.sendBatch, { messages });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(
      "RESEND_API_KEY/RESEND_FROM_EMAIL not set; skipping",
      2,
      "emails"
    );
  });

  test("POSTs every email in one request, with the reply-to when given", async () => {
    const t = newConvex();
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("RESEND_FROM_EMAIL", "noreply@sow.org.au");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    await t.action(internal.emails.sendBatch, { messages, replyTo: "ada@sow.org.au" });
    await t.action(internal.emails.sendBatch, { messages: messages.slice(0, 1) });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails/batch");
    expect(JSON.parse(init.body)).toEqual([
      { from: "noreply@sow.org.au", to: ["a@sow.org.au"], subject: "S", text: "B1", reply_to: "ada@sow.org.au" },
      { from: "noreply@sow.org.au", to: ["b@sow.org.au"], subject: "S", text: "B2", reply_to: "ada@sow.org.au" },
    ]);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)[0]).not.toHaveProperty("reply_to");
  });

  test("throws when Resend refuses the batch", async () => {
    const t = newConvex();
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("RESEND_FROM_EMAIL", "noreply@sow.org.au");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 422, text: () => Promise.resolve("invalid to") })
    );
    await expect(t.action(internal.emails.sendBatch, { messages })).rejects.toThrow(
      /Resend error 422: invalid to/
    );
  });
});

describe("push.sendMany (one push to many people)", () => {
  test("pushes to every device of everyone listed, 100 messages a request", async () => {
    const t = newConvex();
    await t.run(async (ctx) => {
      await ctx.db.insert("pushTokens", { email: "a@sow.org.au", token: "ExponentPushToken[a1]" });
      await ctx.db.insert("pushTokens", { email: "a@sow.org.au", token: "ExponentPushToken[a2]" });
      for (let i = 0; i < 100; i++) {
        await ctx.db.insert("pushTokens", { email: "b@sow.org.au", token: `ExponentPushToken[b${i}]` });
      }
    });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: [{ status: "ok" }] }),
    });
    vi.stubGlobal("fetch", fetchMock);
    await t.action(internal.push.sendMany, {
      to: ["a@sow.org.au", "b@sow.org.au", "nobody@sow.org.au"],
      title: "Notice",
      body: "Body",
      url: "/announcements/x",
    });
    const sizes = fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body).length);
    expect(sizes).toEqual([22]);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)[0]).toMatchObject({
      to: "ExponentPushToken[a1]",
      title: "Notice",
      badge: 0,
      data: { url: "/announcements/x" },
    });
  });

  test("each person's badge is their own unread count", async () => {
    const t = newConvex();
    await t.run(async (ctx) => {
      await ctx.db.insert("pushTokens", { email: "a@sow.org.au", token: "ExponentPushToken[a]" });
      await ctx.db.insert("pushTokens", { email: "b@sow.org.au", token: "ExponentPushToken[b]" });
      await ctx.db.insert("notifications", { userEmail: "b@sow.org.au", title: "T", body: "B", read: false });
    });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: [{ status: "ok" }, { status: "ok" }] }),
    });
    vi.stubGlobal("fetch", fetchMock);
    await t.action(internal.push.sendMany, { to: ["a@sow.org.au", "b@sow.org.au"], title: "T", body: "B" });
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(sent.map((m: { to: string; badge: number }) => [m.to, m.badge])).toEqual([
      ["ExponentPushToken[a]", 0],
      ["ExponentPushToken[b]", 1],
    ]);
  });

  test("a batch that fails doesn't stop the next one or its receipt check", async () => {
    vi.useFakeTimers();
    try {
      const t = newConvex();
      const emails: string[] = [];
      await t.run(async (ctx) => {
        for (let i = 0; i < 101; i++) {
          const email = `p${i}@sow.org.au`;
          emails.push(email);
          await ctx.db.insert("pushTokens", { email, token: `ExponentPushToken[${i}]` });
        }
      });
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      const fetchMock = vi
        .fn()
        .mockRejectedValueOnce(new Error("network down"))
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: [{ status: "ok", id: "r-1" }] }),
        })
        .mockResolvedValue({ ok: true, json: () => Promise.resolve({ data: {} }) });
      vi.stubGlobal("fetch", fetchMock);
      await t.action(internal.push.sendMany, { to: emails, title: "T", body: "B" });
      expect(error).toHaveBeenCalledWith("Expo push failed", expect.any(Error));
      expect(fetchMock).toHaveBeenCalledTimes(2);
      const scheduled = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
      expect(scheduled.map((job) => job.args[0])).toEqual([
        { receipts: [{ id: "r-1", token: "ExponentPushToken[100]" }] },
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  test("an unreadable push response is logged and skipped", async () => {
    const t = newConvex();
    await t.run((ctx) => ctx.db.insert("pushTokens", { email: "a@sow.org.au", token: "ExponentPushToken[1]" }));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: () => Promise.reject(new SyntaxError("bad json")) })
    );
    await t.action(internal.push.sendMany, { to: ["a@sow.org.au"], title: "T", body: "B" });
    expect(error).toHaveBeenCalledWith("Expo push failed", expect.any(SyntaxError));
  });

  test("splits more than 100 devices across requests, and sends nothing for nobody", async () => {
    const t = newConvex();
    const emails: string[] = [];
    await t.run(async (ctx) => {
      for (let i = 0; i < 101; i++) {
        const email = `p${i}@sow.org.au`;
        emails.push(email);
        await ctx.db.insert("pushTokens", { email, token: `ExponentPushToken[${i}]` });
      }
    });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: [] }),
    });
    vi.stubGlobal("fetch", fetchMock);
    await t.action(internal.push.sendMany, { to: emails, title: "T", body: "B" });
    expect(fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body).length)).toEqual([100, 1]);
    fetchMock.mockClear();
    await t.action(internal.push.sendMany, { to: [], title: "T", body: "B" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("push.send (Expo push action)", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  const seedToken = (t: ReturnType<typeof convexTest>, email: string, token: string) =>
    t.run((ctx) => ctx.db.insert("pushTokens", { email, token }));

  test("no devices registered -> no fetch", async () => {
    const t = newConvex();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const result = await t.action(internal.push.send, {
      to: "nobody@sow.org.au",
      title: "T",
      body: "B",
    });
    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("sends one message per device and includes the deep-link url", async () => {
    const t = newConvex();
    await seedToken(t, "a@sow.org.au", "ExponentPushToken[1]");
    await seedToken(t, "a@sow.org.au", "ExponentPushToken[2]");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: [{ status: "ok" }, { status: "ok" }] }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await t.action(internal.push.send, {
      to: "a@sow.org.au",
      title: "Title",
      body: "Body",
      url: "/review",
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toHaveLength(2);
    expect(body[0]).toMatchObject({ title: "Title", body: "Body", data: { url: "/review" } });
  });

  test("carries the recipient's unread count as the badge", async () => {
    const t = newConvex();
    await seedToken(t, "a@sow.org.au", "ExponentPushToken[1]");
    await t.run(async (ctx) => {
      for (const read of [false, false, true]) {
        await ctx.db.insert("notifications", {
          userEmail: "a@sow.org.au",
          title: "T",
          body: "B",
          read,
        });
      }
    });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: [{ status: "ok" }] }),
    });
    vi.stubGlobal("fetch", fetchMock);
    await t.action(internal.push.send, { to: "a@sow.org.au", title: "T", body: "B" });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)[0].badge).toBe(2);
  });

  test("omits data when no url is given", async () => {
    const t = newConvex();
    await seedToken(t, "a@sow.org.au", "ExponentPushToken[1]");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: [{ status: "ok" }] }),
    });
    vi.stubGlobal("fetch", fetchMock);
    await t.action(internal.push.send, { to: "a@sow.org.au", title: "T", body: "B" });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body[0].data).toEqual({});
  });

  test("logs and stops on a non-ok push response", async () => {
    const t = newConvex();
    await seedToken(t, "a@sow.org.au", "ExponentPushToken[1]");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        text: () => Promise.resolve("server error"),
      })
    );
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await t.action(internal.push.send, {
      to: "a@sow.org.au",
      title: "T",
      body: "B",
    });
    expect(result).toBeNull();
    expect(error).toHaveBeenCalledWith("Expo push error", 500, "server error");
  });

  test("prunes tokens reported as DeviceNotRegistered, keeps the rest", async () => {
    const t = newConvex();
    await seedToken(t, "a@sow.org.au", "ExponentPushToken[dead]");
    await seedToken(t, "a@sow.org.au", "ExponentPushToken[live]");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            data: [
              { status: "error", details: { error: "DeviceNotRegistered" } },
              { status: "ok" },
            ],
          }),
      })
    );

    await t.action(internal.push.send, { to: "a@sow.org.au", title: "T", body: "B" });

    const remaining = await t.run((ctx) => ctx.db.query("pushTokens").take(10));
    expect(remaining.map((row) => row.token)).toEqual(["ExponentPushToken[live]"]);
  });

  test("a receipt Apple rejects as BadDeviceToken prunes that token; other developer errors don't", async () => {
    const t = newConvex();
    await seedToken(t, "a@sow.org.au", "ExponentPushToken[simulator]");
    await seedToken(t, "a@sow.org.au", "ExponentPushToken[phone]");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            data: {
              "r-sim": {
                status: "error",
                details: { error: "DeveloperError", apns: { reason: "BadDeviceToken", statusCode: 400 } },
              },
              "r-phone": {
                status: "error",
                details: { error: "DeveloperError", apns: { reason: "TopicDisallowed", statusCode: 400 } },
              },
            },
          }),
      })
    );

    await t.action(internal.push.checkReceipts, {
      receipts: [
        { id: "r-sim", token: "ExponentPushToken[simulator]" },
        { id: "r-phone", token: "ExponentPushToken[phone]" },
      ],
    });

    const remaining = await t.run((ctx) => ctx.db.query("pushTokens").take(10));
    expect(remaining.map((row) => row.token)).toEqual(["ExponentPushToken[phone]"]);
  });

  test("missing data array is tolerated (no pruning)", async () => {
    const t = newConvex();
    await seedToken(t, "a@sow.org.au", "ExponentPushToken[1]");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({}) })
    );
    await t.action(internal.push.send, { to: "a@sow.org.au", title: "T", body: "B" });
    const remaining = await t.run((ctx) => ctx.db.query("pushTokens").take(10));
    expect(remaining).toHaveLength(1);
  });

  test("ok tickets schedule a receipt check that prunes DeviceNotRegistered", async () => {
    vi.useFakeTimers();
    try {
      const t = newConvex();
      await seedToken(t, "a@sow.org.au", "ExponentPushToken[dead]");
      await seedToken(t, "a@sow.org.au", "ExponentPushToken[live]");
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              data: [
                { status: "ok", id: "r-dead" },
                { status: "ok", id: "r-live" },
              ],
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              data: {
                "r-dead": { status: "error", details: { error: "DeviceNotRegistered" } },
                "r-live": { status: "ok" },
              },
            }),
        });
      vi.stubGlobal("fetch", fetchMock);

      await t.action(internal.push.send, { to: "a@sow.org.au", title: "T", body: "B" });
      await t.finishAllScheduledFunctions(vi.runAllTimers);

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock.mock.calls[1][0]).toContain("getReceipts");
      expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
        ids: ["r-dead", "r-live"],
      });
      const remaining = await t.run((ctx) => ctx.db.query("pushTokens").take(10));
      expect(remaining.map((row) => row.token)).toEqual(["ExponentPushToken[live]"]);
    } finally {
      vi.useRealTimers();
    }
  });

  test("checkReceipts tolerates a rejected fetch (network error)", async () => {
    const t = newConvex();
    await seedToken(t, "a@sow.org.au", "ExponentPushToken[1]");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ECONNRESET")));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      t.action(internal.push.checkReceipts, {
        receipts: [{ id: "r1", token: "ExponentPushToken[1]" }],
      })
    ).resolves.toBeNull();
    expect(error).toHaveBeenCalledWith("Expo receipts fetch failed", expect.any(Error));
    const remaining = await t.run((ctx) => ctx.db.query("pushTokens").take(10));
    expect(remaining).toHaveLength(1);
  });

  test("checkReceipts tolerates a non-ok response and missing receipts", async () => {
    const t = newConvex();
    await seedToken(t, "a@sow.org.au", "ExponentPushToken[1]");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        text: () => Promise.resolve("boom"),
      })
    );
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await t.action(internal.push.checkReceipts, {
      receipts: [{ id: "r1", token: "ExponentPushToken[1]" }],
    });
    expect(error).toHaveBeenCalledWith("Expo receipts error", 500, "boom");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({ data: {} }) })
    );
    await t.action(internal.push.checkReceipts, {
      receipts: [{ id: "r1", token: "ExponentPushToken[1]" }],
    });
    const remaining = await t.run((ctx) => ctx.db.query("pushTokens").take(10));
    expect(remaining).toHaveLength(1);
  });
});

describe("notification deep-links are followable by the push-tap handler", () => {
  const fakeRequest = {
    _id: "req123" as Id<"requests">,
    requesterEmail: "requester@sow.org.au",
  };

  test("requestUrl shapes (Mine, Review) are allowed", () => {
    expect(isAllowedDeepLink(requestUrl(fakeRequest.requesterEmail, fakeRequest))).toBe(true);
    expect(isAllowedDeepLink(requestUrl("approver@sow.org.au", fakeRequest))).toBe(true);
    expect(
      isAllowedDeepLink(requestUrl("approver@sow.org.au", fakeRequest, { thread: true }))
    ).toBe(true);
  });

  test("static review and attendance-event URLs are allowed", () => {
    expect(isAllowedDeepLink("/?tab=review")).toBe(true);
    expect(isAllowedDeepLink("/attendance/event/evt123")).toBe(true);
  });

  test("design request URLs, including the thread link, are allowed", () => {
    const request = { _id: "dr123" as Id<"designRequests"> };
    expect(isAllowedDeepLink(designRequestUrl(request))).toBe(true);
    expect(isAllowedDeepLink(designRequestUrl(request, { thread: true }))).toBe(true);
  });

  test("rejects payloads outside the known route families", () => {
    expect(isAllowedDeepLink("/reviewevil")).toBe(false);
    expect(isAllowedDeepLink("https://evil.example.com")).toBe(false);
    expect(isAllowedDeepLink("/admin")).toBe(false);
  });
});

describe("threadDeepLinkKey (a thread link opens its thread once)", () => {
  test("is null unless a single request is focused with thread=1", () => {
    expect(threadDeepLinkKey(undefined, "1", undefined)).toBeNull();
    expect(threadDeepLinkKey("", "1", undefined)).toBeNull();
    expect(threadDeepLinkKey("req1", undefined, undefined)).toBeNull();
    expect(threadDeepLinkKey("req1", ["1", "1"], undefined)).toBeNull();
  });

  test("is stable for the same link so a re-mounted card does not reopen it", () => {
    expect(threadDeepLinkKey("req1", "1", undefined)).toBe(
      threadDeepLinkKey("req1", "1", undefined)
    );
  });

  test("changes with the reopen token so a new notification tap opens it again", () => {
    expect(threadDeepLinkKey("req1", "1", "n1:1")).not.toBe(
      threadDeepLinkKey("req1", "1", "n1:2")
    );
    expect(threadDeepLinkKey("req1", "1", "n1:1")).not.toBe(
      threadDeepLinkKey("req2", "1", "n1:1")
    );
  });
});

describe("consumeNotificationDeepLink (push-tap once)", () => {
  const response = (id: string, url: unknown) => ({
    notification: {
      request: {
        identifier: id,
        content: { data: { url } },
      },
    },
  });

  test("returns an allow-listed url once per notification id", () => {
    const handled = new Set<string>();
    expect(consumeNotificationDeepLink(response("n1", "/?tab=review"), handled)).toBe(
      "/?tab=review"
    );
    expect(consumeNotificationDeepLink(response("n1", "/?tab=review"), handled)).toBe(null);
    expect(consumeNotificationDeepLink(response("n2", "/?tab=mine"), handled)).toBe(
      "/?tab=mine"
    );
  });

  test("marks the id handled even when the url is missing or disallowed", () => {
    const handled = new Set<string>();
    expect(consumeNotificationDeepLink(response("bad", "/admin"), handled)).toBe(null);
    expect(handled.has("bad")).toBe(true);
    expect(consumeNotificationDeepLink(response("bad", "/?tab=review"), handled)).toBe(null);
  });

  test("ignores null responses", () => {
    expect(consumeNotificationDeepLink(null, new Set())).toBe(null);
  });
});
