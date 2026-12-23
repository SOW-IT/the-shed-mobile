import { Platform } from "react-native";
import { appScheme } from "@/hooks/useReportAppVersion";
import { otaUpdates } from "@/lib/otaUpdates";

/** The staging app (app.config.js), which has a scheme of its own. Never the production one, nor the web. */
export const IS_STAGING = Platform.OS !== "web" && appScheme() === "theshedmobilestaging";

/** Which over-the-air update this is, for staging, whose version number stays put from one branch to the next: when it was made and the start of its id. */
export const updateLabel = (update: { createdAt: Date | null; updateId: string | null; isEmbeddedLaunch?: boolean } | null) => {
  if (!update?.createdAt || !update.updateId || update.isEmbeddedLaunch) return "store build";
  const made = update.createdAt.toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return `update of ${made} (${update.updateId.slice(0, 8)})`;
};

export const stagingUpdate = () => (IS_STAGING ? updateLabel(otaUpdates) : null);
