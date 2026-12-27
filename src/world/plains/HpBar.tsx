import { memo, useEffect, useState } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import Reanimated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { plains as colours } from "../palette";
import { drainAt, drainDriver, drainLasts, dropBar, keepBar, restingAt, type DrainPlan, type Drop } from "./hpDrain";

export const LABEL_TO_HP_BAR = 18;

/**
 * An HP bar's fill (and its faded lost part, on a `trail` loss) easing to `share` as `hpDrain.ts` plans it. `still`: a
 * bar whose share already moves every frame (a corpse's), drawn as given. The plan is set once a change; the styles
 * read it on Reanimated's clock, so a hit costs one React render of the bar, not one a frame. With Reduce Motion every
 * change snaps.
 */
export const useHpDrain = (share: number, drop: Drop, still = false) => {
  const reduced = useReducedMotion();
  const [driver] = useState(() => drainDriver(share));
  const plan = useSharedValue<DrainPlan>(restingAt(share));
  const clock = useSharedValue(0);
  useEffect(() => {
    const next = driver.to(share, drop, Date.now(), still || reduced);
    if (!next) return;
    const lasts = drainLasts(next);
    cancelAnimation(clock);
    // One write the UI thread reads at once: the plan with its clock back at 0, then the clock runs on.
    plan.value = next;
    clock.value = 0;
    if (lasts > 0) clock.value = withTiming(lasts, { duration: lasts, easing: Easing.linear });
    // A new `drop` alone moves nothing: the driver plans only a change of share.
  }, [share, drop, still, reduced, driver, plan, clock]);
  useEffect(() => () => cancelAnimation(clock), [clock]);
  const fill = useAnimatedStyle((): ViewStyle => ({ width: `${100 * drainAt(plan.value, clock.value).fill}%` }));
  const lost = useAnimatedStyle((): ViewStyle => {
    const shown = drainAt(plan.value, clock.value);
    return { left: `${100 * shown.fill}%`, width: `${100 * (shown.lag - shown.fill)}%` };
  });
  return { fill, lost, driver };
};

/**
 * The bar over a monster's or another fighter's head: it eases down with no faded part (Daniel: the faded part is for
 * your own HP). A monster's (`monster`, its id) lends what it shows to its corpse's bar; a corpse's is `still`.
 */
export const HpBar = memo(function HpBar({ k, x = 0, top, share, boss = false, mini = false, monster, still = false, testID }: { k: number; x?: number; top: number; share: number; boss?: boolean; mini?: boolean; monster?: number; still?: boolean; testID?: string }) {
  const width = (boss ? 1.3 : mini ? 1 : 0.7) * k;
  const { fill, driver } = useHpDrain(share, "ease", still);
  useEffect(() => {
    if (monster === undefined) return;
    keepBar(monster, driver);
    return () => dropBar(monster, driver);
  }, [monster, driver]);
  return (
    <View style={[styles.track, { left: x - width / 2, top, width }]} testID={testID}>
      <Reanimated.View style={[styles.fill, fill]} testID="plains-hp-fill" />
    </View>
  );
});

const styles = StyleSheet.create({
  track: { position: "absolute", height: 6, borderRadius: 3, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colours.monsterTrack, backgroundColor: colours.monsterTrack, overflow: "hidden" },
  fill: { height: "100%", backgroundColor: colours.hp, borderTopWidth: 1, borderTopColor: colours.hpShine },
});
