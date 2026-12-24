import type { GrandArt } from "./grandArt";
import type { Grand } from "./grandPaint";

/**
 * A frame's pictures in the order they are drawn in, those on the ground first, then by their place in `arts`. Each is
 * keyed by its kind and its number among them, so a view passes from one picture to the next of its kind and is never
 * given another image. Only what shows has a view: spares kept hidden for the next cast cost JavaScript 3 to 7 frames a
 * second in a fight, more than making them again.
 */
export const slotter = (arts: readonly GrandArt[]) => {
  const place = new Map(arts.map((art, n) => [art, n]));
  const depthOf = ({ flat, art }: Grand) => (flat ? 0 : arts.length) + (place.get(art) ?? 0);
  return (items: readonly Grand[]): readonly Grand[] => {
    const seen = new Map<number, number>();
    return items
      .map((item) => ({ item, depth: depthOf(item) }))
      .sort((a, b) => a.depth - b.depth)
      .map(({ item, depth }) => {
        const n = seen.get(depth) ?? 0;
        seen.set(depth, n + 1);
        return { ...item, key: `${depth}-${n}` };
      });
  };
};
