import { expect, test } from "vitest";
import hashes from "./arcadeHashes.json";
import { arcadeHashes } from "./arcadeHashes.mjs";

test("arcade paintings match their recipe and files (node scripts/arcade-art.mjs)", () => {
  expect(arcadeHashes()).toEqual(hashes);
});
