import { existsSync, mkdirSync, readdirSync, renameSync } from "node:fs";
import { dirname, join, sep } from "node:path";

export const SHOTS_FOLDER = "verify-shots";

const shotsIn = (root) => {
  if (!existsSync(root)) return [];
  return readdirSync(root, { recursive: true })
    .map(String)
    .filter((entry) => entry.endsWith(".png"))
    .flatMap((entry) => {
      const parts = entry.split(sep);
      const at = parts.lastIndexOf(SHOTS_FOLDER);
      return at === -1 ? [] : [{ path: join(root, entry), name: parts.slice(at + 1).join("/") }];
    });
};

export const findShot = (root, name) => shotsIn(root).find((shot) => shot.name === name)?.path ?? null;

export const collectShots = (root, dest) => {
  const shots = shotsIn(root);
  for (const { path, name } of shots) {
    const target = join(dest, name);
    mkdirSync(dirname(target), { recursive: true });
    renameSync(path, target);
  }
  return shots.map(({ name }) => name);
};
