import { describe, expect, test } from "vitest";
import { classNpcMark, classNpcStatus, JOB_IDS } from "../../../shared/plainsJobs";

describe("class NPC mark logic", () => {
  test("below level 10 shows no mark on any NPC", () => {
    for (const job of JOB_IDS) {
      expect(classNpcStatus(null, job)).toBe("too-low");
      expect(classNpcMark(null, job)).toBeNull();
      expect(classNpcStatus({ level: 9 }, job)).toBe("too-low");
      expect(classNpcMark({ level: 9 }, job)).toBeNull();
    }
  });

  test("level 10+ with no class shows gold exclamation on all four NPCs before accepting", () => {
    for (const job of JOB_IDS) {
      expect(classNpcStatus({ level: 10 }, job)).toBe("offer");
      expect(classNpcMark({ level: 10 }, job)).toBe("gold");
    }
  });

  test("accepting at some NPCs turns those grey while unaccepted stay gold", () => {
    const profile = { level: 10, classQuest: { accepted: { archer: 1000, warrior: 2000 } } };
    expect(classNpcMark(profile, "archer")).toBe("grey");
    expect(classNpcMark(profile, "warrior")).toBe("grey");
    expect(classNpcMark(profile, "rogue")).toBe("gold");
    expect(classNpcMark(profile, "mage")).toBe("gold");
  });

  test("kill before accepting does not turn an NPC ready; kill after accepting turns every accepted NPC to ready", () => {
    const killedMid = { level: 10, classQuest: { accepted: { archer: 1000, warrior: 3000 }, killedAt: 2000 } };
    expect(classNpcStatus(killedMid, "archer")).toBe("ready");
    expect(classNpcMark(killedMid, "archer")).toBe("ready");
    expect(classNpcStatus(killedMid, "warrior")).toBe("accepted");
    expect(classNpcMark(killedMid, "warrior")).toBe("grey");
    expect(classNpcStatus(killedMid, "mage")).toBe("offer");
    expect(classNpcMark(killedMid, "mage")).toBe("gold");

    const killedAfterAll = { level: 10, classQuest: { accepted: { archer: 1000, warrior: 3000 }, killedAt: 4000 } };
    expect(classNpcMark(killedAfterAll, "archer")).toBe("ready");
    expect(classNpcMark(killedAfterAll, "warrior")).toBe("ready");
    expect(classNpcMark(killedAfterAll, "rogue")).toBe("gold");
  });

  test("having a class clears all NPC marks", () => {
    const profile = { level: 12, job: "mage" as const, classQuest: { doneAt: 5000 } };
    for (const job of JOB_IDS) {
      expect(classNpcStatus(profile, job)).toBe("has-class");
      expect(classNpcMark(profile, job)).toBeNull();
    }
  });

  test("after a class reset, quest stays done and all four NPCs show ready straight away", () => {
    const afterReset = { level: 12, classQuest: { killedAt: 4000, doneAt: 5000 } };
    for (const job of JOB_IDS) {
      expect(classNpcStatus(afterReset, job)).toBe("ready");
      expect(classNpcMark(afterReset, job)).toBe("ready");
    }
  });
});
