import { memo } from "react";
import { Image, type ImageSourcePropType, StyleSheet, View } from "react-native";
import { PLAINS, TRACK_WIDTH, TRAIN_PASS_MS, TRAIN_WARN_MS, type PlainsMap, type Track } from "@shared/plains";
import { plains as colours } from "../palette";
import { useFrame, type Frames } from "./frames";
import { Lane } from "./MoveFx";
import { depthOf, type PlainsCamera } from "./plainsCamera";
import type { FieldView } from "./usePlainsRoom";

const TRAIN = require("../../../assets/images/plains/metro-train.png") as ImageSourcePropType;
/** The train on a north-south line (The Metro 2), seen from above and in front: out of the back wall, off the south edge. */
const TRAIN_DOWN = require("../../../assets/images/plains/metro-train-down.png") as ImageSourcePropType;
/** The train picture's size in units: a short train of two carriages, standing on the rails. */
const TRAIN_LONG = 14;
const TRAIN_TALL = 3.2;
const GROUND_DEPTH = -100_000;
/** How much of an unlit lamp's colour still shows. */
const UNLIT = 0.18;
/** A signal stands this far in from its track's end, on the north side. */
const SIGNAL_IN = 0.9;

/** Where a train is along its track, 0 to 1 as it passes: from its nose at one tunnel mouth to its tail at the other. */
const trainShare = (now: number, at: number) => Math.min(1, Math.max(0, (now - at) / TRAIN_PASS_MS));
/** How far a track's warning has run, 0 to 1, or null when no train is coming on it. */
const warnShare = (now: number, at: number | undefined) => (at === undefined || now >= at ? null : Math.min(1, Math.max(0, 1 - (at - now) / TRAIN_WARN_MS)));

/**
 * The Metro's trains (docs/plains/plans/metro.md, "Trains"): a signal at each end of every track, red from the warning
 * until the train has passed; the red lane over the whole track while it is warned of, filling as the wind-up of a
 * monster's lunge does; and the train itself, out of the west tunnel and into the east one in TRAIN_PASS_MS (on a
 * north-south line, out of the back wall and off the south edge).
 */
export const Trains = ({ frames, cam, map }: { frames: Frames<FieldView>; cam: PlainsCamera; map: PlainsMap }) => {
  const tracks = PLAINS[map].tracks ?? [];
  return (
    <>
      {tracks.map((track, i) => (
        // The room names a track's train by its place in the list, so the place is the track's identity too.
        <TrainLine key={`${track.minX},${track.minZ}`} frames={frames} cam={cam} track={track} line={i} />
      ))}
    </>
  );
};

const TrainLine = ({ frames, cam, track, line }: { frames: Frames<FieldView>; cam: PlainsCamera; track: Track; line: number }) => {
  const coming = useFrame(frames, (view) => view?.trains?.[String(line)] ?? null);
  return (
    <>
      <Signal cam={cam} track={track} end="start" red={coming !== null} line={line} />
      <Signal cam={cam} track={track} end="end" red={coming !== null} line={line} />
      {coming === null ? null : <TrainNow frames={frames} cam={cam} track={track} line={line} at={coming} />}
    </>
  );
};

const TrainNow = ({ frames, cam, track, line, at }: { frames: Frames<FieldView>; cam: PlainsCamera; track: Track; line: number; at: number }) => {
  const now = useFrame(frames, (view) => view?.now ?? 0);
  const warned = warnShare(now, at);
  const middle = track.along === "x" ? (track.minZ + track.maxZ) / 2 : (track.minX + track.maxX) / 2;
  if (warned !== null) {
    const [from, to] = track.along === "x" ? [{ x: track.minX, z: middle }, { x: track.maxX, z: middle }] : [{ x: middle, z: track.minZ }, { x: middle, z: track.maxZ }];
    return (
      <View pointerEvents="none" style={[styles.origin, { zIndex: GROUND_DEPTH + 2 }]}>
        <Lane cam={cam} from={from} to={to} radius={TRACK_WIDTH / 2} fill={Math.max(0.12, warned)} owner={-1} testID={`plains-train-lane-${line}`} />
      </View>
    );
  }
  const passed = trainShare(now, at);
  if (passed >= 1) return null;
  if (track.along === "z") {
    // Its nose comes out of the back wall at `at`, its tail goes off the south edge as it ends.
    const nose = track.minZ + (track.maxZ - track.minZ + TRAIN_LONG) * passed;
    const tail = cam.project([track.minX + 0.15, 0, nose - TRAIN_LONG]);
    const front = cam.project([track.maxX - 0.15, 0, nose]);
    return (
      <View pointerEvents="none" style={[styles.origin, { zIndex: depthOf(nose) }]} testID={`plains-train-${line}`}>
        <Image source={TRAIN_DOWN} style={{ position: "absolute", left: tail.x, top: tail.y, width: front.x - tail.x, height: front.y - tail.y }} />
      </View>
    );
  }
  // Its nose comes out of the west tunnel at `at`; its tail goes into the east one as it ends.
  const nose = track.minX + (track.maxX - track.minX + TRAIN_LONG) * passed;
  const foot = cam.project([nose - TRAIN_LONG, 0, track.maxZ - 0.3]);
  const head = cam.project([nose, 0, track.maxZ - 0.3]);
  const tall = TRAIN_TALL * cam.k;
  return (
    <View pointerEvents="none" style={[styles.origin, { zIndex: depthOf(track.maxZ) }]} testID={`plains-train-${line}`}>
      <Image source={TRAIN} style={{ position: "absolute", left: foot.x, top: foot.y - tall, width: head.x - foot.x, height: tall }} />
    </View>
  );
};

const Signal = memo(function Signal({ cam, track, end, red, line }: { cam: PlainsCamera; track: Track; end: "start" | "end"; red: boolean; line: number }) {
  const at = track.along === "x" ? { x: end === "start" ? track.minX + SIGNAL_IN : track.maxX - SIGNAL_IN, z: track.minZ - 0.25 } : { x: track.minX - 0.25, z: end === "start" ? track.minZ + SIGNAL_IN : track.maxZ - SIGNAL_IN };
  const foot = cam.project([at.x, 0, at.z]);
  const post = 1.3 * cam.k;
  const lamp = 0.42 * cam.k;
  return (
    <View pointerEvents="none" style={[styles.origin, { zIndex: depthOf(at.z) }]} testID={`plains-signal-${line}-${end}-${red ? "red" : "green"}`}>
      <View style={[styles.post, { left: foot.x - 0.06 * cam.k, top: foot.y - post, width: 0.12 * cam.k, height: post }]} />
      {/* Two lamps, red above green, only one lit: the warning reads from which lamp is on, not only its colour (Fable on #967). */}
      <View style={[styles.head, { left: foot.x - lamp * 0.75, top: foot.y - post - lamp * 2.6, width: lamp * 1.5, height: lamp * 2.9, borderRadius: lamp * 0.4, gap: lamp * 0.2 }]}>
        <View style={{ width: lamp, height: lamp, borderRadius: lamp / 2, backgroundColor: colours.signalRed, opacity: red ? 1 : UNLIT }} />
        <View style={{ width: lamp, height: lamp, borderRadius: lamp / 2, backgroundColor: colours.signalGreen, opacity: red ? UNLIT : 1 }} />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  origin: { position: "absolute", left: 0, top: 0 },
  post: { position: "absolute", backgroundColor: colours.signalPost },
  head: { position: "absolute", backgroundColor: colours.signalPost, alignItems: "center", justifyContent: "center" },
});
