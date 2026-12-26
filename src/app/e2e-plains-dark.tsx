import { Redirect, useFocusEffect, useLocalSearchParams } from "expo-router";
import { lazy, Suspense, useCallback, useState } from "react";
import { LoadingState } from "@/components/ui";
import { E2E_BUILD } from "@/env";

const E2E_ENABLED = __DEV__ || E2E_BUILD;

const DarkTestField = lazy(() => import("@/world/worldLoad").then((m) => ({ default: m.DarkTestField })));

/**
 * The Caverns' dark on a map that exists only here, for checks, screenshots and speed readings. In a build people use,
 * this goes home. `?scene=` picks what stands where (darkTest.ts), `light=` sets "Cave light" (`bright` or `normal`), `walk=1` walks a lap, and `unlit=1` draws the same
 * scene as a map that isn't dark and `hard=1` with hard-edged lights and `lamps=off` with every crystal unlit, to compare.
 * `mood=off` draws The Mountains 3 without its light, `air=off` a lit map with nothing in its air, `watch=1` lets a phone that
 * falls behind go without some of it, and `at=` holds a bench scene at one moment.
 * `scene=bench-skill-<skill>-<map>` plays one skill over and over, at `rank=`, `bench-raid-<map>` four players' at once,
 * `bench-rota-<map>` four players going through all of theirs and `bench-duel-<map>` one player and five monsters (`part=`). `bench-mini-<map>` stands its mini boss up, hit and dying. `under=` draws a skill under a warning.
 * `show=1` puts a bench scene's reading on the screen in words, to read it on a phone in the hand.
 */
export default function E2ePlainsDark() {
  const { scene, light, walk, unlit, hard, lamps, mood, air, watch, at, rank, part, under, show } = useLocalSearchParams<{ show?: string; scene?: string; light?: string; walk?: string; unlit?: string; hard?: string; lamps?: string; mood?: string; air?: string; watch?: string; at?: string; rank?: string; part?: string; under?: string }>();
  // Drawn only while in front. Each link opens another of these over the last, and one left drawing under the next
  // screen kept the phone sideways: the check after plains-dark couldn't sign out, Maestro reading nothing (#935).
  const [inFront, setInFront] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setInFront(true);
      return () => setInFront(false);
    }, []),
  );
  if (!E2E_ENABLED) return <Redirect href="/" />;
  if (!inFront) return null;
  return (
    <Suspense fallback={<LoadingState />}>
      <DarkTestField asked={scene} light={light} walking={walk === "1"} unlit={unlit === "1"} hard={hard === "1"} lampsOut={lamps === "off"} plain={mood === "off"} airless={air === "off"} watch={watch === "1"} show={show === "1"} part={part === undefined ? undefined : Number(part)} under={under} rank={rank === undefined ? undefined : Number(rank)} at={at === undefined ? undefined : Number(at)} />
    </Suspense>
  );
}
