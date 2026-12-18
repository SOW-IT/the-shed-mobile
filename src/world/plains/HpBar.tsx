import { memo, useEffect, useRef } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import Reanimated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { plains as colours } from "../palette";
import { drainAt, drainLasts, dropShare, keepShare, planDrain, restingAt, type DrainPlan } from "./hpDrain";

export const LABEL_TO_HP_BAR = 18;

/**
 * An HP bar's fill (and with `trail`, its faded lost part) easing to `share` as `hpDrain.ts` plans it. `from`: the share
 * it starts at, when that isn't `share` (a corpse's bar, draining from where the monster's was). The plan is set once a
 * change; the styles read it on Reanimated's clock, so a hit costs one React render of the bar, not one a frame.
 */
export const useHpDrain = (share: number, trail: boolean, from?: number) => {
  const start = from ?? share;
  const plan = useSharedValue<DrainPlan>(restingAt(start));
  const clock = useSharedValue(0);
  const began = useRef<{ at: number; plan: DrainPlan; share: number }>({ at: 0, plan: restingAt(start), share: start });
  useEffect(() => {
    const was = began.current;
    if (share === was.share) return;
    const now = Date.now();
    const next = planDrain(drainAt(was.plan, now - was.at), share, trail);
    began.current = { at: now, plan: next, share };
    const lasts = drainLasts(next);
    cancelAnimation(clock);
    plan.value = next;
    clock.value = 0;
    clock.value = withTiming(lasts, { duration: lasts, easing: Easing.linear });
  }, [share, trail, plan, clock]);
  useEffect(() => () => cancelAnimation(clock), [clock]);
  const fill = useAnimatedStyle((): ViewStyle => ({ width: `${100 * drainAt(plan.value, clock.value).fill}%` }));
  const lost = useAnimatedStyle((): ViewStyle => {
    const shown = drainAt(plan.value, clock.value);
    return { left: `${100 * shown.fill}%`, width: `${100 * (shown.lag - shown.fill)}%` };
  });
  return { fill, lost };
};

/**
 * The bar over a monster's or another fighter's head. A monster's (`monster`, its id) eases down with no faded part,
 * and keeps its last share for its corpse; a fighter's (`trail`) keeps the lost part faded for a moment.
 */
export const HpBar = memo(function HpBar({ k, x = 0, top, share, boss = false, trail = false, monster, from, testID }: { k: number; x?: number; top: number; share: number; boss?: boolean; trail?: boolean; monster?: number; from?: number; testID?: string }) {
  const width = (boss ? 1.3 : 0.7) * k;
  const { fill, lost } = useHpDrain(share, trail, from);
  useEffect(() => {
    if (monster !== undefined) keepShare(monster, share);
  }, [monster, share]);
  useEffect(() => {
    if (monster === undefined) return;
    return () => dropShare(monster);
  }, [monster]);
  return (
    <View style={[styles.track, { left: x - width / 2, top, width }]} testID={testID}>
      <Reanimated.View style={[styles.fill, fill]} />
      {trail ? <Reanimated.View style={[styles.lost, lost]} testID={testID ? `${testID}-lost` : undefined} /> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  track: { position: "absolute", height: 6, borderRadius: 3, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colours.monsterTrack, backgroundColor: colours.monsterTrack, overflow: "hidden" },
  fill: { height: "100%", backgroundColor: colours.hp, borderTopWidth: 1, borderTopColor: colours.hpShine },
  lost: { position: "absolute", top: 0, bottom: 0, backgroundColor: colours.hpLost },
});
