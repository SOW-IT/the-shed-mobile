import type { PlainsCamera } from "./plainsCamera";

export const BODY_REACH = 0.7;

export const bodyGap = (cam: Pick<PlainsCamera, "project" | "k">, at: { x: number; z: number }, x: number, y: number) => {
  const foot = cam.project([at.x, 0, at.z]);
  return Math.hypot(foot.x - x, foot.y - 0.75 * cam.k - y);
};

export const onBody = (cam: Pick<PlainsCamera, "project" | "k">, at: { x: number; z: number }, x: number, y: number) => bodyGap(cam, at, x, y) < BODY_REACH * cam.k;

type Hits<Sign> = {
  sign: Sign | null;
  fighter: { id: string; tagged: boolean } | null;
  monster: number | null;
  me: boolean;
  onStickSide: boolean;
  locked: boolean;
};

type FieldTap<Sign> = { quests: Sign } | { fighter: string } | { lock: number | null } | { mine: true } | null;

export const fieldTap = <Sign>({ sign, fighter, monster, me, onStickSide, locked }: Hits<Sign>): FieldTap<Sign> => {
  if (sign !== null) return { quests: sign };
  if (fighter?.tagged) return { fighter: fighter.id };
  if (monster !== null) return { lock: monster };
  if (fighter) return { fighter: fighter.id };
  if (me) return { mine: true };
  return !onStickSide && locked ? { lock: null } : null;
};

const OWN_CARD_KEY = "c";

type Modifiers = { metaKey: boolean; ctrlKey: boolean; altKey: boolean };

export const unmodified = (held: Modifiers) => !held.metaKey && !held.ctrlKey && !held.altKey;

export const opensOwnCard = (key: string, held: Modifiers) => key === OWN_CARD_KEY && unmodified(held);

export const toggledOwnCard = (open: string | null, mine: string | null) => (open !== null && open === mine ? null : mine);
