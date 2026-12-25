import { useQuery } from "convex/react";
import { useGlobalSearchParams } from "expo-router";
import { useEffect, useSyncExternalStore } from "react";
import { Platform } from "react-native";
import { api } from "../../convex/_generated/api";
import { appLinkForScheme, storeHasNewer, updateRouteFor, updateStatusArgs } from "../../shared/appLinks";
import { E2E_BUILD } from "@/env";
import { appScheme, appStoreBuild, appVersion } from "@/hooks/useReportAppVersion";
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

/** A dev build, or one CI builds for its checks. */
const TEST_BUILD = __DEV__ || E2E_BUILD;

const preview = TEST_BUILD ? previewFromSearch(globalThis.location?.search) : null;
startPreview(preview);

const failLater = () =>
  new Promise<never>((_, reject) => setTimeout(() => reject(new Error("preview")), PREVIEW_FAIL_AFTER_MS));

const previewDriver: UpdateDriver = { fetch: failLater, reload: failLater, isActive: () => true };

// Test builds only: `?storeBuild=64` makes this app ask as store build 64, to see the
// minimum store build's blocker (verify's update-blocker check). Web and the
// staging app never ask, so it shows nothing there.
const previewBuild = (value: string | string[] | undefined): number | undefined =>
  typeof value === "string" && /^\d+$/.test(value) ? Number(value) : undefined;

const usePreviewBuild: () => number | undefined = TEST_BUILD
  ? () => previewBuild(useGlobalSearchParams().storeBuild)
  : () => undefined;

const storeBuild = appStoreBuild();

export const useAppUpdate = () => {
  const platform = nativePlatform();
  const version = appVersion();
  const link = appLinkForScheme(appScheme());
  const storeUrl = platform === "ios" ? link.iosStore : platform === "android" ? link.androidStore : null;
  const build = usePreviewBuild() ?? storeBuild;
  const check = useQuery(
    api.appInstalls.updateStatus,
    platform && version && storeUrl ? updateStatusArgs(platform, version, otaUpdates !== null, build) : "skip"
  );
  // An install older than the minimum store build can only update from the
  // store: no over-the-air update changes its native code.
  const storeOnly = !!storeUrl && check?.belowMinimumBuild === true;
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
    route: storeOnly ? "store" : route === "store" && !storeNewer ? null : route,
    storeOnly,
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
