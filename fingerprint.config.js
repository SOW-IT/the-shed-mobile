// android.blockedPermissions takes ACTIVITY_RECOGNITION (from expo-sensors'
// own manifest) out of the Android build, since Google Play counts it as a
// health feature. @expo/fingerprint hashes the whole Expo config for every
// platform, so that one entry would also move the iOS fingerprint and cut
// iOS phones off from over-the-air updates until a store build that changes
// nothing on iOS. Leaving it out of the hash is safe: it only drops a
// permission no code uses (we never call the Pedometer), so JavaScript built
// for either Android runtime runs the same on both. Any other change to
// blockedPermissions still moves the fingerprint.
const UNHASHED_BLOCKED_PERMISSION = "android.permission.ACTIVITY_RECOGNITION";

const withoutUnhashedPermission = (contents) => {
  const config = JSON.parse(contents);
  const blocked = config.android?.blockedPermissions;
  if (!Array.isArray(blocked) || !blocked.includes(UNHASHED_BLOCKED_PERMISSION)) return contents;
  const rest = blocked.filter((permission) => permission !== UNHASHED_BLOCKED_PERMISSION);
  if (rest.length > 0) config.android.blockedPermissions = rest;
  else delete config.android.blockedPermissions;
  // The contents are already sorted JSON, and parsing keeps that order.
  return JSON.stringify(config);
};

// Reanimated's pods read package.json → reanimated.staticFeatureFlags at
// `pod install` and compile them into the native code, but @expo/fingerprint
// hashes only package.json's scripts. Without this source a flag change
// would match the last store build's fingerprint, so the EAS workflows would
// skip the build that turns it on.
const reanimatedFlags = () => {
  const { reanimated } = require("./package.json");
  return reanimated === undefined
    ? []
    : [{
        type: "contents",
        id: "reanimatedStaticFeatureFlags",
        contents: JSON.stringify(reanimated),
        reasons: ["reanimatedStaticFeatureFlags"],
      }];
};

module.exports = {
  ignorePaths: ["../eas-environment-secrets/**", "android", "android/**", "ios", "ios/**"],
  extraSources: reanimatedFlags(),
  fileHookTransform: (source, chunk) =>
    source.type === "contents" && source.id === "expoConfig" && typeof chunk === "string"
      ? withoutUnhashedPermission(chunk)
      : chunk,
};
