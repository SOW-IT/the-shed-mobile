import type { GolfEvent } from "./golfEffects";

export type Bump = "light" | "medium" | "heavy" | "good" | "bad";

const bySpeed = (speed: number): Bump => (speed > 9 ? "heavy" : speed > 4.5 ? "medium" : "light");

export const bumpFor = ({ kind, speed }: GolfEvent): Bump | null => {
  if (kind === "cup") return "good";
  if (kind === "splash" || kind === "fell") return "bad";
  if (kind === "hit") return bySpeed(speed);
  if (kind === "rail" || kind === "post") return speed > 1.5 ? bySpeed(speed) : null;
  if (kind === "land") return speed > 1.6 ? "light" : null;
  return null;
};
