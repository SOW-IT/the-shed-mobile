import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { basicNumbers, JOB_BASIC_BLURBS, JOB_BASICS, JOB_SKILL_TABLE, jobSkillNumbers, type Job } from "@shared/plainsJobs";
import { glass, hud, plains as colours } from "../palette";
import { useBatterySaver } from "../settings";
import { useForeground } from "../useForeground";
import { MovePreview } from "./MovePreview";
import { movesOf, nextPlaying, PREVIEW_HEIGHT, PREVIEW_WIDTH, stillAt, type MoveId, type Playing } from "./moveTimeline";
import { basicStats, statsOf } from "./skillStats";
import { BASIC_TAGLINES, SKILL_TAGLINES } from "./skillTaglines";
import { StatChips } from "./StatChips";
import { TapBox } from "./TapBox";

const CLOCK_STEP_MS = 50;
const BOX_EDGE = 2;

const stepped = (at: number) => Math.floor(at / CLOCK_STEP_MS) * CLOCK_STEP_MS;

const usePreviewClock = (running: boolean) => {
  const [now, setNow] = useState(() => stepped(Date.now()));
  useEffect(() => {
    if (!running) return;
    let frame = 0;
    const tick = () => {
      setNow(stepped(Date.now()));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running]);
  return now;
};

const copyOf = (job: Job, move: MoveId) =>
  move === "basic"
    ? { name: JOB_BASICS[job].name, line: JOB_BASIC_BLURBS[job], numbers: basicNumbers(job), tagline: BASIC_TAGLINES[job], stats: basicStats(job) }
    : { name: JOB_SKILL_TABLE[move].name, line: JOB_SKILL_TABLE[move].blurb, numbers: jobSkillNumbers(move, 1), tagline: SKILL_TAGLINES[move], stats: statsOf(move, 1) };

const MoveRow = memo(function MoveRow({ job, move, index, t, playing, still, onPlay }: { job: Job; move: MoveId; index: number; t: number; playing: boolean; still: boolean; onPlay: (index: number) => void }) {
  const { name, line, numbers, tagline, stats } = copyOf(job, move);
  return (
    <TapBox
      onPress={() => onPlay(index)}
      accessibilityRole="button"
      accessibilityLabel={`${name}. ${line} ${numbers}.${still ? "" : " Play preview"}`}
      testID={`class-move-${move}`}
      box={styles.rowBox}
      look={styles.row}
    >
      <View style={[styles.preview, playing && styles.previewPlaying]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={`class-move-preview-${move}`}>
        <View style={styles.ground} />
        <MovePreview job={job} move={move} t={t} />
      </View>
      <View style={styles.words}>
        <View style={styles.nameRow}>
          <Text style={styles.name}>{name}</Text>
          {move === "basic" ? <Text style={styles.tag}>Basic</Text> : null}
        </View>
        <Text style={styles.desc}>{tagline}</Text>
        <StatChips stats={stats} tone="dark" />
      </View>
    </TapBox>
  );
});

export const MovesCard = ({ job }: { job: Job }) => {
  const saver = useBatterySaver();
  const foreground = useForeground();
  const running = !saver && foreground;
  const now = usePreviewClock(running);
  const [cycle, setCycle] = useState<Playing>(() => ({ playing: 0, startedAt: stepped(Date.now()) }));
  const moves = useMemo(() => movesOf(job), [job]);
  const stills = useMemo(() => moves.map((move) => stillAt(job, move)), [job, moves]);
  const shown = running ? nextPlaying(job, cycle, now) : null;
  const play = useCallback((index: number) => setCycle({ playing: index, startedAt: stepped(Date.now()) }), []);
  return (
    <View style={styles.card} testID={`class-moves-${job}`}>
      <Text style={styles.title} accessibilityRole="header">
        Moves
      </Text>
      {moves.map((move, index) => {
        const playing = shown?.playing === index;
        return <MoveRow key={move} job={job} move={move} index={index} t={playing && shown ? Math.max(0, now - shown.startedAt) : stills[index]} playing={playing} still={!running} onPlay={play} />;
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  card: { gap: 8, padding: 12, borderRadius: 16, backgroundColor: glass.row },
  title: { color: glass.text, fontWeight: "800", fontSize: 15 },
  rowBox: { alignItems: "stretch" },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  preview: { width: PREVIEW_WIDTH + 2 * BOX_EDGE, height: PREVIEW_HEIGHT + 2 * BOX_EDGE, borderRadius: 12, borderWidth: BOX_EDGE, borderColor: "transparent", overflow: "hidden", backgroundColor: glass.rowPressed },
  previewPlaying: { borderColor: hud.accent },
  ground: { position: "absolute", left: 6, right: 6, top: PREVIEW_HEIGHT * 0.55, height: PREVIEW_HEIGHT * 0.36, borderRadius: PREVIEW_WIDTH, backgroundColor: colours.previewGround },
  words: { flex: 1, gap: 4 },
  nameRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 6 },
  name: { color: glass.text, fontWeight: "800", fontSize: 15 },
  tag: { color: hud.onAccent, fontWeight: "800", fontSize: 10, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, overflow: "hidden", backgroundColor: hud.accent },
  desc: { color: glass.text, fontSize: 13, lineHeight: 18 },
});
