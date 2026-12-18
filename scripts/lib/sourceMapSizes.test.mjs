import { describe, expect, test } from "vitest";
import { bytesBySource, decodeSegment, packageOf } from "./sourceMapSizes.mjs";

describe("decodeSegment", () => {
  test("reads Base64 VLQ numbers, signs and continuation digits", () => {
    expect(decodeSegment("AAAA")).toEqual([0, 0, 0, 0]);
    expect(decodeSegment("GCAD")).toEqual([3, 1, 0, -1]);
    // 16 needs a continuation digit: 32 = "gB".
    expect(decodeSegment("gB")).toEqual([16]);
  });

  test("refuses what isn't a whole segment", () => {
    expect(() => decodeSegment("A*")).toThrow("not Base64 VLQ");
    expect(() => decodeSegment("g")).toThrow("mid-number");
  });
});

describe("bytesBySource", () => {
  const sources = ["/src/a.ts", "/node_modules/@scope/pkg/b.js"];

  test("gives each mapping the bytes up to the next one or the line's end", () => {
    // Line 0: a.ts from column 0, pkg from 3. Line 1: a.ts from 1, after a byte of no source.
    const map = { version: 3, sources, mappings: "AAAA,GCAA;CDAA" };
    const sizes = bytesBySource("abcdef\nxyz", map);
    expect(Object.fromEntries(sizes)).toEqual({ "/src/a.ts": 5, "/node_modules/@scope/pkg/b.js": 3, "(no source)": 1 });
  });

  test("adds up an indexed map's sections at their offsets", () => {
    const map = {
      version: 3,
      sections: [
        { offset: { line: 0, column: 0 }, map: { version: 3, sources: [sources[0]], mappings: "AAAA" } },
        { offset: { line: 1, column: 0 }, map: { version: 3, sources: [sources[1]], mappings: "AAAA" } },
      ],
    };
    const sizes = bytesBySource("abcdef\nxyz", map);
    expect(Object.fromEntries(sizes)).toEqual({ "/src/a.ts": 6, "/node_modules/@scope/pkg/b.js": 3 });
  });

  test("counts code no mapping covers as having no source", () => {
    expect(Object.fromEntries(bytesBySource("abc", { version: 3, sources: [], mappings: "" }))).toEqual({ "(no source)": 3 });
  });
});

describe("packageOf", () => {
  test("groups by npm package and keeps the app's own files", () => {
    expect(packageOf("/node_modules/react-native-reanimated/lib/x.js")).toBe("react-native-reanimated");
    expect(packageOf("../../node_modules/@expo/vector-icons/build/I.js")).toBe("@expo/vector-icons");
    expect(packageOf("/src/world/Person.tsx")).toBe("src/world/Person.tsx");
    expect(packageOf("../../shared/plains.ts")).toBe("shared/plains.ts");
  });
});
