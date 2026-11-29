import { describe, expect, test, vi } from "vitest";
import { MESSAGE_LIMIT, STATUS, chatCard, clip, link, postToChat, text, textOnly, webhookUrl } from "./chatCards.mjs";

const WEBHOOK = "https://chat.googleapis.com/v1/spaces/AAA/messages?key=k&token=t";

const card = (overrides = {}) =>
  chatCard({
    id: "test",
    version: "2.14.20",
    subtitle: "Test",
    status: "success",
    label: "Done",
    thread: "release-2.14.20",
    ...overrides,
  });

const response = (status, body = {}) => ({ ok: status < 300, status, json: async () => body });

describe("text helpers", () => {
  test("escapes Chat's HTML and squashes whitespace", () => {
    expect(text('a <b> & "c"\n\n d')).toBe("a &lt;b&gt; &amp; &quot;c&quot; d");
  });

  test("clips long text", () => {
    expect(clip("abcdef", 4)).toBe("abc…");
    expect(clip(undefined)).toBe("");
  });

  test("links only when there's a url", () => {
    expect(link("https://x?a=1&b=2", "<x>")).toBe('<a href="https://x?a=1&amp;b=2">&lt;x&gt;</a>');
    expect(link("", "plain")).toBe("plain");
  });
});

describe("chatCard", () => {
  test("puts the version in the header and the status first", () => {
    const { message } = card({ detail: "all good" });
    const { header, sections } = message.cardsV2[0].card;
    expect(header).toMatchObject({ title: "The SHED 2.14.20", subtitle: "Test", imageUrl: STATUS.success.icon });
    expect(sections[0].widgets[0].decoratedText.text).toBe('<font color="#188038"><b>Done</b></font> · all good');
    expect(message.fallbackText).toBe("✅ The SHED 2.14.20 Done: all good");
    expect(message.text).toBeUndefined();
  });

  test("names just the app without a version", () => {
    expect(card({ version: undefined }).message.cardsV2[0].card.header.title).toBe("The SHED");
  });

  test("refuses an unknown status", () => {
    expect(() => card({ status: "great" })).toThrow("Unknown Chat card status");
  });

  test("drops empty facts and buttons without a url", () => {
    const { message } = card({
      facts: [null, { label: "Empty", value: "" }, { label: "Kept", value: "x", bottom: "under", url: "https://k" }],
      buttons: [{ text: "Run", url: "https://r" }, { text: "Nowhere", url: "" }],
    });
    const [main, buttons] = message.cardsV2[0].card.sections;
    expect(main.widgets).toHaveLength(2);
    expect(main.widgets[1].decoratedText).toEqual({
      topLabel: "Kept",
      text: "x",
      bottomLabel: "under",
      wrapText: true,
      onClick: { openLink: { url: "https://k" } },
    });
    expect(buttons.widgets[0].buttonList.buttons.map((button) => button.text)).toEqual(["Run"]);
  });

  test("leaves out the button section when no button has a url", () => {
    expect(card({ buttons: [{ text: "x" }] }).message.cardsV2[0].card.sections).toHaveLength(1);
  });

  test("collapses a long list after three rows and caps it", () => {
    const items = Array.from({ length: 20 }, (_, i) => `item ${i}`);
    const section = card({ list: { label: "Things", items } }).message.cardsV2[0].card.sections[1];
    expect(section).toMatchObject({ header: "Things", collapsible: true, uncollapsibleWidgetsCount: 3 });
    expect(section.widgets).toHaveLength(16);
    expect(section.widgets.at(-1).decoratedText.text).toBe("<i>and 5 more</i>");
  });

  test("shows a short list open", () => {
    const section = card({ list: { label: "Things", items: ["a", "b"] } }).message.cardsV2[0].card.sections[1];
    expect(section.collapsible).toBeUndefined();
  });

  test.each([
    ["success", "release-2.14.20"],
    ["info", "release-2.14.20"],
    ["warning", undefined],
    ["failure", undefined],
  ])("a %s post goes to thread %s", (status, threadKey) => {
    expect(card({ status }).threadKey).toBe(threadKey);
  });

  test("falls back to text when a card would be too big", () => {
    const facts = Array.from({ length: 200 }, (_, i) => ({ label: `Row ${i}`, value: "x".repeat(300) }));
    const { message } = card({ facts });
    expect(message).toEqual({ text: "✅ The SHED 2.14.20 Done" });
    expect(JSON.stringify(message).length).toBeLessThan(MESSAGE_LIMIT);
  });
});

describe("webhookUrl", () => {
  test("adds the thread to the webhook's own query", () => {
    const url = new URL(webhookUrl(WEBHOOK, "release-2.14.20"));
    expect(Object.fromEntries(url.searchParams)).toEqual({
      key: "k",
      token: "t",
      threadKey: "release-2.14.20",
      messageReplyOption: "REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD",
    });
  });

  test("leaves a post without a thread alone", () => {
    expect(webhookUrl(WEBHOOK)).toBe(WEBHOOK);
  });
});

describe("postToChat", () => {
  const post = card();

  test("posts the card to the release thread", async () => {
    const fetchImpl = vi.fn(async () => response(200));
    expect(await postToChat({ post, url: ` ${WEBHOOK}\n`, fetchImpl, log: vi.fn() })).toBe("cards");
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toContain("threadKey=release-2.14.20");
    expect(JSON.parse(init.body)).toEqual(post.message);
  });

  test("sends the text when Chat refuses the card, without printing the webhook", async () => {
    const log = vi.fn();
    const fetchImpl = vi.fn(async () => response(200));
    fetchImpl.mockResolvedValueOnce(response(400, { error: { message: "Invalid card" } }));
    expect(await postToChat({ post, url: WEBHOOK, fetchImpl, log, what: "the test" })).toBe("text");
    expect(JSON.parse(fetchImpl.mock.calls[1][1].body)).toEqual(textOnly(post.message));
    expect(log.mock.calls.flat().join("\n")).toContain("HTTP 400 Invalid card");
    expect(log.mock.calls.flat().join("\n")).not.toContain("token=t");
  });

  test("gives up when the text is refused too", async () => {
    const log = vi.fn();
    const fetchImpl = vi.fn(async () => ({ ok: false, status: 400, json: async () => Promise.reject(new Error("no body")) }));
    expect(await postToChat({ post, url: WEBHOOK, fetchImpl, log })).toBe("failed");
    expect(log.mock.calls.at(-1)[0]).toContain("Couldn't post the message to Google Chat: HTTP 400");
  });

  test.each([429, 503])("doesn't retry as text after HTTP %i", async (status) => {
    const fetchImpl = vi.fn(async () => response(status));
    expect(await postToChat({ post, url: WEBHOOK, fetchImpl, log: vi.fn() })).toBe("failed");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  test("reports a network error", async () => {
    const log = vi.fn();
    const fetchImpl = vi.fn(async () => {
      throw new Error("offline");
    });
    expect(await postToChat({ post, url: WEBHOOK, fetchImpl, log })).toBe("failed");
    expect(log.mock.calls[0][0]).toContain("offline");
  });

  test("skips without a webhook", async () => {
    const fetchImpl = vi.fn();
    expect(await postToChat({ post, url: "", fetchImpl, log: vi.fn() })).toBe("skipped");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test("prints instead of posting on a dry run", async () => {
    const log = vi.fn();
    const fetchImpl = vi.fn();
    expect(await postToChat({ post, url: WEBHOOK, dryRun: true, fetchImpl, log })).toBe("printed");
    expect(JSON.parse(log.mock.calls[0][0])).toEqual({ threadKey: "release-2.14.20", message: post.message });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
