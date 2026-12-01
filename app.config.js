const fs = require("fs");
const path = require("path");

const IS_STAGING = process.env.APP_VARIANT === "staging";

const resolveGoogleServicesFile = () => {
  if (process.env.GOOGLE_SERVICES_JSON) {
    return process.env.GOOGLE_SERVICES_JSON;
  }
  if (process.env.EAS_BUILD === "true") {
    return undefined;
  }
  const local = path.resolve(__dirname, "google-services.json");
  return fs.existsSync(local) ? "./google-services.json" : undefined;
};

const withMaps = (config) => {
  const androidGoogleMapsApiKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY || undefined;
  return {
    ...config,
    plugins: [
      ...(config.plugins ?? []),
      ["react-native-maps", { androidGoogleMapsApiKey }],
    ],
    extra: {
      ...config.extra,
      googleMaps: { android: Boolean(androidGoogleMapsApiKey) },
    },
  };
};

// The web export splits its code into per-route chunks and loads only the
// chunks a page needs, instead of one shared chunk every page loads with
// most of the app in it. Only the web build sets WEB_GRANULAR_CHUNKS
// (vercel.json, scripts/deploy-web*.mjs): left out of the native config, it
// keeps the native fingerprint, so phones still take over-the-air updates.
const withWebChunking = (config) =>
  process.env.WEB_GRANULAR_CHUNKS === "1"
    ? { ...config, experiments: { ...config.experiments, chunking: { mode: "granular" } } }
    : config;

// An over-the-air update for phones on an older build
// (.github/workflows/eas-update-legacy.yml) names that build's runtime
// version here. A plain-string runtimeVersion is published as is, and a
// platform's own one beats the top-level fingerprint policy, so
// `eas update --platform ios` with EAS_UPDATE_IOS_RUNTIME_VERSION set
// publishes the same bundle for that runtime. Unset (every build and every
// other publish), the config is unchanged, and so is the fingerprint.
const withRuntimeOverride = (config) => {
  const overrides = {
    ios: process.env.EAS_UPDATE_IOS_RUNTIME_VERSION,
    android: process.env.EAS_UPDATE_ANDROID_RUNTIME_VERSION,
  };
  return Object.entries(overrides).reduce(
    (next, [platform, runtimeVersion]) =>
      runtimeVersion ? { ...next, [platform]: { ...next[platform], runtimeVersion } } : next,
    config
  );
};

const variantConfig = ({ config: base }) => {
  const config = withWebChunking(withMaps(base));
  const googleServicesFile = IS_STAGING
    ? undefined
    : resolveGoogleServicesFile();
  const withAndroidPush = {
    ...config,
    android: {
      ...config.android,
      ...(googleServicesFile ? { googleServicesFile } : {}),
    },
  };

  if (!IS_STAGING) {
    return withAndroidPush;
  }

  return {
    ...config,
    name: "The SHED Staging",
    scheme: "theshedmobilestaging",
    icon: "./assets/images/icon-staging.png",
    ios: {
      ...config.ios,
      bundleIdentifier: "au.org.sow.theshed.staging",
      associatedDomains: ["applinks:the-shed-web-dev.vercel.app"],
    },
    android: {
      ...config.android,
      package: "au.org.sow.theshed.staging",
      adaptiveIcon: {
        ...config.android?.adaptiveIcon,
        backgroundColor: "#0F2523",
        foregroundImage: "./assets/images/android-icon-foreground-staging.png",
        backgroundImage: "./assets/images/android-icon-background-staging.png",
      },
      intentFilters: [
        {
          action: "VIEW",
          autoVerify: true,
          data: [{ scheme: "https", host: "the-shed-web-dev.vercel.app" }],
          category: ["BROWSABLE", "DEFAULT"],
        },
      ],
    },
  };
};

module.exports = (context) => withRuntimeOverride(variantConfig(context));
