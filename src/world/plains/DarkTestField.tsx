import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View, type ImageSourcePropType } from "react-native";
import { holdAppChrome } from "@/components/nav/appChrome";
import { Sideways, useSideways } from "@/components/games/Sideways";
import { plains as colours } from "../palette";
import { useBatterySaver, WORLD_SETTINGS } from "../settings";
import { useDark } from "./Dark";
import { darkSceneOf, darkTestField, darkTestView, DARK_TEST_MAP } from "./darkTest";
import { newFrames } from "./frames";
import { MenuPanel } from "./MenuPanel";
import { STAND_IN_LOOK } from "./moveTimeline";
import { FieldStage } from "./PlainsView";
import { SettingsTab } from "./SettingsTab";
import type { FieldView } from "./usePlainsRoom";

const GROUND_ART = require("../../../assets/images/plains/dark-ground.jpg") as ImageSourcePropType;

const nothing = () => undefined;
/** Every visit starts its scene at this moment of the view's clock, so a walk is at the same place on its lap each time. */
const SCENE_EPOCH = 10_000_000;
const NO_BUTTONS = { left: Number.POSITIVE_INFINITY, bottom: 0 };

/** The dark on a map of its own (darkTest.ts), drawn by the game's own field. `unlit` draws the same scene as a map that isn't dark, `hard` the lights without their soft edges, and `lampsOut` with every crystal unlit. */
export const DarkTestField = ({ asked, light, walking, unlit, hard, lampsOut }: { asked: string | undefined; light: string | undefined; walking: boolean; unlit: boolean; hard: boolean; lampsOut: boolean }) => {
  const scene = darkSceneOf(asked);
  const sideways = useSideways(true);
  const [size, setSize] = useState({ width: 0, height: 0, map: DARK_TEST_MAP });
  const [frames] = useState(() => newFrames<FieldView>());
  const calm = useBatterySaver();
  const field = useMemo(() => (unlit ? null : darkTestField(scene, GROUND_ART, lampsOut)), [unlit, scene, lampsOut]);
  const dark = useDark(field, calm, !calm && !hard);
  const [drawn, setDrawn] = useState<string | null>(null);
  useEffect(holdAppChrome, []);
  useEffect(() => {
    if (light === "bright" || light === "normal") WORLD_SETTINGS.plainsCaveLight.set(light);
  }, [light]);
  useEffect(() => {
    let next = 0;
    const start = Date.now();
    const shown = readyId(scene, light, hard);
    const show = () => frames.set(darkTestView(scene, SCENE_EPOCH + Date.now() - start, walking));
    let marked = false;
    const tick = () => {
      show();
      if (!marked) {
        marked = true;
        setDrawn(shown);
      }
      next = requestAnimationFrame(tick);
    };
    show();
    next = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(next);
  }, [frames, scene, walking, light, hard]);
  return (
    <>
      <Sideways turned={sideways.turned}>
        <View style={styles.fill} onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height, map: DARK_TEST_MAP })} testID="plains-dark-test">
          <FieldStage frames={frames} covered={false} size={size} bottomClear={0} bagX={0} map={DARK_TEST_MAP} look={STAND_IN_LOOK} mark={null} buttons={NO_BUTTONS} calm={calm} dark={dark} />
          {scene === "settings" ? (
            <MenuPanel tab="settings" onTab={nothing} skillsWaiting={0} questsReady={0} onClose={nothing}>
              <SettingsTab onEditHud={nothing} caves />
            </MenuPanel>
          ) : null}
        </View>
      </Sideways>
      {/* Outside the field, which the iOS checks can't see into: the scene asked for has drawn its first frame. */}
      {drawn && size.width > 0 ? <View accessible style={styles.ready} testID={drawn} /> : null}
    </>
  );
};

const readyId = (scene: string, light: string | undefined, hard: boolean) => ["plains-dark-ready", scene, light, hard ? "hard" : null].filter(Boolean).join("-");

const styles = StyleSheet.create({ fill: { flex: 1, overflow: "hidden", backgroundColor: colours.dark }, ready: { position: "absolute", left: 0, top: 0, width: 2, height: 2 } });
