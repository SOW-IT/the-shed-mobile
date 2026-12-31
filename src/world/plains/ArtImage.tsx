import { Image, StyleSheet, View, type ImageStyle, type StyleProp, type ViewStyle } from "react-native";
import { isCell, PART_STYLES, type Picture } from "./litSheets";

type ArtImageProps = { picture: Picture; style: StyleProp<ImageStyle>; tint?: string; resizeMode?: "contain" | "stretch"; testID?: string; accessibilityLabel?: string };

export const ArtImage = ({ picture, style, tint, resizeMode, testID, accessibilityLabel }: ArtImageProps) => {
  if (!isCell(picture)) return <Image source={picture} style={style} tintColor={tint} resizeMode={resizeMode} testID={testID} accessibilityLabel={accessibilityLabel} />;
  return (
    <View style={[style as StyleProp<ViewStyle>, styles.cut]} testID={testID} accessibilityLabel={accessibilityLabel}>
      <Image source={picture.sheet} style={PART_STYLES[picture.part]} tintColor={tint} resizeMode="stretch" />
    </View>
  );
};

const styles = StyleSheet.create({ cut: { overflow: "hidden" } });
