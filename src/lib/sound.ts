import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

/**
 * Game sounds, ready for later: nothing in the app plays one yet, and they're
 * off until Daniel decides (`setSoundOn`). The audio module came with the
 * build that added it, so this is a safe no-op on web and on an app built
 * before it: expo-audio's own JS throws on import without its native module,
 * so it's only imported once the module is known to be there.
 *
 * The audio session mixes with whatever is already playing (music, a
 * podcast, a call is never interrupted) and keeps to the silent switch: on
 * iOS, `playsInSilentMode: false` is the ambient category, so the mute
 * switch silences game sounds.
 */
const available = Platform.OS !== "web" && requireOptionalNativeModule("ExpoAudio") !== null;

type ExpoAudio = typeof import("expo-audio"); // native-guarded: a type only, nothing loads
type Player = ReturnType<ExpoAudio["createAudioPlayer"]>;

let on = false;
let audio: Promise<ExpoAudio | null> | null = null;
const players = new Map<number, Player>();

/**
 * The audio module with its session set up, once. A setup that fails gives
 * null and is forgotten, so the next sound tries again.
 */
const load = () =>
  (audio ??= available
    ? import("expo-audio") // native-guarded: only once ExpoAudio is known to be there
        .then(async (module) => {
          await module.setAudioModeAsync({
            playsInSilentMode: false,
            interruptionMode: "mixWithOthers",
            shouldPlayInBackground: false,
            allowsRecording: false,
          });
          return module;
        })
        .catch(() => {
          audio = null;
          return null;
        })
    : Promise.resolve(null));

/** Whether this build can play sounds at all. */
export const soundAvailable = () => available;

/**
 * Turns game sounds on or off (off to start with).
 * @public For the settings Daniel decides on later; nothing turns sounds on yet.
 */
export const setSoundOn = (value: boolean) => {
  on = value;
};

/**
 * Plays a bundled sound (`require("…/x.wav")`), once each time. Does nothing
 * while sounds are off, on web, or without the audio module, unless `always`
 * (the test screen's button, to prove the module works). Never rejects: it
 * says whether the sound played.
 */
export const playSound = async (source: number, { always = false }: { always?: boolean } = {}): Promise<boolean> => {
  if (!on && !always) return false;
  const module = await load();
  if (!module) return false;
  try {
    let player = players.get(source);
    if (!player) {
      player = module.createAudioPlayer(source);
      players.set(source, player);
    }
    await player.seekTo(0);
    player.play();
    return true;
  } catch {
    // A sound that can't play is left out; the game goes on without it.
    return false;
  }
};
