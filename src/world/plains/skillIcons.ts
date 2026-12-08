import type Ionicons from "@expo/vector-icons/Ionicons";
import type { CastSkill } from "@shared/plainsJobs";

export const SKILL_ICONS: Record<CastSkill, keyof typeof Ionicons.glyphMap> = {
  heavy: "hammer",
  dash: "play-forward",
  pierce: "arrow-forward",
  twinclaw: "paw",
  tripleclaw: "paw-sharp",
  fireball: "bonfire",
  blink: "flash",
  warp: "aperture",
  novastep: "sparkles",
  sanctuary: "flower",
  guardianlight: "shield-checkmark",
  groupheal: "medkit",
  doubleshot: "play-skip-forward",
  rollshot: "return-down-back",
  arrowrain: "rainy",
  twinstab: "cut",
  dodge: "swap-horizontal",
  fanofknives: "sunny",
  cleave: "flame",
  rush: "footsteps",
  ironwall: "shield",
};
