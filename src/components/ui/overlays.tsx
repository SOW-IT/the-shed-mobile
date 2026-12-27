import Ionicons from "@expo/vector-icons/Ionicons";
import { usePreventRemove } from "expo-router";
import { createContext, ReactNode, use, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { typedMatches } from "../../../shared/typedConfirm";
import { useRestartHold } from "@/hooks/useRestartHold";
import { durations, spacing, typography, useAppTheme } from "@/theme";
import { Btn } from "./buttons";
import { Field, OptionSheet } from "./forms";
import { useRegisterModal } from "./modalPresence";
import { KeyboardFrame } from "./keyboardFrame";
import { FastModal, Muted, Row, Txt } from "./primitives";
import { RevealFocusedInputContext } from "./revealFocus";
import { styles } from "./styles";
import { useSwipeToClose } from "./swipeToClose";
import { discardQuestion } from "./unsaved";

export const dismissKeyboard = (): Promise<void> => {
  if (!Keyboard.isVisible()) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      sub.remove();
      clearTimeout(timer);
      resolve();
    };
    const sub = Keyboard.addListener("keyboardDidHide", done);
    const timer = setTimeout(done, 500);
    Keyboard.dismiss();
  });
};

export const ConfirmDialog = ({
  visible,
  title,
  message,
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  destructive = true,
  requireText,
  onConfirm,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  requireText?: string;
  onConfirm: () => void;
  onClose: () => void;
  children?: ReactNode;
}) => {
  const [input, setInput] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset on close
    if (!visible) setInput("");
  }, [visible]);
  const confirmDisabled = requireText !== undefined && !typedMatches(input, requireText);
  const close = () => {
    setInput("");
    onClose();
  };
  return (
    <OptionSheet
      visible={visible}
      title={title}
      accessibilityLabel={title}
      onClose={close}
      contentStyle={styles.confirmContent}
      footer={
        <Row spread>
          <Btn title={cancelLabel} variant="ghost" onPress={close} />
          <Btn
            title={confirmLabel}
            variant={destructive ? "danger" : "primary"}
            disabled={confirmDisabled}
            onPress={() => {
              onConfirm();
              close();
            }}
          />
        </Row>
      }
    >
      {message ? <Muted>{message}</Muted> : null}
      {requireText !== undefined && (
        <>
          <Txt>
            Type <Txt style={{ fontWeight: "800" }}>{requireText?.trim()}</Txt> to
            confirm.
          </Txt>
          <Field
            label="Confirm"
            value={input}
            onChangeText={setInput}
            placeholder={requireText?.trim()}
            autoCorrect={false}
          />
        </>
      )}
      {children}
    </OptionSheet>
  );
};

const ReturnFocus = () => {
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const focused = document.activeElement;
    return () => {
      if (focused instanceof HTMLElement && focused.isConnected) focused.focus();
    };
  }, []);
  return null;
};

export const DiscardDialog = ({
  visible,
  message = "What you changed here isn't saved.",
  onDiscard,
  onKeep,
}: {
  visible: boolean;
  message?: string;
  onDiscard: () => void;
  onKeep: () => void;
}) => (
  <ConfirmDialog
    visible={visible}
    title="Discard changes?"
    message={message}
    confirmLabel="Discard"
    cancelLabel="Keep editing"
    onConfirm={onDiscard}
    onClose={onKeep}
  >
    <ReturnFocus />
  </ConfirmDialog>
);

const SheetContext = createContext<{
  close: () => void;
  setUnsaved: (unsaved: boolean) => void;
  setNestedUnsaved: (unsaved: boolean) => void;
} | null>(null);

export const useUnsavedInSheet = (unsaved: boolean) => {
  const setUnsaved = use(SheetContext)?.setUnsaved;
  useLayoutEffect(() => {
    setUnsaved?.(unsaved);
    return () => setUnsaved?.(false);
  }, [setUnsaved, unsaved]);
};

export const SheetCloseBtn = ({ title }: { title: string }) => {
  const sheet = use(SheetContext);
  return <Btn title={title} variant="ghost" onPress={() => sheet?.close()} />;
};

const BrowserBackGuard = ({ onBack }: { onBack: (goBack: () => void) => void }) => {
  usePreventRemove(true, ({ repeat }) => onBack(repeat));
  return null;
};

