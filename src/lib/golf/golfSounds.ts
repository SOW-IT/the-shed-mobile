import { playSound, preloadSounds, releaseSounds } from "@/lib/sound";
import { cueFor, type GolfEvent, type GolfSound } from "./golfEffects";

const FILES: Record<GolfSound, { source: number; lengthMs: number }> = {
  putt: { source: require("../../../assets/games/golf/putt.wav") as number, lengthMs: 320 },
  rail: { source: require("../../../assets/games/golf/rail.wav") as number, lengthMs: 360 },
  post: { source: require("../../../assets/games/golf/post.wav") as number, lengthMs: 420 },
  land: { source: require("../../../assets/games/golf/land.wav") as number, lengthMs: 300 },
  sand: { source: require("../../../assets/games/golf/sand.wav") as number, lengthMs: 420 },
  splash: { source: require("../../../assets/games/golf/splash.wav") as number, lengthMs: 1050 },
  cup: { source: require("../../../assets/games/golf/cup.wav") as number, lengthMs: 850 },
  ace: { source: require("../../../assets/games/golf/ace.wav") as number, lengthMs: 2600 },
  round: { source: require("../../../assets/games/golf/round.wav") as number, lengthMs: 2400 },
};

export const playGolfSound = (sound: GolfSound, volume = 1) => {
  const { source, lengthMs } = FILES[sound];
  void playSound(source, { volume, lengthMs, priority: sound === "cup" || sound === "ace" || sound === "round" });
};

export const playGolfEvent = (event: GolfEvent) => {
  const cue = cueFor(event);
  if (cue) playGolfSound(cue.sound, cue.volume);
};

export const openGolfSounds = () => {
  preloadSounds(Object.values(FILES).map(({ source }) => source));
  return releaseSounds;
};
