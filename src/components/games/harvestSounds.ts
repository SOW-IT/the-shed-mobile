import { playSound } from "@/lib/sound";
import LENGTHS from "../../../assets/sounds/effects/lengths.json";

const DROP = require("../../../assets/sounds/effects/ui-tap.wav") as number;
const MERGE = require("../../../assets/sounds/effects/pickup.wav") as number;
const GOLDEN = require("../../../assets/sounds/effects/level-up.wav") as number;

export const harvestSound = (what: "drop" | "merge" | "golden", volume = 1) => {
  const source = what === "drop" ? DROP : what === "merge" ? MERGE : GOLDEN;
  const lengthMs = what === "drop" ? LENGTHS["ui-tap"] : what === "merge" ? LENGTHS.pickup : LENGTHS["level-up"];
  void playSound(source, { group: "game", volume, lengthMs });
};
