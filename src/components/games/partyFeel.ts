import { storedValue } from "@/lib/deviceStorage";
import { playSound } from "@/lib/sound";
import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

// The party games' sounds and their one switch: Guess! and Spot On share
// them, so turning sounds off in one turns them off in the other.

const GOT_SOUND = require("../../../assets/games/guess/got.wav") as number;
const PASS_SOUND = require("../../../assets/games/guess/pass.wav") as number;
const END_SOUND = require("../../../assets/games/guess/end.wav") as number;

/** Sounds on or off, kept on the phone (under Guess!'s key, where it started). */
export const partySoundStore = storedValue<boolean>({
  key: "guessSounds",
  initial: true,
  restore: (saved) => (saved === "on" ? true : saved === "off" ? false : null),
  serialize: (on) => (on ? "on" : "off"),
});

/** The haptic and the sound for a good answer ("got"), a miss ("pass"), or the end. */
export const feel = (what: "got" | "pass" | "end", sound: boolean) => {
  // Their own switch, then the World's Sound switch and Master (the "game" group).
  if (sound) void playSound(what === "got" ? GOT_SOUND : what === "pass" ? PASS_SOUND : END_SOUND, { group: "game" });
  if (Platform.OS === "web") return;
  const done =
    what === "got"
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : what === "pass"
        ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
        : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  done.catch(() => undefined);
};
