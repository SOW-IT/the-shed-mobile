import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { alongOf, cornerAlongs, ENGINE_SPEED, loopLength, onLoop, PLAINS, RUNAWAY_ENGINE_KIND, TRACK_WIDTH, type EngineLever, type EngineRails as Rails, type PlainsMap } from "@shared/plains";
import { ANCHOR } from "../../lib/anchor";
import { plains as colours } from "../palette";
import { useFrame, type Frames } from "./frames";
import { Lane } from "./MoveFx";
import { depthOf, type PlainsCamera } from "./plainsCamera";
import type { FieldView } from "./usePlainsRoom";

type Spot = { x: number; z: number };

const GROUND_DEPTH = -100_000;
/** How far ahead of the Runaway Engine its red lane reaches: about two seconds of its run. */
const AHEAD = ENGINE_SPEED * 2;

/** The stretches of the loop from `along` to `along + reach`, clockwise, a side at a time (so the lane turns its corners). */
const lanesAhead = (loop: readonly Spot[], along: number, reach: number): { from: Spot; to: Spot }[] => {
  const total = loopLength(loop);
  const corners = cornerAlongs(loop);
  const out: { from: Spot; to: Spot }[] = [];
  let at = along;
  let left = reach;
  while (left > 1e-6 && out.length < loop.length + 1) {
    const offset = ((at % total) + total) % total;
    const next = corners.map((c) => (c > offset + 1e-6 ? c : c + total)).sort((a, b) => a - b)[0];
    const step = Math.min(left, next - offset);
    out.push({ from: onLoop(loop, at).spot, to: onLoop(loop, at + step - 1e-6).spot });
    at += step;
    left -= step;
  }
  return out;
};

/**
 * The Metro 4's rails for the Runaway Engine (docs/plains/plans/metro.md, "The Runaway Engine"): a lever by each spur,
 * thrown while its points are set; a set spur's red lane, from its junction to its buffer stop; and the red lane ahead
 * of the engine round its loop while it runs. The track itself is in the field's picture.
 */
export const EngineRails = ({ frames, cam, map }: { frames: Frames<FieldView>; cam: PlainsCamera; map: PlainsMap }) => {
  const rails = PLAINS[map].engine;
  if (!rails) return null;
  return (
    <>
      {rails.levers.map((lever, n) => (
        // The room names a lever by its place in the list, so the place is its identity too.
        <LeverNow key={`${lever.x},${lever.z}`} frames={frames} cam={cam} rails={rails} lever={lever} n={n} />
      ))}
      <EngineAhead frames={frames} cam={cam} rails={rails} />
    </>
  );
};

const LeverNow = ({ frames, cam, rails, lever, n }: { frames: Frames<FieldView>; cam: PlainsCamera; rails: Rails; lever: EngineLever; n: number }) => {
  const set = useFrame(frames, (view) => (view?.levers?.[String(n)] ?? 0) > (view?.now ?? 0));
  const spur = rails.spurs[lever.spur];
  return (
    <>
      {set ? (
        <View pointerEvents="none" style={[styles.origin, { zIndex: GROUND_DEPTH + 2 }]}>
          <Lane cam={cam} from={spur.junction} to={spur.buffer} radius={TRACK_WIDTH / 2} fill={0.6} owner={-1} testID={`plains-spur-lane-${lever.spur}`} />
        </View>
      ) : null}
      <LeverPost cam={cam} lever={lever} n={n} set={set} />
    </>
  );
};

const LeverPost = memo(function LeverPost({ cam, lever, n, set }: { cam: PlainsCamera; lever: EngineLever; n: number; set: boolean }) {
  const foot = cam.project([lever.x, 0, lever.z]);
  const k = cam.k;
  const handle = 1.1 * k;
  // Thrown, the handle leans over the other way and its knob turns red.
  const lean = set ? 35 : -35;
  return (
    <View pointerEvents="none" style={[styles.origin, { zIndex: depthOf(lever.z) }]} testID={`plains-lever-${n}-${set ? "set" : "idle"}`}>
      <View style={[styles.base, { left: foot.x - 0.45 * k, top: foot.y - 0.25 * k, width: 0.9 * k, height: 0.35 * k, borderRadius: 0.1 * k }]} />
      <View style={{ position: "absolute", left: foot.x - 0.07 * k, top: foot.y - 0.15 * k - handle, width: 0.14 * k, height: handle, transformOrigin: "bottom", transform: [{ rotate: `${lean}deg` }] }}>
        <View style={[styles.rod, { width: 0.14 * k, height: handle }]} />
        <View style={[styles.knob, { left: -0.11 * k, top: -0.18 * k, width: 0.36 * k, height: 0.36 * k, borderRadius: 0.18 * k, backgroundColor: set ? colours.signalRed : colours.leverKnob }]} />
      </View>
    </View>
  );
});

const EngineAhead = ({ frames, cam, rails }: { frames: Frames<FieldView>; cam: PlainsCamera; rails: Rails }) => {
  // Two decimals of where it is: the lane moves with it, and a still engine draws nothing new.
  const engine = useFrame(frames, (view) => {
    const m = view?.monsters.find((mon) => mon.kind === RUNAWAY_ENGINE_KIND && mon.hp > 0);
    return m ? `${m.x.toFixed(2)},${m.z.toFixed(2)}` : null;
  });
  if (engine === null) return null;
  const [x, z] = engine.split(",").map(Number);
  // Out on a spur it is off the loop: its lane is the spur's, drawn by the lever.
  const along = alongOf(rails.loop, { x, z });
  const on = onLoop(rails.loop, along).spot;
  if (Math.hypot(on.x - x, on.z - z) > 0.5) return null;
  return (
    <View pointerEvents="none" style={[styles.origin, { zIndex: GROUND_DEPTH + 2 }]} testID="plains-engine-lane">
      {lanesAhead(rails.loop, along, AHEAD).map(({ from, to }) => (
        <Lane key={`${from.x.toFixed(2)},${from.z.toFixed(2)}`} cam={cam} from={from} to={to} radius={TRACK_WIDTH / 2} fill={0.35} owner={-1} />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  origin: ANCHOR,
  base: { position: "absolute", backgroundColor: colours.signalPost },
  rod: { backgroundColor: colours.signalPost },
  knob: { position: "absolute" },
});
