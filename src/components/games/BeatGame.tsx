import { hapticSelect } from "@/components/ui";
import { useGameLoop, useWebKeys } from "@/components/games/useGameLoop";
import { audioOut } from "@/lib/audioOut";
import { autoPlay, hit, leadInFor, newBeat, overLine, playTo, resumeAt, SONGS, type BeatState } from "@/lib/games/beat";
import { tappedAt } from "@/lib/games/beatLanes";
import { useBeatOffset } from "@/lib/games/beatOffset";
import { fallAt, speedLabel } from "@/lib/games/beatRoad";
import { useBeatSpeed } from "@/lib/games/beatSpeed";
import { audioAt, heardAt, offsetLabel } from "@/lib/games/beatTiming";
import { BEAT } from "@/lib/games/beatTuning";
import type { Size } from "@/lib/games/fit";
import { GAME_VIEWS } from "@/lib/games/playArea";
import { createSongPlayer, type SongPlayer } from "@/lib/games/songPlayer";
import { groupGain, SOUND_DEFAULTS } from "@/lib/soundMix";
import { setSoundSettings, soundSettingsStore, useSoundSettings } from "@/lib/soundSettings";
import { fonts, radius, spacing } from "@/theme";
import { worldColours } from "@/worldColours";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { BeatSpeed } from "./BeatSpeed";
import { BeatStage, LANE_KEYS } from "./BeatStage";
import { BeatTiming } from "./BeatTiming";
import { clearLanes, dimLane, lightLane, newLaneLight } from "./beatTouch";
import { showSong, useShownSong } from "@/lib/games/songBoard";
import { useBests } from "@/lib/games/gameStorage";
import { songBoard, type BeatSongId } from "../../../shared/games";
import { GameFrame, useGameSession, useLatest, type LeaveGuard } from "./GameFrame";

const c = worldColours.beat;
const PHONE_BOARD = { width: GAME_VIEWS.beat.size, height: 700 };
const PREVIEW_TIME = 9;

const TRACKS: Record<BeatSongId, number> = {
  garden: require("../../../assets/sounds/music/garden.m4a") as number,
  metro: require("../../../assets/sounds/music/metro.m4a") as number,
  beach: require("../../../assets/sounds/music/beach.m4a") as number,
};

type Setting = "timing" | "speed";

const SettingButton = ({ title, value, icon, testID, onPress }: { title: string; value: string; icon: "options" | "speedometer"; testID: string; onPress: () => void }) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={`${title} ${value}`}
    testID={testID}
    style={({ pressed }) => [styles.row, styles.grow, pressed && styles.rowPressed]}
  >
    <Ionicons name={icon} size={20} color={c.text} />
    <View style={styles.grow}>
      <Text style={styles.rowTitle}>{title}</Text>
      <Text style={styles.rowNote}>{value}</Text>
    </View>
  </Pressable>
);

const SongPicker = ({ onPick }: { onPick: (song: BeatSongId) => void }) => {
  const bests = useBests();
  return (
  <>
    {SONGS.map((song, i) => (
      <Pressable
        key={song.id}
        onPress={() => onPick(song.id)}
        accessibilityRole="button"
        accessibilityLabel={`Play ${song.title}, ${song.level}, ${song.bpm} beats a minute`}
        testID={`beat-song-${song.id}`}
        style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      >
        <Ionicons name="play" size={20} color={c.lanes[i]} />
        <View style={styles.grow}>
          <Text style={styles.rowTitle}>{song.title}</Text>
          <Text style={styles.rowNote}>{bests[songBoard(song.id)] > 0 ? `Best ${bests[songBoard(song.id)].toLocaleString()}` : `${song.bpm} beats a minute`}</Text>
        </View>
        <Text style={[styles.level, { color: c.lanes[i] }]}>{song.level}</Text>
      </Pressable>
    ))}
  </>
  );
};

const SoundOff = () => {
  const settings = useSoundSettings();
  if (!audioOut.available || groupGain(settings, "music") > 0) return null;
  const turnOn = () =>
    setSoundSettings({ on: true, master: settings.master || SOUND_DEFAULTS.master, music: settings.music || SOUND_DEFAULTS.music });
  return (
    <Pressable onPress={turnOn} accessibilityRole="button" testID="beat-sound-on" style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
      <Ionicons name="volume-mute" size={20} color={c.miss} />
      <Text style={[styles.rowNote, styles.grow]}>Music is off. Tap to turn it on.</Text>
    </Pressable>
  );
};

