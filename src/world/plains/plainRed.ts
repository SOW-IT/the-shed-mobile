import type { MonsterKind } from "@shared/plains";

/** The birds' attacks are marked in plain red, with none of the outlines of `warned` (Daniel, 23 and 24 Dec 2026: "I just want the red circle", and for the hawk "the line with the arrows"). */
const BIRDS: readonly MonsterKind[] = ["eagle", "hawk", "vulture"];
export const inPlainRed = (kind: MonsterKind) => BIRDS.includes(kind);
export const birdsStandOut = ({ dusk, boldBirds = false }: { dusk: boolean; boldBirds?: boolean }) => dusk || boldBirds;
