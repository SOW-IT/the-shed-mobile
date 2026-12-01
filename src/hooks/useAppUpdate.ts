import { useQuery } from "convex/react";
import { useEffect, useSyncExternalStore } from "react";
import { Platform } from "react-native";
import { api } from "../../convex/_generated/api";
import { appLinkForScheme, storeHasNewer, updateRouteFor, updateStatusArgs } from "../../shared/appLinks";
import { appScheme, appVersion } from "@/hooks/useReportAppVersion";
import { openExternalLink } from "@/lib/openExternalLink";
import { otaUpdateDriver, otaUpdates, useOtaState } from "@/lib/otaUpdates";
import {
  behindKey,
  behindSnapshot,
  checkKeyFor,
  noteBehind,
  otaBehindKey,
  previewFromSearch,
  seenAtFor,
  subscribeBehind,
  startPreview,
  subscribeUpdatePhase,
  type UpdateDriver,
  updateButtonFor,
  updateButtonState,
  updateNow,
  updatePhase,
} from "@/lib/otaUpdateButton";

const nativePlatform = (): "ios" | "android" | null =>
  Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : null;

const storeName = (platform: "ios" | "android" | null) => (platform === "android" ? "Play Store" : "App Store");

const PREVIEW_FAIL_AFTER_MS = 1500;

const preview = __DEV__ ? previewFromSearch(globalThis.location?.search) : null;
startPreview(preview);

const failLater = () =>
  new Promise<never>((_, reject) => setTimeout(() => reject(new Error("preview")), PREVIEW_FAIL_AFTER_MS));

const previewDriver: UpdateDriver = { fetch: failLater, reload: failLater, isActive: () => true };

export const useAppUpdate = () => {
  const platform = nativePlatform();
  const version = appVersion();
  const link = appLinkForScheme(appScheme());
  const storeUrl = platform === "ios" ? link.iosStore : platform === "android" ? link.androidStore : null;
  const check = useQuery(
    api.appInstalls.updateStatus,
    platform && version && storeUrl ? updateStatusArgs(platform, version, otaUpdates !== null) : "skip"
  );
  const ota = useOtaState();
  const phase = useSyncExternalStore(subscribeUpdatePhase, updatePhase, updatePhase);
  const status = storeUrl ? check?.status : undefined;
  const latest = check?.latest ?? null;
  const target = behindKey(status, latest);
  const checkTarget = checkKeyFor(target, otaBehindKey(version, check?.latestOta));
  const seen = useSyncExternalStore(subscribeBehind, behindSnapshot, behindSnapshot);
  useEffect(() => {
    if (checkTarget) noteBehind(checkTarget);
  }, [checkTarget]);
  const targetSeenAt = target ? seenAtFor(seen, checkTarget) : null;
  const storeNewer = storeHasNewer(version, check?.storeLive);
  const route = target ? updateRouteFor(latest, ota, targetSeenAt) : null;
  const button =
    preview?.kind ??
    updateButtonFor({ dev: __DEV__, web: Platform.OS === "web", ota, status, latest, targetSeenAt, storeNewer });
  const driver = preview ? previewDriver : otaUpdateDriver;
  const downloaded = preview ? preview.phase === "ready" : (ota?.pending ?? false);
  const restart = () => {
    if (driver) updateNow(driver, downloaded);
  };
  const state = button
    ? updateButtonState({ kind: button, phase, downloading: !preview && !!ota?.downloading, downloaded })
    : null;
  const openStore = () => {
    if (storeUrl) void openExternalLink(storeUrl);
  };
  return {
    status,
    route: route === "store" && !storeNewer ? null : route,
    button,
    latest,
    storeVersion: check?.storeVersion ?? latest,
    message: check?.message ?? null,
    version,
    platform,
    store: storeName(platform),
    restart,
    state,
    restarting: phase === "updating" || state === "updating",
    failed: phase === "failed",
    openStore,
  };
};
