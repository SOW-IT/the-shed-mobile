import { LazyGolf } from "@/components/games/LazyGolf";
import { E2E_BUILD } from "@/env";
import { backOr } from "@/lib/goBack";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useLayoutEffect } from "react";
import { courseFor, EIGHTEEN, isGolfDay } from "../../../shared/golf/course";

export default function GolfScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { day, hole } = useLocalSearchParams<{ day?: string; hole?: string }>();
  const testBuild = __DEV__ || E2E_BUILD;
  const testDay = testBuild && day && isGolfDay(day) ? day : undefined;
  const testHole = testBuild && hole ? Number(hole) - 1 : undefined;
  const startHole = testHole !== undefined && Number.isInteger(testHole) && testHole >= 0 && testHole < courseFor(EIGHTEEN).holes.length ? testHole : undefined;
  useLayoutEffect(() => {
    navigation.setOptions({ gestureEnabled: false });
  }, [navigation]);
  return <LazyGolf key={`${testDay}:${startHole}`} onExit={() => backOr(router, "/games")} day={testDay} startHole={startHole} />;
}
