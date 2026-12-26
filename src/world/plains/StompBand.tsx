import { View } from "react-native";
import { plains as colours } from "../palette";
import { EDGE_ONLY } from "./fxParts";
import { TILT } from "./plainsCamera";
import { warned } from "./warned";

/** The drum panda's second beat: a band round it, clear in the middle, filling outwards as it winds up. */
export const StompBand = ({ k, inner, outer, stomp }: { k: number; inner: number; outer: number; stomp: number }) => {
  const oval = (to: number) => ({ position: "absolute", left: -to * k, top: -to * k, width: to * 2 * k, height: to * 2 * k, borderRadius: to * k, transform: [{ scaleY: TILT }] }) as const;
  const ring = (to: number) => <View style={{ ...EDGE_ONLY, ...oval(to), borderWidth: (to - inner) * k, borderColor: colours.warnFill }} />;
  const edge = (at: number) => (
    <View style={[oval(at), { borderWidth: 2.5 }, warned.edge]}>
      <View style={[warned.line, { borderRadius: at * k }]} />
    </View>
  );
  return (
    <View testID="plains-stomp-band">
      {ring(outer)}
      {ring(inner + (outer - inner) * Math.max(0.1, stomp))}
      {edge(inner)}
      {edge(outer)}
    </View>
  );
};
