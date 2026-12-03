import type Ionicons from "@expo/vector-icons/Ionicons";
import type { SkillId } from "@shared/plainsSkills";

export const SKILL_ICONS: Record<SkillId, keyof typeof Ionicons.glyphMap> = { heavy: "hammer", dash: "play-forward", pierce: "arrow-forward" };
