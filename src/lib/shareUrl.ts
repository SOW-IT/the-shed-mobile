import { appLinkForScheme } from "@shared/appLinks";
import { appScheme } from "@/hooks/useReportAppVersion";
import { Platform, Share } from "react-native";

export const webOrigin = (): string =>
  Platform.OS === "web" && typeof window !== "undefined"
    ? window.location.origin
    : appLinkForScheme(appScheme()).web;

const share = async (text: string, content: Parameters<typeof Share.share>[0]): Promise<"copied" | "shared" | "failed"> => {
  try {
    if (Platform.OS === "web") {
      await navigator.clipboard.writeText(text);
      return "copied";
    }
    await Share.share(content);
    return "shared";
  } catch {
    return "failed";
  }
};

export const shareUrl = (url: string) => share(url, Platform.OS === "ios" ? { url } : { message: url });
export const shareText = (text: string) => share(text, { message: text });
