import { memo, useCallback, useState } from "react";
import { Image, Platform, StyleSheet, View, type ImageStyle, type StyleProp } from "react-native";

/** Pictures that have loaded once: they show at once from then on. */
const seen = new Set<number>();

/**
 * Whether a picture can be seen yet, and what its Image calls when it can. A
 * phone has every picture in the app, so only the web ever has to wait for one.
 */
export const usePicture = (source: number) => {
  // Which picture has come, not just that one has: a piece can turn into another.
  const [shown, setShown] = useState<number | null>(null);
  const ready = Platform.OS !== "web" || shown === source || seen.has(source);
  const loaded = useCallback(() => {
    seen.add(source);
    setShown(source);
  }, [source]);
  return { ready, onLoad: ready ? undefined : loaded };
};

/** Loads a game's pictures as it opens, unseen, not when each piece first comes on. */
export const Preload = memo(function Preload({ sources }: { sources: readonly number[] }) {
  return (
    <View style={styles.unseen} pointerEvents="none" aria-hidden>
      {sources.map((source) => (
        <Image key={source} source={source} fadeDuration={0} onLoad={() => seen.add(source)} />
      ))}
    </View>
  );
});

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

const styles = StyleSheet.create({
  unseen: { position: "absolute", width: 0, height: 0, overflow: "hidden", opacity: 0 },
});
