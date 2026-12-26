import { memo, useMemo, type ReactNode } from "react";
import { Image, StyleSheet, View, type ImageSourcePropType, type ImageStyle } from "react-native";
import Reanimated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { artOf, CAVE_REACH, MONSTERS, type MonsterKind, type PlainsMap } from "@shared/plains";
import { plains as colours } from "../palette";
import { useWorldSetting } from "../settings";
import { CAVE_LIGHT, castOpacity, lampGlow, lightAt, lightsOf, nameOpacity, puddleGlow, spellLightsOf, type DarkField, type Lamp, type Light } from "./caveLight";
import { useDrawn, useEasedFrame, useTicked } from "./drawn";
import { perFrame, sameList, useFrame, type Frames } from "./frames";
import type { Mood } from "./Mood";
import { depthOf, inView, TILT, type PlainsCamera } from "./plainsCamera";
import type { FieldView } from "./usePlainsRoom";

const EDGE_ART = require("../../../assets/images/plains/light-edge.png") as ImageSourcePropType;
const CRYSTAL_HALO = require("../../../assets/images/plains/crystal-halo.png") as ImageSourcePropType;
const CRYSTAL_ART = require("../../../assets/images/plains/dark-crystal.png") as ImageSourcePropType;
const CRYSTAL_LIT_ART = require("../../../assets/images/plains/dark-crystal-lit.png") as ImageSourcePropType;

/** How dark a map is drawn just now: its field, the "Cave light" setting and the battery saver. */
export type Dark = {
  field: DarkField;
  ground: number;
  reach: number;
  calm: boolean;
  /** Whether lights fade out at their edges. Without it each is a plain oval, which is cheaper to draw. */
  soft: boolean;
  spells: (view: FieldView) => readonly Light[];
  /** Whether a monster in the dark is faint enough to need its eyes drawn over it. */
  eyes: boolean;
  /** `kind`: a monster's, for one that glows (the glow-worm), which is seen anywhere. */
  seen: (view: FieldView, at: { x: number; z: number }, monster?: MonsterKind) => number;
  named: (view: FieldView, at: { x: number; z: number }, monster?: MonsterKind) => number;
};

/** A monster that glows (the glow-worm) or is a light (the cave wisp) is seen anywhere. */
const glows = (monster: MonsterKind | undefined) => monster !== undefined && (MONSTERS[monster].glows === true || MONSTERS[monster].light !== undefined);

const CALM_CHECK_MS = 100;
const FAINT = 0.5;
const NO_LIGHTS: readonly Light[] = [];

export const useDark = (field: DarkField | null, calm: boolean, soft = !calm, mood: Pick<Mood, "calm" | "lighting"> | null = null): Dark | null => {
  const [caveLight] = useWorldSetting("plainsCaveLight");
  return useMemo(() => {
    if (!field) return null;
    const { ground, cast, reach } = CAVE_LIGHT[caveLight];
    const spells = mood && !mood.calm ? perFrame((view: FieldView) => spellLightsOf(mood.lighting(view).lights)) : () => NO_LIGHTS;
    const fresh = perFrame((view: FieldView) => lightsOf(field, view, reach, calm, spells(view)));
    let held: { step: number; lights: Light[] } | null = null;
    const lights = (view: FieldView) => {
      if (!calm) return fresh(view);
      const step = Math.floor(view.now / CALM_CHECK_MS);
      if (held?.step !== step) held = { step, lights: fresh(view) };
      return held.lights;
    };
    return {
      field,
      ground,
      reach,
      calm,
      soft,
      spells,
      eyes: cast < FAINT,
      seen: (view, at, monster) => (glows(monster) ? 1 : castOpacity(lightAt(lights(view), at), cast, calm)),
      named: (view, at, monster) => (glows(monster) ? 1 : nameOpacity(lightAt(lights(view), at), calm)),
    };
  }, [field, caveLight, calm, soft, mood]);
};

