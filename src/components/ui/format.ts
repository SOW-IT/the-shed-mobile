import * as Haptics from "expo-haptics";
import { ConvexError } from "convex/values";
import { useState } from "react";
import { Animated, Platform } from "react-native";
import { friendlyErrorText } from "@/lib/appErrorKinds";
import { USE_NATIVE_DRIVER } from "@/theme";

export const hapticSelect = () => {
  if (Platform.OS === "web") return;
  void Haptics.selectionAsync();
};

export const usePressScale = (pressedScale = 0.96) => {
  const [scale] = useState(() => new Animated.Value(1));
  const onPressIn = () =>
    Animated.spring(scale, {
      toValue: pressedScale,
      useNativeDriver: USE_NATIVE_DRIVER,
      speed: 50,
      bounciness: 0,
    }).start();
  const onPressOut = () =>
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: USE_NATIVE_DRIVER,
      speed: 20,
      bounciness: 6,
    }).start();
  return { scale, onPressIn, onPressOut };
};

export const errorMessage = (e: unknown): string =>
  e instanceof ConvexError
    ? String(e.data)
    : (friendlyErrorText(e) ?? (e instanceof Error ? e.message : "Something went wrong. Try again."));

export const runBusy = async (
  busy: boolean,
  setBusy: (busy: boolean) => void,
  setError: (error: string | null) => void,
  action: () => Promise<unknown>,
  after?: () => void
) => {
  if (busy) return;
  setBusy(true);
  setError(null);
  try {
    await action();
    after?.();
  } catch (e) {
    setError(errorMessage(e));
  } finally {
    setBusy(false);
  }
};

export const MAX_RECEIPT_UPLOAD_BYTES = 5 * 1024 * 1024;

export const digitsOnly = (text: string): string => text.replace(/[^0-9]/g, "");

export const BSB_LENGTH = 6;
export const SHORT_BSB = `A BSB has ${BSB_LENGTH} digits. Check it and try again.`;
export const ACCOUNT_NUMBER_MAX_LENGTH = 10;

export const maskAccount = (accountNumber: string): string =>
  accountNumber.length > 4 ? `ending ${accountNumber.slice(-4)}` : accountNumber;

export { currencyText, formatAmount, sumAmounts, toCents } from "@shared/money";

export const stagger = (index: number): number => Math.min(index, 8) * 24;
