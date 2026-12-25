import type { ImageSourcePropType } from "react-native";
import type { MoodArt } from "./mapMoods";

/** Every picture of a lit monster's body: each side it can face, on the ground and in the air, and the one it falls in. */
export const bodiesOf = ({ standing, flying, dying }: MoodArt): ImageSourcePropType[] => [...[standing, flying].flatMap((pose) => (pose ? [pose.sun.left, pose.sun.right] : [])), dying];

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

/** The picture to draw: the one wanted, or the last one while the wanted one is still on its way. */
export const drawnBody = <Picture>(wanted: Picture, last: Picture, has: (picture: Picture) => boolean) => (!has(wanted) && has(last) ? last : wanted);
