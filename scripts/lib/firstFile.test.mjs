// The web export puts every route's imports, and anything two lazily loaded
// files share, into the files every page loads first. The World and The Plains
// went back there unnoticed when a second route loaded them (#933, fixed in
// #1011), and so did three games' rules through the game route's preview-name
// checks. This fails when either happens again.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { importGraph } from "./importGraph.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const graph = importGraph(ROOT);

// Each loads with one lazily loaded file only (named here), never with a route.
const LOADED_LATER = {
  "src/world/plains/PlainsView.tsx": "src/world/worldLoad.ts",
  "src/world/WorldScreen.tsx": "src/world/worldLoad.ts",
  "shared/plains.ts": "src/world/worldLoad.ts",
  "src/lib/games/glider.ts": "src/components/games/gameScreens.ts",
  "src/lib/games/hop.ts": "src/components/games/gameScreens.ts",
  "src/lib/games/runner.ts": "src/components/games/gameScreens.ts",
};

describe("the files every web page loads first", () => {
  test("the graph finds what it must, so a parsing slip can't pass the checks below", () => {
    expect(graph.routes).toContain("src/app/world.tsx");
    expect(graph.fromRoutes).toContain("src/app/games/[game].tsx");
    expect(graph.fromRoutes).toContain("src/lib/games/previewNames.ts");
    expect(graph.imports("src/world/worldLoad.ts")).toEqual(new Set(["src/world/WorldScreen.tsx", "src/world/plains/DarkTestField.tsx"]));
    expect([...graph.lazy.keys()]).toEqual(expect.arrayContaining(["src/world/worldLoad.ts", "src/components/games/gameScreens.ts"]));
    for (const [file, loader] of Object.entries(LOADED_LATER)) expect(graph.lazy.get(loader)).toContain(file);
  });

  test.each(Object.entries(LOADED_LATER))("%s comes only with %s", (file, loader) => {
    expect(graph.fromRoutes).not.toContain(file);
    const loaders = [...graph.lazy].filter(([, files]) => files.has(file)).map(([root]) => root);
    expect(loaders).toEqual([loader]);
  });
});
