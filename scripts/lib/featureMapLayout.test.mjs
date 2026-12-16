import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { FEATURE_MAP_URL, featureMapText } from "./featureMapLayout.mjs";

describe("featureMapText", () => {
  test("sorts every list of names, at any depth, one to a line", () => {
    const text = featureMapText({ static: ["scripts/**", "docs/**"], areas: { games: { files: ["src/b.ts", "src/a.ts"], routes: ["/games/z", "/games"] } } });
    expect(text).toBe(
      [
        "{",
        '  "static": [',
        '    "docs/**",',
        '    "scripts/**"',
        "  ],",
        '  "areas": {',
        '    "games": {',
        '      "files": [',
        '        "src/a.ts",',
        '        "src/b.ts"',
        "      ],",
        '      "routes": [',
        '        "/games",',
        '        "/games/z"',
        "      ]",
        "    }",
        "  }",
        "}",
        "",
      ].join("\n"),
    );
  });

  test("keeps the order of keys, and of lists that aren't all names", () => {
    const map = { b: [3, 1, 2], a: [{ z: 1 }, { y: 2 }], c: true };
    expect(Object.keys(JSON.parse(featureMapText(map)))).toEqual(["b", "a", "c"]);
    expect(JSON.parse(featureMapText(map))).toEqual(map);
  });

  test("leaves the map's meaning alone: the same names in every list", () => {
    const map = JSON.parse(readFileSync(FEATURE_MAP_URL, "utf8"));
    const names = (value) => (Array.isArray(value) ? value.flatMap(names) : value !== null && typeof value === "object" ? Object.entries(value).flatMap(([key, item]) => names(item).map((name) => `${key}:${name}`)) : [String(value)]);
    expect(names(JSON.parse(featureMapText(map))).sort()).toEqual(names(map).sort());
  });
});

test("scripts/verify/feature-map.json is laid out one name to a line, sorted (run node scripts/feature-map-tidy.mjs)", () => {
  const text = readFileSync(FEATURE_MAP_URL, "utf8");
  expect(text).toBe(featureMapText(JSON.parse(text)));
});
