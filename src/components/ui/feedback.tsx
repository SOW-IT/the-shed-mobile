import Ionicons from "@expo/vector-icons/Ionicons";
import { ReactNode, useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Image, Platform, Text, View } from "react-native";
import { forgetCachedImage, useCachedImageUri } from "@/hooks/useCachedImageUri";
import { USE_NATIVE_DRIVER, typography, useAppTheme } from "@/theme";
import { Btn } from "./buttons";
import { AppIcon, type AppIconName } from "./icon";
import { FadeInView, SowSpinner } from "./primitives";
import { sayOnce } from "./sayOnce";
import { CHROME_MAX_FONT_SCALE, styles } from "./styles";

export type ToastState = { text: string; tone?: "error" } | null;

/** Speaks `text` on iOS, which ignores the alert role and live regions that browsers read out. */
const speakOnIos = (text: string) => {
  if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
};
const speakToast = sayOnce(speakOnIos);

export const Toast = ({ toast }: { toast: ToastState }) => {
  const t = useAppTheme();
  const [opacity] = useState(() => new Animated.Value(0));
  const [lift] = useState(() => new Animated.Value(8));
  const [shown, setShown] = useState<ToastState>(null);
  useEffect(() => {
    if (toast) speakToast(toast.text, Date.now());
  }, [toast]);
  useEffect(() => {
    if (!toast) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- drives the show animation
    setShown(toast);
    opacity.setValue(0);
    lift.setValue(8);
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.spring(lift, { toValue: 0, useNativeDriver: USE_NATIVE_DRIVER, damping: 18, stiffness: 240 }),
    ]).start();
    const timer = setTimeout(() => {
      Animated.timing(opacity, {
        toValue: 0,
        duration: 400,
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start(() => setShown(null));
    }, 2000);
    return () => clearTimeout(timer);
  }, [toast, opacity, lift]);
  if (!shown) return null;
  return (
    <Animated.View
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={[
        styles.toast,
        t.shadowFloat,
        { backgroundColor: t.text, opacity, transform: [{ translateY: lift }], pointerEvents: "none" },
      ]}
    >
      <Ionicons name={shown.tone === "error" ? "alert-circle" : "checkmark-circle"} size={16} color={t.background} />
      <Text style={[styles.toastText, { color: t.background }]}>{shown.text}</Text>
    </Animated.View>
  );
};

/** `quiet`: not read out as it appears, for a hint that changes with each letter typed. */
export const ErrorBanner = ({ message, quiet = false }: { message: string | null; quiet?: boolean }) => {
  const t = useAppTheme();
  useEffect(() => {
    if (message && !quiet) speakOnIos(message);
  }, [message, quiet]);
  return message ? (
    <View
      accessibilityRole={quiet ? undefined : "alert"}
      accessibilityLiveRegion={quiet ? "none" : "polite"}
      style={[styles.error, { backgroundColor: t.errorBackground }]}
    >
      <Ionicons name="alert-circle" size={16} color={t.errorText} />
      <Text style={[typography.caption, { color: t.errorText, flex: 1 }]}>{message}</Text>
    </View>
  ) : null;
};

export const WarningBanner = ({ message }: { message: string | null }) => {
  const t = useAppTheme();
  return message ? (
    <View style={[styles.error, { backgroundColor: t.warningSoft }]} accessibilityLiveRegion="polite">
      <Ionicons name="warning-outline" size={16} color={t.warning} />
      <Text style={[typography.caption, { color: t.warning, flex: 1 }]}>{message}</Text>
    </View>
  ) : null;
};

export const InfoBanner = ({ message }: { message: string | null }) => {
  const t = useAppTheme();
  return message ? (
    <View style={[styles.error, { backgroundColor: t.ghost }]} accessibilityRole="text">
      <Ionicons name="information-circle-outline" size={16} color={t.ghostText} />
      <Text style={[typography.caption, { color: t.ghostText, flex: 1 }]}>{message}</Text>
    </View>
  ) : null;
};

export const CannotUndo = ({ text = "This can't be undone." }: { text?: string }) => {
  const t = useAppTheme();
  return (
    <View style={styles.cannotUndo} accessibilityRole="alert">
      <Ionicons name="warning" size={18} color={t.danger} />
      <Text style={[typography.body, { color: t.danger, fontWeight: "800", flex: 1 }]}>
        {text}
      </Text>
    </View>
  );
};

export const EmptyState = ({
  icon,
  title,
  message,
  action,
  secondaryAction,
}: {
  icon: AppIconName;
  title: string;
  message?: string;
  action?: { label: string; onPress: () => void };
  secondaryAction?: { label: string; onPress: () => void };
}) => {
  const t = useAppTheme();
  return (
    <FadeInView>
      <View style={styles.empty}>
        <View style={[styles.emptyIcon, { backgroundColor: t.primarySoft }]}>
          <AppIcon name={icon} size={26} color={t.dark ? t.text : t.primary} />
        </View>
        <Text style={[typography.headline, { color: t.text, textAlign: "center" }]}>
          {title}
        </Text>
        {message ? (
          <Text style={[typography.caption, styles.emptyMessage, { color: t.muted }]}>
            {message}
          </Text>
        ) : null}
        {action ? <Btn title={action.label} variant="tonal" onPress={action.onPress} /> : null}
        {secondaryAction ? (
          <Btn title={secondaryAction.label} variant="ghost" onPress={secondaryAction.onPress} />
        ) : null}
      </View>
    </FadeInView>
  );
};

export const LoadingState = () => (
  <View style={styles.loading}>
    <SowSpinner />
  </View>
);

export const LoadMoreFooter = ({
  loadingMore,
  hasMore,
  onLoadMore,
  end = null,
  label = "Show earlier",
}: {
  loadingMore: boolean;
  hasMore: boolean;
  onLoadMore: () => void;
  end?: ReactNode;
  /** The button's words, for a list that isn't going back in time. */
  label?: string;
}) =>
  loadingMore ? (
    <View style={styles.loadMore}>
      <SowSpinner size={36} />
    </View>
  ) : hasMore ? (
    <View style={styles.loadMore}>
      <Btn title={label} variant="ghost" onPress={onLoadMore} />
    </View>
  ) : (
    end
  );

export const Avatar = ({
  photo,
  name,
  size = 40,
}: {
  photo: string | null;
  name: string | null;
  size?: number;
}) => {
  const t = useAppTheme();
  const [brokenPhoto, setBrokenPhoto] = useState<string | null>(null);
  const shownPhoto = photo && photo !== brokenPhoto ? photo : null;
  const source = useCachedImageUri(shownPhoto);
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (shownPhoto && source) {
    return (
      <Image
        source={{ uri: source }}
        style={round}
        onError={() => {
          forgetCachedImage(shownPhoto);
          setBrokenPhoto(shownPhoto);
        }}
      />
    );
  }
  const initials = (name ?? "?")
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <View style={[round, styles.avatarFallback, { backgroundColor: t.primarySoft }]}>
      <Text
        maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}
        style={{
          color: t.dark ? t.text : t.primary,
          fontWeight: "800",
          fontSize: size / 3,
        }}
      >
        {initials}
      </Text>
    </View>
  );
};