const pictureBox = (cam: PlainsCamera, map: PlainsMap) => {
  const art = artOf(map);
  const topLeft = cam.project([art.minX, 0, art.minZ]);
  const bottomRight = cam.project([art.maxX, 0, art.maxZ]);
  return { left: topLeft.x, top: topLeft.y, width: bottomRight.x - topLeft.x, height: bottomRight.y - topLeft.y };
};

/**
 * What a light shows: the same picture, undimmed. The window round it is a circle squashed by the ground's tilt, so the
 * picture inside is laid out stretched by as much, and the two line up to the pixel.
 */
const Lit = ({ cam, dark, at }: { cam: PlainsCamera; dark: Dark; at?: { x: number; y: number } }) => {
  const box = pictureBox(cam, dark.field.map);
  const spot = at ?? { x: 0, y: 0 };
  return <Image source={dark.field.picture} resizeMode="stretch" style={[styles.at, { left: box.left - spot.x, top: (box.top - spot.y) / TILT, width: box.width, height: box.height / TILT }]} />;
};

/** The soft edge: the dark's own colour, as strong at the rim as it is on the ground outside, so there is no seam. */
const Edge = ({ dark, radius }: { dark: Dark; radius: number }) => (dark.soft ? <Image source={EDGE_ART} resizeMode="stretch" style={[styles.at, { left: 0, top: 0, width: 2 * radius, height: 2 * radius, opacity: 1 - dark.ground }]} /> : null);

/**
 * The window itself, its middle at its own origin. A soft one has a thin rim of the dark's colour outside the picture:
 * blending by the lighter of the two hides it, and with it the pale hairline the clipped picture's own edge left.
 */
const RIM = 2;
const windowOf = (radius: number, soft: boolean) => {
  const out = soft ? radius + RIM : radius;
  return [styles.window, soft ? styles.adds : null, { left: -out, top: -out, width: 2 * out, height: 2 * out, borderRadius: out }];
};

/** A crystal's light, or the daylight at a cave's mouth. It stands still: lit, it costs nothing a frame. */
const LampLight = memo(function LampLight({ cam, dark, lamp, opacity }: { cam: PlainsCamera; dark: Dark; lamp: Lamp; opacity: SharedValue<number> }) {
  const burning = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const at = cam.project([lamp.x, 0, lamp.z]);
  const radius = lamp.reach * cam.k;
  return (
    <Reanimated.View style={[windowOf(radius, dark.soft), { transform: [{ translateX: at.x }, { translateY: at.y }, { scaleY: TILT }] }, burning]} testID={`plains-light-${lamp.id}`}>
      <View style={[styles.at, { left: radius, top: radius }]}>
        <Lit cam={cam} dark={dark} at={at} />
      </View>
      <Edge dark={dark} radius={radius} />
    </Reanimated.View>
  );
});

const glowOf = (dark: Dark, n: number) => (view: FieldView | null) => (view ? lampGlow(dark.field.litUntil(view)[n] ?? 0, view.now, dark.calm) : 0);

const FadingLamp = (props: { frames: Frames<FieldView>; cam: PlainsCamera; dark: Dark; lamp: Lamp; n: number }) => {
  const opacity = useEasedFrame(props.frames, glowOf(props.dark, props.n));
  return <LampLight cam={props.cam} dark={props.dark} lamp={props.lamp} opacity={opacity} />;
};

const SteadyLamp = (props: { frames: Frames<FieldView>; cam: PlainsCamera; dark: Dark; lamp: Lamp; n: number }) => {
  const opacity = useTicked(props.frames, glowOf(props.dark, props.n));
  return <LampLight cam={props.cam} dark={props.dark} lamp={props.lamp} opacity={opacity} />;
};

/** How far past the picture the dark goes on, for where the view follows you past its bottom edge. */
const PAST_THE_EDGE = 4;

const OUT_OF_SIGHT = { x: 0, y: 0, shown: 0, size: 1 };

type Shining = { x: number; z: number; glow: number; size?: number };

