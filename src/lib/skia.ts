import { Platform, TurboModuleRegistry } from "react-native";

type SkiaModule = typeof import("@shopify/react-native-skia"); // native-guarded: a type only, nothing loads

/**
 * Whether this build has Skia's native module. Skia's JS asks for it with
 * `getEnforcing`, which throws on an app built before Skia was added, so a
 * screen drawn with Skia checks here first and draws its plain version when
 * it's missing. Web needs CanvasKit loaded first, so it counts as missing
 * until a screen there loads it.
 */
export const hasSkia = () => Platform.OS !== "web" && TurboModuleRegistry.get("RNSkiaModule") != null;

let skia: Promise<SkiaModule | null> | null = null;

/**
 * Skia, loaded once, or null where it can't run (see `hasSkia`).
 * @public For the Skia renderer stacked on this PR; nothing draws with it yet.
 */
export const loadSkia = () =>
  (skia ??= hasSkia()
    ? import("@shopify/react-native-skia").then( // native-guarded: only once hasSkia() has found RNSkiaModule
        (module) => module,
        () => null
      )
    : Promise.resolve(null));