export const BeatGame = ({
  onExit,
  onLeaderboard,
  active = true,
  guard,
  autoplay,
}: {
  onExit: () => void;
  onLeaderboard?: () => void;
  active?: boolean;
  guard?: LeaveGuard;
  autoplay?: number;
}) => {
  const shownSong = useShownSong();
  const session = useGameSession<BeatState>("beat", { boardFor: (state) => songBoard(state?.song ?? shownSong) });
  const { run, setRun, phase } = session;
  const offset = useBeatOffset();
  const [board, setBoard] = useState<Size | null>(null);
  const speed = useBeatSpeed();
  const [setting, setSetting] = useState<Setting | null>(null);
  const [playsItselfTo, setPlaysItselfTo] = useState<number | undefined>(undefined);
  const [light] = useState(newLaneLight);
  const { width, height } = board ?? PHONE_BOARD;
  const preview = useMemo(() => ({ ...newBeat("beach"), time: PREVIEW_TIME }), []);
  const song = run?.song ?? null;
  const player = useRef<{ song: BeatSongId; gain: number; plays: SongPlayer } | null>(null);
  const running = phase === "playing" && active && !session.paused && !setting;

  useEffect(() => {
    if (song) showSong(song);
  }, [song]);

  const playerFor = (wanted: BeatSongId): SongPlayer => {
    const gain = groupGain(soundSettingsStore.get(), "music");
    if (player.current?.song !== wanted || player.current.gain !== gain) {
      player.current?.plays.stop();
      player.current = { song: wanted, gain, plays: createSongPlayer(() => audioOut.loadTrack(TRACKS[wanted], gain)) };
    }
    return player.current.plays;
  };
  const latest = useLatest({ session, offset, run, playerFor, speed });

  useEffect(
    () => () => {
      player.current?.plays.stop();
      player.current = null;
    },
    []
  );

  useEffect(() => {
    if (!running || song === null) return;
    const now = latest.current;
    const plays = now.playerFor(song);
    plays.begin(audioAt(resumeAt(now.run?.time ?? -BEAT.leadIn, leadInFor(song, fallAt(now.speed))), now.offset), performance.now());
    return () => plays.pause(performance.now());
  }, [running, song, latest]);

  useGameLoop(running, () => {
    const plays = player.current?.plays;
    if (!plays) return;
    const time = heardAt(plays.tick(performance.now()), offset);
    setRun((state) => state && (playsItselfTo === undefined ? playTo(state, time) : autoPlay(state, time, playsItselfTo)));
  });

  const landed = run ? run.perfects + run.goods : 0;
  useEffect(() => {
    if (landed > 0) hapticSelect();
  }, [landed]);

  const start = (picked: BeatSongId) => {
    playerFor(picked);
    setPlaysItselfTo(autoplay);
    session.begin(newBeat(picked, fallAt(speed)), autoplay !== undefined);
  };

  const tapLane = (lane: number, stamp: number) => {
    const plays = player.current?.plays;
    if (!running || !plays || playsItselfTo !== undefined) return;
    const at = heardAt(plays.at(stamp), offset);
    setRun((state) => state && hit(state, lane, at));
  };

  const tapLatest = useLatest(tapLane);
  const onLane = useCallback((lane: number, stamp: number) => tapLatest.current(lane, stamp), [tapLatest]);

  useWebKeys(
    (key, down, event) => {
      const lane = (LANE_KEYS as readonly string[]).indexOf(key.toLowerCase());
      if (!down && lane >= 0) dimLane(light, `key-${lane}`);
      if (!down || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (phase === "playing" && lane >= 0) {
        event.preventDefault();
        lightLane(light, `key-${lane}`, lane);
        const at = tappedAt(event.timeStamp, performance.now());
        if (at !== null) tapLane(lane, at);
      } else if (phase === "ready") {
        const picked = SONGS[key === " " ? 0 : Number(key) - 1];
        if (!picked) return;
        event.preventDefault();
        start(picked.id);
      } else if (phase === "over" && key === " " && session.canRestartByKey()) {
        event.preventDefault();
        session.restart();
      }
    },
    () => clearLanes(light),
    active && !session.paused && !setting
  );

  const settings = (
    <View style={styles.settings}>
      <SettingButton title="Timing" value={offsetLabel(offset)} icon="options" testID="beat-open-timing" onPress={() => setSetting("timing")} />
      <SettingButton title="Speed" value={speedLabel(speed)} icon="speedometer" testID="beat-open-speed" onPress={() => setSetting("speed")} />
    </View>
  );
  const close = () => setSetting(null);

  return (
    <GameFrame
      game="beat"
      background={c.sky}
      ink={c.ink}
      statusBar="light"
      session={session}
      score={run?.score ?? 0}
      world={board}
      onBoard={setBoard}
      startHint={Platform.OS === "web" ? "Tap a song, or press 1, 2 or 3, to start" : "Tap a song to start"}
      startExtra={
        <View style={styles.picker}>
          <SongPicker onPick={start} />
          {settings}
          <SoundOff />
        </View>
      }
      pauseExtra={settings}
      cover={setting === "timing" ? <BeatTiming onDone={close} /> : setting === "speed" ? <BeatSpeed song={run?.song ?? shownSong} onDone={close} /> : null}
      overDetail={run?.over ? overLine(run) : null}
      onExit={onExit}
      guard={guard}
      onLeaderboard={onLeaderboard}
    >
      <BeatStage state={run ?? preview} width={width} height={height} fall={fallAt(speed)} onLane={phase === "playing" ? onLane : null} light={light} />
    </GameFrame>
  );
};

const styles = StyleSheet.create({
  picker: { alignSelf: "stretch", gap: spacing.sm, marginTop: spacing.xs },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 48, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.lg, backgroundColor: c.row },
  rowPressed: { backgroundColor: c.rowPressed },
  grow: { flex: 1 },
  settings: { flexDirection: "row", gap: spacing.sm },
  rowTitle: { fontFamily: fonts.display, fontSize: 16, color: c.text },
  rowNote: { fontSize: 13, fontWeight: "600", color: c.muted },
  level: { fontFamily: fonts.display, fontSize: 14 },
});
