import type Ionicons from "@expo/vector-icons/Ionicons";
import type { GameId } from "../../../shared/games";

// Ionicons only: the app has already loaded that font, and offline on web
// another icon font can't be fetched.
export const GAME_ICONS: Record<GameId, keyof typeof Ionicons.glyphMap> = {
  shooter: "airplane",
  runner: "footsteps",
  flappy: "egg",
  glider: "partly-sunny",
  hop: "arrow-up-circle",
  chase: "leaf",
  crossing: "trail-sign",
  slicer: "nutrition",
  snakes: "pulse",
  doubles: "copy",
  stack: "layers",
  beat: "musical-notes",
  harvest: "basket",
  gnome: "hammer",
};
