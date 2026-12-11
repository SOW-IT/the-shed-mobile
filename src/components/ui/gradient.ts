import { Platform, type ViewStyle } from "react-native";

export const gradientStyle = (gradient: string): ViewStyle =>
  (Platform.OS === "web"
    ? { backgroundImage: gradient }
    : { experimental_backgroundImage: gradient });
