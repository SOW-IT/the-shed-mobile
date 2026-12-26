import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { discardQuestion, isUnsaved } from "./unsaved";

describe("isUnsaved", () => {
  const opened = { name: "Picnic", notes: "", colour: null as string | null, times: ["17:00", "19:00"] };

  it("is quiet when nothing changed, or a change was undone", () => {
    expect(isUnsaved({ ...opened }, opened)).toBe(false);
    expect(isUnsaved({ ...opened, times: ["17:00", "19:00"] }, opened)).toBe(false);
  });

  it("sees a changed word, pick, list or order", () => {
    expect(isUnsaved({ ...opened, name: "Picnics" }, opened)).toBe(true);
    expect(isUnsaved({ ...opened, name: "" }, opened)).toBe(true);
    expect(isUnsaved({ ...opened, colour: "red" }, opened)).toBe(true);
    expect(isUnsaved({ ...opened, times: ["17:00"] }, opened)).toBe(true);
    expect(isUnsaved({ ...opened, times: ["19:00", "17:00"] }, opened)).toBe(true);
  });

  it("ignores spaces around the text, and an empty field that was missing", () => {
    expect(isUnsaved({ ...opened, name: " Picnic ", notes: "  " }, opened)).toBe(false);
    expect(isUnsaved<Record<string, string>>({ campus: "1", year: "" }, { campus: "1" })).toBe(false);
  });

  it("ignores the order a record's fields were filled in", () => {
    expect(isUnsaved<Record<string, string>>({ year: "2", campus: "1" }, { campus: "1", year: "2" })).toBe(false);
  });

  it("tells an unticked box and a zero from an empty field", () => {
    expect(isUnsaved<{ allDay?: boolean }>({ allDay: false }, {})).toBe(true);
    expect(isUnsaved<{ amount?: number }>({ amount: 0 }, {})).toBe(true);
  });
});

describe("discardQuestion", () => {
  const asked = () => {
    const question = discardQuestion();
    const close = vi.fn();
    const goBack = vi.fn();
    question.ask(goBack);
    return { question, close, goBack };
  };

  it("closes and carries on back once, however often Discard is tapped", () => {
    const { question, close, goBack } = asked();
    question.discard(close, { nested: false });
    question.discard(close, { nested: false });
    expect(close).toHaveBeenCalledTimes(1);
    expect(goBack).toHaveBeenCalledTimes(1);
  });

  it("does nothing on a Discard tapped after Keep editing", () => {
    const { question, close, goBack } = asked();
    question.keep();
    question.discard(close, { nested: false });
    expect(close).not.toHaveBeenCalled();
    expect(goBack).not.toHaveBeenCalled();
  });

  it("closes only itself when it's over another pop-up", () => {
    const { question, close, goBack } = asked();
    question.discard(close, { nested: true });
    expect(close).toHaveBeenCalledTimes(1);
    expect(goBack).not.toHaveBeenCalled();
  });
});

const NOTHING_TO_LOSE: Record<string, string> = {
  "components/attendance/MetadataTab.tsx": "a name typed to confirm a delete",
  "components/attendance/SettingsTab.tsx": "a name typed to confirm a delete",
  "components/home/HomeBlocks.tsx": "the message is typed on the page; the pop-up says it was sent",
};

it("every pop-up someone types in says when it holds something unsaved", () => {
  const src = join(__dirname, "../..");
  const silent = readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".tsx") && !/^(world|components\/(games|ui))\//.test(file))
    .filter((file) => {
      const code = readFileSync(join(src, file), "utf8");
      return /<Sheet\b/.test(code) && /<(Field|LabelledField|TextInput)\b/.test(code) && !/unsaved=|useUnsavedInSheet\(/.test(code);
    });
  expect(silent.sort()).toEqual(Object.keys(NOTHING_TO_LOSE).sort());
});
