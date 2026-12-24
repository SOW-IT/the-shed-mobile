import type { GolfEvent } from "./golfEffects";

export type Bump = "light" | "medium" | "heavy" | "good" | "bad";

const bySpeed = (speed: number, medium: number, heavy: number): Bump => (speed > heavy ? "heavy" : speed > medium ? "medium" : "light");

export const bumpFor = ({ kind, speed }: GolfEvent): Bump | null => {
  if (kind === "cup") return "good";
  if (kind === "splash" || kind === "fell") return "bad";
  if (kind === "hit") return bySpeed(speed, 4.5, 9);
  if (kind === "rail" || kind === "post") return speed > 1.5 ? bySpeed(speed, 4.5, 9) : null;
  if (kind === "land") return speed > 1.6 ? "light" : null;
  return null;
};
