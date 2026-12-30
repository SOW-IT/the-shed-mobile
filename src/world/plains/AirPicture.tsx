import { Image, type ImageSourcePropType } from "react-native";

type AirPictureProps = { picture: ImageSourcePropType; width: number; height: number; opacity: number; testID: string };

export const AirPicture = ({ picture, width, height, opacity, testID }: AirPictureProps) => <Image source={picture} resizeMode="repeat" style={{ width, height, opacity }} testID={testID} />;
