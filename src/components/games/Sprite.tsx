import { Asset } from "expo-asset";
import { memo, useCallback, useEffect, useState } from "react";
import { Image, Platform, type ImageStyle, type StyleProp } from "react-native";

/** Pictures that have loaded once: they show at once from then on. */
const seen = new Set<number>();

/** On web, asks for a game's pictures as it opens, not when each piece first comes on. */
export const usePreloaded = (sources: readonly number[]) =>
  useEffect(() => {
    if (Platform.OS !== "web") return;
    for (const source of sources) {
      Image.prefetch(Asset.fromModule(source).uri).then(
        () => seen.add(source),
        () => undefined // The piece asks again when it's drawn, and is a plain shape until then.
      );
    }
  }, [sources]);

/** Whether a picture can be seen yet, and what its Image calls when it can. */
export const usePicture = (source: number) => {
  const [ready, setReady] = useState(() => seen.has(source));
  const loaded = useCallback(() => {
    seen.add(source);
    setReady(true);
  }, [source]);
  return { ready, onLoad: ready ? undefined : loaded };
};

type SpriteProps = {
  source: number;
  style: StyleProp<ImageStyle>;
  /** Its colour and corners until the picture loads, so a piece that can hit you, or hold you, always shows. */
  plain: ImageStyle;
};

/**
 * The picture of a piece in play, stretched to its box. Give it a new `key`
 * for a new `source`. For a piece that moves every frame, move a View round it
 * and pass the same `style` and `plain` each time, so the picture isn't drawn again.
 */
export const Sprite = memo(function Sprite({ source, style, plain }: SpriteProps) {
  const { ready, onLoad } = usePicture(source);
  return <Image source={source} resizeMode="stretch" fadeDuration={0} style={[style, ready ? null : plain]} onLoad={onLoad} />;
});
