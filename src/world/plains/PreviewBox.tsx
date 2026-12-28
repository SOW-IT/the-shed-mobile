import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import type { Job } from "@shared/plainsJobs";
import { glass, hud, plains as colours } from "../palette";
import { useBatterySaver } from "../settings";
import { useForeground } from "../useForeground";
import { MovePreview } from "./MovePreview";
import { PREVIEW_HEIGHT, PREVIEW_REST_MS, PREVIEW_WIDTH, previewLoopMs, stillAt, type MoveId } from "./moveTimeline";
import { dropFrame, nextFrame } from "@/lib/nextFrame";

const CLOCK_STEP_MS = 50;
const BOX_EDGE = 2;

export const stepped = (at: number) => Math.floor(at / CLOCK_STEP_MS) * CLOCK_STEP_MS;

/** Whether previews play: not with the battery saver or Reduce Motion, nor while the app is in the background. */
export const usePreviewsRun = () => {
  const saver = useBatterySaver();
  const foreground = useForeground();
  return !saver && foreground;
};

/** The time previews are drawn at, stepped to CLOCK_STEP_MS, ticking each frame while `running`. */
export const usePreviewClock = (running: boolean) => {
  const [now, setNow] = useState(() => stepped(Date.now()));
  useEffect(() => {
    if (!running) return;
    let frame = 0;
    const tick = () => {
      setNow(stepped(Date.now()));
      frame = nextFrame(tick);
    };
    frame = nextFrame(tick);
    return () => dropFrame(frame);
  }, [running]);
  return now;
};

/** The Moves card's preview box: a stand-in fighter and a practice snail on a patch of grass, edged while it plays. */
export const PreviewBox = ({ job, move, t, playing, testID }: { job: Job; move: MoveId; t: number; playing: boolean; testID: string }) => (
  <View style={[styles.preview, playing && styles.previewPlaying]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={testID}>
    <View style={styles.ground} />
    <MovePreview job={job} move={move} t={t} />
  </View>
);

/**
 * One move's preview, playing over and over with the Moves card's rest between: the skill tree's detail panel.
 * `move` starts again from the top whenever it changes. Still at its still frame when previews don't run.
 */
export const LoopingPreview = ({ job, move, testID }: { job: Job; move: MoveId; testID: string }) => {
  const running = usePreviewsRun();
  const now = usePreviewClock(running);
  const [start, setStart] = useState({ move, at: now });
  if (start.move !== move) setStart({ move, at: now });
  const span = previewLoopMs(job, move) + PREVIEW_REST_MS;
  const t = running ? Math.max(0, now - start.at) % span : stillAt(job, move);
  return <PreviewBox job={job} move={move} t={t} playing={running} testID={testID} />;
};

const styles = StyleSheet.create({
  preview: { width: PREVIEW_WIDTH + 2 * BOX_EDGE, height: PREVIEW_HEIGHT + 2 * BOX_EDGE, borderRadius: 12, borderWidth: BOX_EDGE, borderColor: "transparent", overflow: "hidden", backgroundColor: glass.rowPressed },
  previewPlaying: { borderColor: hud.accent },
  ground: { position: "absolute", left: 6, right: 6, top: PREVIEW_HEIGHT * 0.55, height: PREVIEW_HEIGHT * 0.36, borderRadius: PREVIEW_WIDTH, backgroundColor: colours.previewGround },
});
