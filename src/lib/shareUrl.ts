import { appLinkForScheme } from "@shared/appLinks";
import { appScheme } from "@/hooks/useReportAppVersion";
import { Platform, Share } from "react-native";

export const webOrigin = (): string =>
  Platform.OS === "web" && typeof window !== "undefined"
    ? window.location.origin
    : appLinkForScheme(appScheme()).web;

export const shareUrl = async (url: string): Promise<"copied" | "shared" | "failed"> => {
  try {
    if (Platform.OS === "web") {
      await navigator.clipboard.writeText(url);
      return "copied";
    }
    await Share.share(Platform.OS === "ios" ? { url } : { message: url });
    return "shared";
  } catch {
    return "failed";
  }
};