const useAskBeforeDiscarding = ({
  visible,
  unsaved,
  keepsDraft,
  onClose,
}: {
  visible: boolean;
  unsaved: boolean;
  keepsDraft: boolean;
  onClose: () => void;
}) => {
  const [asking, setAsking] = useState(false);
  const [unsavedInside, setUnsaved] = useState(false);
  const [nestedUnsaved, setNestedUnsaved] = useState(false);
  const [held] = useState(discardQuestion);
  const typingIn = useRef<ReturnType<typeof TextInput.State.currentlyFocusedInput>>(null);
  if (asking && !visible) setAsking(false);
  const anyUnsaved = visible && (unsaved || unsavedInside);
  const outerSheet = use(SheetContext);
  useLayoutEffect(() => {
    outerSheet?.setNestedUnsaved(anyUnsaved);
    return () => outerSheet?.setNestedUnsaved(false);
  }, [outerSheet, anyUnsaved]);
  useLayoutEffect(() => {
    if (!visible) held.keep();
  }, [visible, held]);
  const ask = (back: (() => void) | null) => {
    held.ask(back);
    if (Platform.OS !== "web" && !asking) {
      typingIn.current = Keyboard.isVisible() ? TextInput.State.currentlyFocusedInput() : null;
      Keyboard.dismiss();
    }
    setAsking(true);
  };
  const keepEditing = () => {
    held.keep();
    setAsking(false);
    const input = typingIn.current;
    typingIn.current = null;
    if (input) setTimeout(() => input.focus(), durations.sheetHandoff);
  };
  const requestClose = () => {
    if (!anyUnsaved || keepsDraft) {
      onClose();
      return true;
    }
    ask(null);
    return false;
  };
  const latestRequest = useRef(requestClose);
  useLayoutEffect(() => {
    latestRequest.current = requestClose;
  });
  const context = useMemo(() => ({ close: () => void latestRequest.current(), setUnsaved, setNestedUnsaved }), []);
  const question = (
    <>
      {Platform.OS === "web" && anyUnsaved && !nestedUnsaved ? <BrowserBackGuard onBack={ask} /> : null}
      <DiscardDialog
        visible={asking && visible}
        onDiscard={() => {
          typingIn.current = null;
          held.discard(onClose, { nested: outerSheet !== null });
        }}
        onKeep={keepEditing}
      />
    </>
  );
  return { requestClose, context, question };
};

