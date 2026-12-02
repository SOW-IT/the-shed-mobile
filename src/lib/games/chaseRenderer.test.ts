import { describe, expect, it } from "vitest";
import { chaseStageKind, SKIA_BY_DEFAULT } from "./chaseRenderer";

describe("chaseStageKind", () => {
  it("draws with views by default, even where the build has Skia", () => {
    expect(SKIA_BY_DEFAULT).toBe(false);
    expect(chaseStageKind(undefined, true)).toBe("views");
    expect(chaseStageKind(undefined, false)).toBe("views");
  });

  it("draws with Skia only when asked for and the build has it", () => {
    expect(chaseStageKind("skia", true)).toBe("skia");
    expect(chaseStageKind("skia", false)).toBe("views");
  });

  it("draws with views when asked for", () => {
    expect(chaseStageKind("views", true)).toBe("views");
  });
});
