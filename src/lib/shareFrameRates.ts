import Constants from "expo-constants";
import * as Device from "expo-device";
import { Platform, Share } from "react-native";
import { frameLog } from "./frameRate";
import { notify } from "./notify";

export const shareFrameRates = () => {
  const places = frameLog.report();
  if (places.length === 0) return notify("No frame rates yet", "Play for a few seconds with the frame rate showing, then share.");
  const phone = [Device.modelId ?? Device.modelName, Platform.OS === "web" ? "web" : `${Platform.OS} ${Platform.Version}`, `SHED ${Constants.expoConfig?.version ?? "unknown"}`, `screen reached ${frameLog.topRate() ?? "under 60"} Hz`].filter(Boolean).join(", ");
  const message = [phone, ...places].join("\n\n");
  if (Platform.OS !== "web") return void Share.share({ message }).catch(() => {});
  if (!navigator.clipboard) return notify("Frame rates", message);
  void navigator.clipboard.writeText(message).then(
    () => notify("Frame rates copied", "Paste them wherever you want to send them."),
    () => notify("Frame rates", message)
  );
};
