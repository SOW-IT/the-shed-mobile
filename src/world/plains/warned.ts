import { StyleSheet } from "react-native";
import { plains as colours } from "../palette";

/**
 * A monster's warning on every map, but for a bird's (MoveFx.tsx): a light line in a dark one, so one of the two stands
 * out by lightness on open dusk, on ground a skill lights and to someone who can't tell red from it. `edge` and `fill` go over the ring's own.
 */
export const warned = StyleSheet.create({
  edge: { borderColor: colours.warnDeep },
  fill: { backgroundColor: colours.warnFill },
  line: { position: "absolute", left: 0, top: 0, right: 0, bottom: 0, overflow: "hidden", borderWidth: 2, borderColor: colours.warnLight },
});
