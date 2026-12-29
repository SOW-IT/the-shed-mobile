import { useGameScreens } from "@/components/games/gameLoads";
import { BoardPeekProvider, useInGameLeaderboard } from "@/components/games/useInGameLeaderboard";
import { useMarkPlaying } from "@/components/games/usePlayingNow";
import { backOr } from "@/lib/goBack";
import { LoadingState } from "@/components/ui";
import { E2E_BUILD } from "@/env";
import {
  isChasePreview,
  isCrossingPreview,
  isDoublesDrill,
  isFlappyPreview,
  isGliderPreview,
  isHarvestDrill,
  isHarvestPreview,
  isHopPreview,
  isPatternKind,
  isShooterPreview,
  isSlicerPreview,
  isSnakesPreview,
  practiceStart,
} from "@/lib/games/previewNames";
import { isGnomePreview } from "@/lib/games/gnome";
import { isGameId } from "@shared/games";
import { Redirect, useFocusEffect, useLocalSearchParams, useNavigation, useRouter, usePreventRemove } from "expo-router";
import { useCallback, useRef, useState } from "react";

export default function GameScreen() {
  const router = useRouter();
  const { game, preview, start, autoplay, drill, slow, hang, wave, meter, renderer, speed, calm } = useLocalSearchParams<{
    game: string;
    preview?: string;
    start?: string;
    autoplay?: string;
    drill?: string;
    slow?: string;
    hang?: string;
    wave?: string;
    meter?: string;
    renderer?: string;
    speed?: string;
    calm?: string;
  }>();
  // Test builds can open Mystic Man on a still board of chosen obstacles
  // (?preview=double,hang), or Swoop on a still moment of a run
  // (?preview=dive), or Hop on one (?preview=spring), for screenshots. Never
  // in a store build.
  const testBuild = __DEV__ || E2E_BUILD;
  const previewKinds = testBuild ? (preview ?? "").split(",").filter(isPatternKind) : [];
  const scene = testBuild && preview && isGliderPreview(preview) ? preview : undefined;
  const hopScene = testBuild && preview && isHopPreview(preview) ? preview : undefined;
  // Garden Dash on one too (?preview=stumble).
  const chaseScene = testBuild && game === "chase" && preview && isChasePreview(preview) ? preview : undefined;
  // And Crossing (?preview=water).
  const crossingScene = testBuild && game === "crossing" && preview && isCrossingPreview(preview) ? preview : undefined;
  // And Flap, by the colour of its pipes (?preview=orange).
  const flappyScene = testBuild && game === "flappy" && preview && isFlappyPreview(preview) ? preview : undefined;
  // And Shooter (?preview=gunship).
  const shooterScene = testBuild && game === "shooter" && preview && isShooterPreview(preview) ? preview : undefined;
  // And Shooter with a frame meter (?meter=1), shown when the run ends.
  const shooterMeter = testBuild && game === "shooter" && meter === "1";
  // And Slicer (?preview=combo).
  const slicerScene = testBuild && game === "slicer" && preview && isSlicerPreview(preview) ? preview : undefined;
  // And a Slicer practice run that opens with tomatoes hanging still (?hang=1), for checks to slice.
  const hangStart = testBuild && game === "slicer" && hang === "1";
  // And a Slicer practice run from a late wave (?wave=50), timing its frames, for checks.
  const slicerWave = testBuild && game === "slicer" ? practiceStart(wave) : undefined;
  // And Snakes (?preview=long).
  const snakesScene = testBuild && game === "snakes" && preview && isSnakesPreview(preview) ? preview : undefined;
  const doublesDrill = testBuild && game === "doubles" && drill && isDoublesDrill(drill) ? drill : undefined;
  const harvestScene = testBuild && game === "harvest" && preview && isHarvestPreview(preview) ? preview : undefined;
  const harvestDrill = testBuild && game === "harvest" && drill && isHarvestDrill(drill) ? drill : undefined;
  const harvestMeter = testBuild && game === "harvest" && meter === "1";
  const gnomeSlow = testBuild && game === "gnome" && drill === "slow";
  const gnomeScene = testBuild && game === "gnome" && preview && isGnomePreview(preview) ? preview : undefined;
  const startScore = testBuild ? practiceStart(start) : undefined;
  // And Shooter, Hop, Garden Dash, Crossing, Slicer, Snakes or Stack on a practice run that plays itself and ends (?autoplay=600), for checks.
  const autoplayTo = testBuild ? practiceStart(autoplay) : undefined;
  // And Garden Dash on a practice run for the checks: the corners left to the
  // driver (?drill=corners), a first stretch with nothing on it for the
  // lane checks (?drill=lanes), in slow motion (?slow=0.2; in the corner
  // drill, only in the turn zones).
  const slowTo = Number(slow);
  const chaseDrill =
    testBuild && game === "chase" && (drill === "corners" || drill === "lanes" || slow !== undefined)
      ? { corners: drill === "corners", lanes: drill === "lanes", slow: Number.isFinite(slowTo) && slowTo > 0 && slowTo <= 1 ? slowTo : 1 }
      : undefined;
  // And Garden Dash with a frame meter (?meter=1): how long each frame took, shown when the run ends.
  const chaseMeter = testBuild && game === "chase" && meter === "1";
  // And Garden Dash drawn with Skia, which is off by default (?renderer=skia), or with views (?renderer=views), to compare the two.
  const chaseRenderer = testBuild && game === "chase" && (renderer === "skia" || renderer === "views") ? renderer : undefined;
  // And a Garden Dash practice run that starts where the run goes this fast (?speed=50), to time its frames there.
  const speedTo = Number(speed);
  // And Garden Dash's less-animation scene, whatever the World's setting (?calm=1).
  const chaseCalm = testBuild && game === "chase" && calm === "1" ? true : undefined;
  const chaseSpeed = testBuild && game === "chase" && speed !== undefined && Number.isFinite(speedTo) && speedTo > 0 && speedTo <= 80 ? speedTo : undefined;
  // The leaderboard opens on top of the game; the game waits behind it.
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );
  // There's no swipe back from a game (see the root layout). During a run,
  // the browser's back is held until the player confirms in the game's own
  // dialog, the same as the back button.
  const navigation = useNavigation();
  const [playing, setPlaying] = useState(false);
  const [leaveAsks, setLeaveAsks] = useState(0);
  const blocked = useRef<Parameters<typeof navigation.dispatch>[0] | null>(null);
  const disablePrevention = usePreventRemove(playing, ({ data }) => {
    blocked.current = data.action;
    setLeaveAsks((n) => n + 1);
  });
  const exit = () => {
    const action = blocked.current;
    blocked.current = null;
    disablePrevention();
    if (action) navigation.dispatch(action);
    else backOr(router, "/games");
  };
  const onStay = useCallback(() => {
    blocked.current = null;
  }, []);
  // On the Games list as playing this game while it's in front.
  useMarkPlaying(isGameId(game) ? game : null, focused);
  // Another game's Play takes this one's place, so back from it still lands where this one was opened from.
  const leaderboard = useInGameLeaderboard(isGameId(game) ? game : null, {
    onLeave: exit,
    // Asked about already, by the game or because its run is over: nothing to hold.
    onPlayOther: (next) => {
      disablePrevention();
      router.replace({ pathname: "/games/[game]", params: { game: next } });
    },
  });
  const screens = useGameScreens();
  if (!isGameId(game)) return <Redirect href="/games" />;
  if (!screens) return <LoadingState />;
  const Game = screens[game];
  return (
    <BoardPeekProvider value={leaderboard.peek}>
    <Game
      key={leaderboard.run}
      active={focused && !leaderboard.shown}
      preview={previewKinds.length ? previewKinds : undefined}
      scene={scene}
      hopScene={hopScene}
      chaseScene={chaseScene}
      crossingScene={crossingScene}
      flappyScene={flappyScene}
      shooterScene={shooterScene}
      shooterMeter={shooterMeter}
      slicerScene={slicerScene}
      hang={hangStart}
      slicerWave={slicerWave}
      snakesScene={snakesScene}
      doublesDrill={doublesDrill}
      harvestScene={harvestScene}
      harvestDrill={harvestDrill}
      harvestMeter={harvestMeter}
      autoplay={autoplayTo}
      chaseDrill={chaseDrill}
      chaseMeter={chaseMeter}
      chaseRenderer={chaseRenderer}
      chaseSpeed={chaseSpeed}
      chaseCalm={chaseCalm}
      slow={gnomeSlow}
      gnomeScene={gnomeScene}
      startScore={startScore}
      guard={{ onPlayingChange: setPlaying, leaveAsks, onStay }}
      onExit={exit}
      onLeaderboard={leaderboard.open}
    />
    {leaderboard.overlay}
    </BoardPeekProvider>
  );
}
