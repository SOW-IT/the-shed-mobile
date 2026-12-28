import type { ComponentType } from "react";
import type { GameId } from "../../../shared/games";
import type { LeaveGuard } from "./GameFrame";
import type { PatternKind } from "@/lib/games/runner";
import type { GliderPreview } from "@/lib/games/glider";
import type { HopPreview } from "@/lib/games/hop";
import type { ChasePreview } from "@/lib/games/chase";
import type { CrossingPreview } from "@/lib/games/crossing";
import type { FlappyPreview, HarvestDrill, HarvestPreview, ShooterPreview } from "@/lib/games/previewNames";
import type { SlicerPreview } from "@/lib/games/slicer";
import type { SnakesPreview } from "@/lib/games/snakes";
import type { DoublesDrill } from "@/lib/games/doubles";
import type { GnomePreview } from "@/lib/games/gnome";
import { BeatGame } from "./BeatGame";
import { ChaseGame } from "./ChaseGame";
import { CrossingGame } from "./CrossingGame";
import { DoublesGame } from "./DoublesGame";
import { FlappyGame } from "./FlappyGame";
import { GnomeGame } from "./GnomeGame";
import { GliderGame } from "./GliderGame";
import { HarvestGame } from "./HarvestGame";
import { HopGame } from "./HopGame";
import { RunnerGame } from "./RunnerGame";
import { ShooterGame } from "./ShooterGame";
import { SlicerGame } from "./SlicerGame";
import { SnakesGame } from "./SnakesGame";
import { StackGame } from "./StackGame";

type GameScreenProps = {
  onExit: () => void;
  onLeaderboard?: () => void;
  /** False while another screen is in front: the game pauses and ignores keys. */
  active?: boolean;
  /** Confirms the browser's back during a run, on a route. */
  guard?: LeaveGuard;
  /** Test builds only: Mystic Man's still preview of these patterns. */
  preview?: readonly PatternKind[];
  startScore?: number;
  /** Test builds only: a still moment of a Swoop run. */
  scene?: GliderPreview;
  /** Test builds only: a still moment of a Hop run. */
  hopScene?: HopPreview;
  /** Test builds only: a still moment of a Garden Dash run. */
  chaseScene?: ChasePreview;
  /** Test builds only: a still moment of a Crossing run. */
  crossingScene?: CrossingPreview;
  /** Test builds only: a still moment of a Flap run. */
  flappyScene?: FlappyPreview;
  /** Test builds only: a still moment of a Shooter run. */
  shooterScene?: ShooterPreview;
  /** Test builds only: a Shooter run that times its frames. */
  shooterMeter?: boolean;
  /** Test builds only: a still moment of a Slicer run. */
  slicerScene?: SlicerPreview;
  /** Test builds only: a Slicer practice run that opens with tomatoes hanging still. */
  hang?: boolean;
  /** Test builds only: a Slicer practice run that starts at this wave and logs its frame times. */
  slicerWave?: number;
  /** Test builds only: a still moment of a Snakes run. */
  snakesScene?: SnakesPreview;
  doublesDrill?: DoublesDrill;
  harvestScene?: HarvestPreview;
  harvestDrill?: HarvestDrill;
  harvestMeter?: boolean;
  /** Test builds only: a practice run that plays itself to this score, then ends (Shooter, Hop, Garden Dash, Crossing, Slicer, Snakes and Stack). */
  autoplay?: number;
  /**
   * Test builds only: a Garden Dash practice run for the checks. `corners`
   * dodges everything for you and leaves the corners to you; `slow` runs the
   * clock at that fraction of its speed, for a driver slower than a thumb.
   */
  chaseDrill?: { corners: boolean; lanes?: boolean; slow: number };
  /** Test builds only: a Garden Dash run that times its frames. */
  chaseMeter?: boolean;
  /** Test builds only: Garden Dash drawn with Skia (off by default) or with views, to compare the two. */
  chaseRenderer?: "views" | "skia";
  /** Test builds only: a Garden Dash practice run that starts where the run goes at this speed. */
  chaseSpeed?: number;
  /** Test builds only: Garden Dash's less-animation scene, whatever the setting. */
  chaseCalm?: boolean;
  slow?: boolean;
  gnomeScene?: GnomePreview;
};

export const GAME_SCREENS: Record<GameId, ComponentType<GameScreenProps>> = {
  shooter: ShooterGame,
  runner: RunnerGame,
  flappy: FlappyGame,
  glider: GliderGame,
  hop: HopGame,
  chase: ChaseGame,
  crossing: CrossingGame,
  slicer: SlicerGame,
  snakes: SnakesGame,
  doubles: DoublesGame,
  stack: StackGame,
  beat: BeatGame,
  harvest: HarvestGame,
  gnome: GnomeGame,
};
