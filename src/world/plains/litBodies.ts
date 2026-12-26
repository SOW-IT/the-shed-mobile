import type { ImageSourcePropType } from "react-native";
import type { MoodArt } from "./mapMoods";

/** Every picture of a lit monster: each side it can face, on the ground and in the air, the one it falls in, and last the edges a light can fall on. */
export const picturesOf = ({ standing, flying, dying }: MoodArt): ImageSourcePropType[] => {
  const poses = flying ? [standing, flying] : [standing];
  return [...poses.flatMap(({ sun }) => [sun.left, sun.right]), dying, ...poses.flatMap(({ lit }) => [lit.left, lit.right])];
};

/** Loads each picture once and says which have come. One that can't be had counts as come: it is drawn as it would have been. */
export const pictureLoader = <Picture>(fetchOne: (picture: Picture) => Promise<unknown>) => {
  const asked = new Map<Picture, Promise<void>>();
  const come = new Set<Picture>();
  const load = (picture: Picture) => {
    const before = asked.get(picture);
    if (before) return before;
    const loading = fetchOne(picture)
      .catch(() => undefined)
      .then(() => {
        come.add(picture);
      });
    asked.set(picture, loading);
    return loading;
  };
  return { load, has: (picture: Picture) => come.has(picture) };
};

/** The last picture drawn that had come: the one wanted once it has, else the one before it. */
export const lastCome = <Picture>(wanted: Picture, last: Picture, has: (picture: Picture) => boolean) => (has(wanted) ? wanted : last);

/** The picture to draw: the one wanted, or the last one while the wanted one is still on its way. */
export const drawnBody = <Picture>(wanted: Picture, last: Picture, has: (picture: Picture) => boolean) => (has(last) ? lastCome(wanted, last, has) : wanted);
