import { Image, Platform, View, type ImageSourcePropType } from "react-native";
import { AIR_TILE, airTiles } from "./airTiles";

type AirPictureProps = { picture: ImageSourcePropType; width: number; height: number; opacity: number; testID: string };

const RepeatedPicture = ({ picture, width, height, opacity, testID }: AirPictureProps) => <Image source={picture} resizeMode="repeat" style={{ width, height, opacity }} testID={testID} />;

const TiledPicture = ({ picture, width, height, opacity, testID }: AirPictureProps) => (
  <View style={{ width, height }} testID={testID}>
    {airTiles(width, height).map(({ left, top }) => (
      <Image key={`${left},${top}`} source={picture} fadeDuration={0} style={{ position: "absolute", left, top, width: AIR_TILE, height: AIR_TILE, opacity }} />
    ))}
  </View>
);

export const AirPicture = Platform.OS === "android" ? TiledPicture : RepeatedPicture;