export const Sheet = ({
  visible,
  onClose,
  children,
  scrollable = true,
  title,
  headerRight,
  footer,
  stickToBottom = false,
  keyboardAnchor = "center",
  onShow,
  unsaved = false,
  keepsDraft = false,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  scrollable?: boolean;
  title?: string;
  headerRight?: ReactNode;
  footer?: ReactNode;
  stickToBottom?: boolean;
  keyboardAnchor?: "center" | "bottom";
  // See FastModal's onShow.
  onShow?: () => void;
  unsaved?: boolean;
  keepsDraft?: boolean;
}) => {
  const t = useAppTheme();
  const insets = useSafeAreaInsets();
  useRegisterModal(visible);
  // Most sheets hold something being typed or picked, which an update's restart would wipe.
  useRestartHold(visible);
  const { requestClose, context, question } = useAskBeforeDiscarding({ visible, unsaved, keepsDraft, onClose });
  const swipe = useSwipeToClose(visible, requestClose);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "ios" || !visible) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- seed from live keyboard on open
    setKeyboardOpen(Keyboard.isVisible());
    const show = Keyboard.addListener("keyboardWillShow", () => setKeyboardOpen(true));
    const hide = Keyboard.addListener("keyboardWillHide", () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [visible]);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const innerRef = useRef<ViewInstance>(null);
  const scrollY = useRef(0);
  const viewportHeight = useRef(0);
  const revealFocusedInput = useCallback(() => {
    const input = TextInput.State.currentlyFocusedInput();
    const inner = innerRef.current;
    if (!input || !inner || stickToBottom) return;
    input.measureLayout(
      inner,
      (_x, y, _width, height) => {
        const top = Math.max(y - spacing.xxl, 0);
        const bottom = y + height + spacing.md;
        const viewTop = scrollY.current;
        const viewBottom = viewTop + viewportHeight.current;
        if (bottom > viewBottom) {
          scrollRef.current?.scrollTo({
            y: Math.min(top, bottom - viewportHeight.current),
            animated: true,
          });
        } else if (top < viewTop) {
          scrollRef.current?.scrollTo({ y: top, animated: true });
        }
      },
      () => {}
    );
  }, [stickToBottom]);
  useEffect(() => {
    if (Platform.OS === "web" || !visible || !scrollable) return;
    const sub = Keyboard.addListener("keyboardDidShow", revealFocusedInput);
    return () => sub.remove();
  }, [visible, scrollable, revealFocusedInput]);
  const revealAfterFocus = useCallback(() => {
    if (Platform.OS === "web" || !Keyboard.isVisible()) return;
    setTimeout(revealFocusedInput, 120);
  }, [revealFocusedInput]);
  useEffect(() => {
    if (stickToBottom && keyboardOpen) scrollRef.current?.scrollToEnd({ animated: true });
  }, [stickToBottom, keyboardOpen]);
  const anchorBottomLive = keyboardAnchor === "bottom" && keyboardOpen;
  /* eslint-disable react-hooks/refs -- retain-through-fade (see OptionSheet) */
  const shownTitle = useRef(title);
  const shownChildren = useRef(children);
  const shownFooter = useRef(footer);
  const shownAnchorBottom = useRef(anchorBottomLive);
  const shownKeyboardOpen = useRef(keyboardOpen);
  if (visible) {
    shownTitle.current = title;
    shownChildren.current = children;
    shownFooter.current = footer;
    shownAnchorBottom.current = anchorBottomLive;
    shownKeyboardOpen.current = keyboardOpen;
  }
  const retainedTitle = shownTitle.current;
  const retainedChildren = shownChildren.current;
  const retainedFooter = shownFooter.current;
  const anchorBottom = shownAnchorBottom.current;
  const tall = shownKeyboardOpen.current;
  const hasFooter = retainedFooter != null;

  const header =
    retainedTitle !== undefined && retainedTitle !== "" ? (
      <View style={styles.optionSheetHeader} testID="sheet-header" {...swipe.headerHandlers}>
        <Text
          style={[typography.headline, { color: t.text, flex: 1 }]}
          numberOfLines={2}
        >
          {retainedTitle}
        </Text>
        {headerRight}
        {/* react-native-web ignores hitSlop, so on the web the Pressable is
            a clear 44pt box around the 32pt circle, with negative margins
            that keep the header where it was (as IconButton does). */}
        <Pressable
          hitSlop={8}
          onPress={requestClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
          testID="sheet-close"
          style={({ pressed }) => [CLOSE_WEB_REACH, pressed && { opacity: 0.6 }]}
        >
          <View style={[styles.optionSheetClose, { backgroundColor: t.ghost }]}>
            <Ionicons name="close" size={20} color={t.ghostText} />
          </View>
        </Pressable>
      </View>
    ) : null;

  const bodyStyle = [styles.sheetContent, !hasFooter && { paddingBottom: spacing.lg }];

  const modal = (
    <FastModal visible={visible} onRequestClose={requestClose} onShow={onShow}>
      <View style={{ flex: 1 }}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: t.overlay }]}
          onPress={requestClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <KeyboardFrame
          offset={spacing.md}
          style={[
            styles.dialogOuter,
            anchorBottom && { justifyContent: "flex-end" },
            tall && { paddingTop: Math.max(spacing.xl, insets.top + spacing.sm) },
          ]}
        >
          <Animated.View style={[styles.dialog, tall && { maxHeight: "100%" }, { backgroundColor: t.card }, swipe.dragStyle]}>
            {header}
            {scrollable ? (
              <ScrollView
                ref={scrollRef}
                innerViewRef={innerRef}
                style={styles.sheetScroll}
                contentContainerStyle={bodyStyle}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator
                scrollEventThrottle={16}
                onScroll={(e) => {
                  scrollY.current = e.nativeEvent.contentOffset.y;
                }}
                onScrollEndDrag={swipe.onScrollEndDrag}
                testID="sheet-list"
                onLayout={(e) => {
                  viewportHeight.current = e.nativeEvent.layout.height;
                  if (Keyboard.isVisible()) revealFocusedInput();
                }}
                onContentSizeChange={
                  stickToBottom
                    ? () => scrollRef.current?.scrollToEnd({ animated: true })
                    : undefined
                }
              >
                <RevealFocusedInputContext.Provider value={revealAfterFocus}>
                  {retainedChildren}
                </RevealFocusedInputContext.Provider>
              </ScrollView>
            ) : (
              <View style={[styles.sheetScroll, bodyStyle]}>{retainedChildren}</View>
            )}
            {hasFooter ? (
              <View
                style={styles.sheetFooter}
                onLayout={
                  stickToBottom
                    ? () => scrollRef.current?.scrollToEnd({ animated: true })
                    : undefined
                }
              >
                {retainedFooter}
              </View>
            ) : null}
          </Animated.View>
        </KeyboardFrame>
      </View>
      {question}
    </FastModal>
  );
  return <SheetContext value={context}>{modal}</SheetContext>;
  /* eslint-enable react-hooks/refs */
};

// 32pt close circle, reaching 44pt on the web (see the header above).
const CLOSE_WEB_REACH = Platform.OS === "web" ? { padding: 6, margin: -6 } : null;