/** A light that moves or comes and goes: two transforms in a frame it moves in, and none while it stays put. */
const MovingLight = ({ frames, cam, dark, reach, find, testID, children }: { frames: Frames<FieldView>; cam: PlainsCamera; dark: Dark; reach: number; find: (view: FieldView) => Shining | null; testID: string; children?: ReactNode }) => {
  const place = useDrawn(frames, (view) => {
    const light = view ? find(view) : null;
    if (!light) return OUT_OF_SIGHT;
    const { x, y } = cam.project([light.x, 0, light.z]);
    return { x, y, shown: light.glow, size: light.size ?? 1 };
  });
  const moved = useAnimatedStyle(() => ({ opacity: place.value.shown, transform: [{ translateX: place.value.x }, { translateY: place.value.y }, { scaleX: place.value.size }, { scaleY: place.value.size * TILT }] }));
  const held = useAnimatedStyle(() => ({ transform: [{ scale: 1 / place.value.size }, { translateX: -place.value.x }, { translateY: -place.value.y / TILT }] }));
  const radius = reach * cam.k;
  return (
    <Reanimated.View style={[windowOf(radius, dark.soft), moved]} testID={testID}>
      <Reanimated.View style={[styles.at, { left: radius, top: radius }, held]}>
        <Lit cam={cam} dark={dark} />
      </Reanimated.View>
      {children}
      <Edge dark={dark} radius={radius} />
    </Reanimated.View>
  );
};

/** The light someone carries. */
const CarriedLight = ({ frames, cam, dark, id }: { frames: Frames<FieldView>; cam: PlainsCamera; dark: Dark; id: string }) => {
  const find = (view: FieldView): Shining | null => {
    const who = view.me.id === id ? view.me : view.others.find((other) => other.id === id);
    return who ? { x: who.x, z: who.z, glow: 1 } : null;
  };
  return <MovingLight frames={frames} cam={cam} dark={dark} reach={dark.reach} find={find} testID="plains-light-carried" />;
};

const SPELL_REACH = 4;

const SpellLight = ({ frames, cam, dark, n }: { frames: Frames<FieldView>; cam: PlainsCamera; dark: Dark; n: number }) => {
  const find = (view: FieldView): Shining | null => {
    const light = dark.spells(view)[n];
    return light ? { x: light.x, z: light.z, glow: light.glow, size: light.reach / SPELL_REACH } : null;
  };
  return <MovingLight frames={frames} cam={cam} dark={dark} reach={SPELL_REACH} find={find} testID="plains-light-spell" />;
};

const PUDDLE_SIZE = 0.7;

/** A beaten glow-worm's puddle: a little pool of glow, and its light round it, going out after `PUDDLE_MS`. */
const PuddleLight = ({ frames, cam, dark, id }: { frames: Frames<FieldView>; cam: PlainsCamera; dark: Dark; id: number }) => {
  const find = (view: FieldView): Shining | null => {
    const puddle = view.effects.find((effect) => effect.id === id && effect.kind === "puddle");
    return puddle && puddle.kind === "puddle" ? { x: puddle.x, z: puddle.z, glow: puddleGlow(puddle, view.now, dark.calm) } : null;
  };
  const radius = CAVE_REACH.puddle * cam.k;
  const pool = PUDDLE_SIZE * cam.k;
  return (
    <MovingLight frames={frames} cam={cam} dark={dark} reach={CAVE_REACH.puddle} find={find} testID="plains-light-puddle">
      <View style={[styles.pool, { left: radius - pool, top: radius - pool, width: 2 * pool, height: 2 * pool, borderRadius: pool }]} />
    </MovingLight>
  );
};

/**
 * The ground of a dark map: its picture dimmed towards navy, and over it a round window onto the same picture undimmed
 * for every light. The windows blend by the lighter of the two, so where lights meet the ground is as bright as the
 * brighter one makes it and neither draws its dark rim over the other.
 */
