import Constants from "expo-constants";
import * as Device from "expo-device";
import { Platform, Share } from "react-native";
import { frameLog } from "./frameRate";
import { notify } from "./notify";

export const shareFrameRates = () => {
  const places = frameLog.report();
  if (places.length === 0) return notify("No frame rates yet", "Play for a few seconds with the frame rate showing, then share.");
  const phone = [Device.modelId ?? Device.modelName, `${Platform.OS} ${Platform.Version}`, `SHED ${Constants.expoConfig?.version ?? "unknown"}`].filter(Boolean).join(", ");
  void Share.share({ message: [phone, ...places].join("\n\n") }).catch(() => {});
};
