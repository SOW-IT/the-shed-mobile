import { memo } from "react";
import { Image, type ImageStyle } from "react-native";
import { useMood } from "./Mood";
import { FOOT_SHADE, SUN_SHADE } from "./plainsArt";

const SUN_PICTURE = { width: 192, height: 72, footX: 74, footY: 29, footWide: 100 };

const overhead = (width: number): ImageStyle => ({ position: "absolute", left: -width * 0.59, top: -width * 0.14, width: width * 1.18, height: width * 0.28 });

const fromTheSun = (width: number): ImageStyle => {
  const scale = width / SUN_PICTURE.footWide;
  const [x, y] = [SUN_PICTURE.footX * scale, SUN_PICTURE.footY * scale];
  return { position: "absolute", left: -x, top: -y, width: SUN_PICTURE.width * scale, height: SUN_PICTURE.height * scale, transformOrigin: [x, y, 0] };
};

export const useFootShade = () => {
  const mood = useMood();
  return mood?.art.ground === null ? { source: FOOT_SHADE, under: overhead } : { source: SUN_SHADE, under: fromTheSun };
};

const PERSON_WIDE = 0.78;

export const PersonShade = memo(function PersonShade({ k, x, y, share = 1 }: { k: number; x: number; y: number; share?: number }) {
  const { source, under } = useFootShade();
  return <Image source={source} resizeMode="stretch" style={[under(PERSON_WIDE * k), { transform: [{ translateX: x }, { translateY: y }, { scale: share }] }]} testID="plains-person-shadow" />;
});