export const DarkGround = ({ frames, cam, sight, dark, depth }: { frames: Frames<FieldView>; cam: PlainsCamera; sight: (view: FieldView | null) => PlainsCamera | null; dark: Dark; depth: number }) => {
  const carried = useFrame(
    frames,
    (view) => {
      const looking = sight(view);
      return view && looking ? [view.me, ...view.others].filter((who) => inView(looking, who, dark.reach, dark.reach)).map((who) => who.id) : [];
    },
    sameList
  );
  const puddles = useFrame(frames, (view) => (view ? view.effects.flatMap((effect) => (effect.kind === "puddle" ? [effect.id] : [])) : []), sameList);
  const spells = useFrame(frames, (view) => (view ? dark.spells(view).map((_, n) => n) : []), sameList);
  const LampView = dark.calm ? SteadyLamp : FadingLamp;
  const box = pictureBox(cam, dark.field.map);
  const past = PAST_THE_EDGE * cam.k;
  return (
    <View pointerEvents="none" style={[styles.ground, { zIndex: depth }]} testID="plains-dark">
      <View style={[styles.under, { left: box.left - past, top: box.top - past, width: box.width + 2 * past, height: box.height + 2 * past }]} />
      <Image source={dark.field.picture} resizeMode="stretch" style={[styles.at, box, { opacity: dark.ground }]} testID="plains-dark-ground" />
      {/* Right beside the ground, not in a view of their own: on web that view would be what they blend with. */}
      {dark.field.lamps.map((lamp, n) => (
        <LampView key={lamp.id} frames={frames} cam={cam} dark={dark} lamp={lamp} n={n} />
      ))}
      {carried.map((id) => (
        <CarriedLight key={id} frames={frames} cam={cam} dark={dark} id={id} />
      ))}
      {puddles.map((id) => (
        <PuddleLight key={id} frames={frames} cam={cam} dark={dark} id={id} />
      ))}
      {spells.map((n) => (
        <SpellLight key={n} frames={frames} cam={cam} dark={dark} n={n} />
      ))}
    </View>
  );
};

const CRYSTAL_WIDTH = 1.15;
const CRYSTAL_ASPECT = 384 / 300;

const CrystalArt = memo(function CrystalArt({ cam, lamp, lit }: { cam: PlainsCamera; lamp: Lamp; lit: boolean }) {
  const at = cam.project([lamp.x, 0, lamp.z]);
  const width = CRYSTAL_WIDTH * cam.k;
  const height = width * CRYSTAL_ASPECT;
  // A step behind anyone level with it: someone beside a crystal stands in front of it, not under it.
  const art: ImageStyle = { position: "absolute", left: at.x - width / 2, top: at.y - height * 0.95, width, height, zIndex: depthOf(lamp.z) - 1 };
  return (
    <>
      {lit ? (
        <Image pointerEvents="none" source={CRYSTAL_HALO} resizeMode="stretch"
          style={{ ...art, left: at.x - width * 1.25, top: at.y - height * 1.3, width: width * 2.5, height: height * 1.7 }} />
      ) : null}
      <Image source={lit ? CRYSTAL_LIT_ART : CRYSTAL_ART} style={art} testID={lit ? "plains-crystal-lit" : "plains-crystal"} />
    </>
  );
});

/** The crystals themselves, among the trees and monsters. One that isn't lit is drawn dim but whole: you have to find it to hit it. */
export const Crystals = ({ frames, cam, dark }: { frames: Frames<FieldView>; cam: PlainsCamera; dark: Dark }) => {
  const lit = useFrame(frames, (view) => (view ? dark.field.litUntil(view).map((until) => until > view.now) : []), sameList);
  return (
    <>
      {dark.field.lamps.map((lamp, n) => (lamp.kind === "crystal" ? <CrystalArt key={lamp.id} cam={cam} lamp={lamp} lit={lit[n] ?? false} /> : null))}
    </>
  );
};

const styles = StyleSheet.create({
  at: { position: "absolute" },
  ground: { position: "absolute", left: 0, top: 0, isolation: "isolate" },
  under: { position: "absolute", backgroundColor: colours.dark },
  window: { position: "absolute", overflow: "hidden" },
  adds: { mixBlendMode: "lighten", borderWidth: RIM, borderColor: colours.dark },
  pool: { position: "absolute", backgroundColor: colours.glow, opacity: 0.55 },
});
