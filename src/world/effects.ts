import { playSound } from "@/lib/sound";
import LENGTHS from "../../assets/sounds/effects/lengths.json";

// Made in code by scripts/render-sounds.mjs (scripts/sounds/effects.mjs; assets/sounds/README.md).
const EFFECTS = {
  "swing-sword": require("../../assets/sounds/effects/swing-sword.wav") as number,
  "swing-staff": require("../../assets/sounds/effects/swing-staff.wav") as number,
  "swing-bow": require("../../assets/sounds/effects/swing-bow.wav") as number,
  "swing-dagger": require("../../assets/sounds/effects/swing-dagger.wav") as number,
  "skill-strike": require("../../assets/sounds/effects/skill-strike.wav") as number,
  "skill-spin": require("../../assets/sounds/effects/skill-spin.wav") as number,
  "skill-rush": require("../../assets/sounds/effects/skill-rush.wav") as number,
  "skill-blink": require("../../assets/sounds/effects/skill-blink.wav") as number,
  "skill-fire": require("../../assets/sounds/effects/skill-fire.wav") as number,
  "skill-arcane": require("../../assets/sounds/effects/skill-arcane.wav") as number,
  "skill-heal": require("../../assets/sounds/effects/skill-heal.wav") as number,
  "skill-volley": require("../../assets/sounds/effects/skill-volley.wav") as number,
  "skill-rain": require("../../assets/sounds/effects/skill-rain.wav") as number,
  "skill-shout": require("../../assets/sounds/effects/skill-shout.wav") as number,
  "skill-hawk": require("../../assets/sounds/effects/skill-hawk.wav") as number,
  ultimate: require("../../assets/sounds/effects/ultimate.wav") as number,
  hit: require("../../assets/sounds/effects/hit.wav") as number,
  crit: require("../../assets/sounds/effects/crit.wav") as number,
  "hurt-small": require("../../assets/sounds/effects/hurt-small.wav") as number,
  "hurt-mid": require("../../assets/sounds/effects/hurt-mid.wav") as number,
  "hurt-big": require("../../assets/sounds/effects/hurt-big.wav") as number,
  defeated: require("../../assets/sounds/effects/defeated.wav") as number,
  "boss-roar": require("../../assets/sounds/effects/boss-roar.wav") as number,
  "you-hurt": require("../../assets/sounds/effects/you-hurt.wav") as number,
  "you-down": require("../../assets/sounds/effects/you-down.wav") as number,
  "level-up": require("../../assets/sounds/effects/level-up.wav") as number,
  "quest-accept": require("../../assets/sounds/effects/quest-accept.wav") as number,
  "quest-done": require("../../assets/sounds/effects/quest-done.wav") as number,
  pickup: require("../../assets/sounds/effects/pickup.wav") as number,
  coins: require("../../assets/sounds/effects/coins.wav") as number,
  potion: require("../../assets/sounds/effects/potion.wav") as number,
  "gate-tick": require("../../assets/sounds/effects/gate-tick.wav") as number,
  arrive: require("../../assets/sounds/effects/arrive.wav") as number,
  "ui-tap": require("../../assets/sounds/effects/ui-tap.wav") as number,
  buy: require("../../assets/sounds/effects/buy.wav") as number,
  sell: require("../../assets/sounds/effects/sell.wav") as number,
};

export type EffectName = keyof typeof EFFECTS;

/**
 * Plays an effect at the Effects level times `volume` (other players' sounds
 * play at OTHERS_VOLUME). Fire and forget: one that can't play, or is over
 * the limit of effects at once, is left out.
 */
export const playEffect = (name: EffectName, volume = 1) => {
  void playSound(EFFECTS[name], { volume, lengthMs: LENGTHS[name] });
};
