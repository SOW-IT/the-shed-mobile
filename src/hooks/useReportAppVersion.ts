import { useConvexAuth, useMutation } from "convex/react";
import Constants from "expo-constants";
import { useEffect } from "react";
import { Platform } from "react-native";
import { api } from "../../convex/_generated/api";
import { storeBuildFor } from "../../shared/appLinks";
import { otaUpdates } from "@/lib/otaUpdates";

export const appVersion = (): string | undefined => Constants.expoConfig?.version ?? undefined;

export const appScheme = (): string | undefined => {
  const scheme = Constants.expoConfig?.scheme;
  return Array.isArray(scheme) ? scheme[0] : scheme;
};

/**
 * The store build this install runs (iOS build number, Android version code),
 * read from native values an over-the-air update can't change: on iOS the
 * binary's CFBundleVersion through expo-constants, on Android the build's
 * runtime version through expo-updates (shared/appLinks.ts,
 * ANDROID_BUILDS_BY_RUNTIME). Both modules are in every store build, so this
 * works in builds already on phones. Undefined when it can't tell, and on
 * dev, staging and preview builds.
 */
export const appStoreBuild = (): number | undefined =>
  storeBuildFor({
    platform: Platform.OS,
    dev: __DEV__,
    channel: otaUpdates?.channel,
    iosBuildNumber: Constants.platform?.ios?.buildNumber,
    runtimeVersion: otaUpdates?.runtimeVersion,
  });

export const useReportAppVersion = () => {
  const { isAuthenticated } = useConvexAuth();
  const report = useMutation(api.appInstalls.report);
  useEffect(() => {
    const version = appVersion();
    if (!isAuthenticated || !version || (Platform.OS !== "ios" && Platform.OS !== "android")) {
      return;
    }
    const build = appStoreBuild();
    void report({ platform: Platform.OS, version, ...(build === undefined ? {} : { build }) }).catch(() => {});
  }, [isAuthenticated, report]);
};
