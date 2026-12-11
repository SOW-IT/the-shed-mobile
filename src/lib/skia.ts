import { Platform, TurboModuleRegistry } from "react-native";

/**
 * Whether this build has Skia's native module. Skia's JS asks for it with
 * `getEnforcing`, which throws on an app built before Skia was added, so a
 * screen drawn with Skia checks here first and draws its plain version when
 * it's missing. Web needs CanvasKit loaded first, so it counts as missing
 * until a screen there loads it.
 */
export const hasSkia = () => Platform.OS !== "web" && TurboModuleRegistry.get("RNSkiaModule") != null;
