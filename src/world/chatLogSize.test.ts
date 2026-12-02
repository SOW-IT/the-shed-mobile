import { describe, expect, it } from "vitest";
import { lobbyChatLines, logBoxHeight, tableChatLog, worldChatLog } from "./chatLogSize";

describe("the chat log's size", () => {
  it("keeps the phone sizes on phones up to an iPhone 17 Pro", () => {
    for (const [w, h] of [[375, 667], [402, 874]]) {
      expect(worldChatLog(w, h)).toEqual({ lines: 5, maxWidth: 460, text: 1 });
      expect(tableChatLog(w, h).lines).toBe(3);
    }
  });

  it("grows wider and a little bigger on bigger screens, but keeps its five lines (more covered the backyard's coop on a laptop)", () => {
    const web = worldChatLog(1280, 800);
    const huge = worldChatLog(1920, 1080);
    for (const [w, h] of [[440, 956], [1280, 800], [1920, 1080], [1024, 1366], [667, 375]]) expect(worldChatLog(w, h).lines).toBe(5);
    expect(web.maxWidth).toBeGreaterThan(460);
    expect(web.text).toBeGreaterThan(1);
    expect(huge.maxWidth).toBeLessThan(1920 / 2);
  });

  it("gives up lines while the mahjong lobby is open under it, more on a short screen", () => {
    expect(lobbyChatLines(375, 667)).toBe(3);
    expect(lobbyChatLines(402, 874)).toBe(5);
    expect(lobbyChatLines(1920, 1080)).toBeLessThanOrEqual(worldChatLog(1920, 1080).lines);
    for (const [w, h] of [[375, 667], [402, 874], [1280, 800]]) expect(lobbyChatLines(w, h)).toBeLessThanOrEqual(worldChatLog(w, h).lines);
  });

  it("stays shorter at the mahjong table than in the World on a phone or laptop, and only grows there on a tall window", () => {
    for (const [w, h] of [[375, 667], [402, 874], [1280, 800]]) expect(tableChatLog(w, h).lines).toBeLessThan(worldChatLog(w, h).lines);
    expect(tableChatLog(1280, 800).lines).toBe(3);
    expect(tableChatLog(1920, 1080).lines).toBeGreaterThan(3);
    expect(tableChatLog(1280, 800).text).toBeGreaterThan(1);
  });
});

describe("the chat log's box", () => {
  it("is five rows tall with plenty of chat", () => {
    expect(logBoxHeight(Array(25).fill(19), 19, 5)).toBe(95);
  });
  it("is only as tall as its content with fewer than five lines", () => {
    expect(logBoxHeight([19], 19, 5)).toBe(19);
    expect(logBoxHeight([19, 19, 19], 19, 5)).toBe(57);
    expect(logBoxHeight([], 19, 5)).toBe(0);
  });
  it("still fills its rows when an older line wraps (it used to drop to the one newest row)", () => {
    expect(logBoxHeight([95, 19], 19, 5)).toBe(95);
    expect(logBoxHeight([38, 19], 19, 2)).toBe(38);
  });
  it("counts a wrapped line's rows, up to the box's", () => {
    expect(logBoxHeight([57, 19], 19, 5)).toBe(76);
    expect(logBoxHeight([24, 24, 24, 24, 24, 24], 24, 5)).toBe(120);
  });
});
