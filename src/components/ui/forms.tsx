import Ionicons from "@expo/vector-icons/Ionicons";
import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, Pressable, ScrollView, StyleProp, StyleSheet, Switch, type SwitchProps, Text, TextInput, type TextInputInstance, View, ViewStyle } from "react-native";
import { togglePicked } from "@shared/churches";
import { USE_NATIVE_DRIVER, spacing, typography, useAppTheme, fixedColours } from "@/theme";
import { fieldTestID } from "./fieldTestID";
import { useRegisterModal } from "./modalPresence";
import { KeyboardFrame } from "./keyboardFrame";
import { FastModal, SowSpinner, Txt } from "./primitives";
import { useRevealFocusedInput } from "./revealFocus";
import { BADGE_MAX_FONT_SCALE, styles } from "./styles";
import { useSwipeToClose } from "./swipeToClose";
import { domNode } from "@/lib/webOnly";

const MAX_WEB_MULTILINE_HEIGHT = 320;

/**
 * Fit a web textarea to its text. scrollHeight never reads below the box's
 * own height, so it's measured from auto (the 88px minimum still applies).
 * The parent holds its height meanwhile, so the page doesn't shrink for that
 * moment and a page scrolled near its end doesn't jump up.
 */
const fitTextarea = (el: HTMLTextAreaElement) => {
  const parent = el.parentElement;
  const held = parent?.style.minHeight ?? "";
  if (parent) parent.style.minHeight = `${parent.offsetHeight}px`;
  el.style.height = "auto";
  el.style.height = `${Math.min(el.scrollHeight, MAX_WEB_MULTILINE_HEIGHT)}px`;
  if (parent) parent.style.minHeight = held;
};

export const Field = ({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  autoCapitalize = "none",
  autoCorrect,
  multiline,
  disabled,
  maxLength,
  testID,
  accessibilityLabel,
}: {
  label?: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  keyboardType?: "default" | "numeric" | "decimal-pad" | "email-address" | "url";
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  autoCorrect?: boolean;
  multiline?: boolean;
  disabled?: boolean;
  maxLength?: number;
  testID?: string;
  accessibilityLabel?: string;
}) => {
  const t = useAppTheme();
  const [focused, setFocused] = useState(false);
  const reveal = useRevealFocusedInput();
  // A native multiline input grows with its text. On web it's a textarea
  // that keeps its minimum height, so a longer text was cut off mid-line
  // (Edit Home's headline). Fit it to the text whenever the text changes,
  // shrinking too, up to a cap that then scrolls.
  const inputRef = useRef<TextInputInstance>(null);
  const growOnWeb = Boolean(multiline) && Platform.OS === "web";
  useLayoutEffect(() => {
    if (!growOnWeb) return;
    const el = domNode<HTMLTextAreaElement>(inputRef.current);
    if (!el) return;
    fitTextarea(el);
  }, [growOnWeb, value]);
  // The same text wraps onto more or fewer lines when the width changes.
  useEffect(() => {
    if (!growOnWeb || typeof ResizeObserver === "undefined") return;
    const el = domNode<HTMLTextAreaElement>(inputRef.current);
    if (!el) return;
    let width = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      fitTextarea(el);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [growOnWeb]);
  return (
    <View style={styles.field}>
      {label ? (
        <Text style={[typography.label, { color: t.muted }]}>{label}</Text>
      ) : null}
      <View
        style={[
          styles.inputRow,
          {
            backgroundColor: t.inputBackground,
            borderColor: focused && !disabled ? t.primary : "transparent",
          },
          disabled && { opacity: 0.6 },
        ]}
      >
        <TextInput
          style={[
            styles.inputInner,
            { color: t.text },
            multiline ? styles.inputMultiline : styles.inputSingleLine,
          ]}
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={t.faint}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          maxLength={maxLength}
          testID={testID ?? fieldTestID(label || accessibilityLabel)}
          accessibilityLabel={accessibilityLabel ?? label}
          multiline={multiline}
          editable={!disabled}
          onFocus={() => {
            setFocused(true);
            reveal();
          }}
          onBlur={() => setFocused(false)}
        />
        {disabled ? (
          <Ionicons name="lock-closed-outline" size={16} color={t.faint} />
        ) : null}
      </View>
    </View>
  );
};

/**
 * iOS draws the native switch. On web it's a 40×20 box, so a transparent
 * 44pt box around it takes the click instead (the switch ignores the pointer,
 * so a click toggles once); Tab and Space still reach the switch itself.
 */
export const ToggleSwitch = (props: SwitchProps) => {
  if (Platform.OS !== "web") return <Switch {...props} />;
  const { value, onValueChange, disabled } = props;
  return (
    <Pressable
      accessible={false}
      focusable={false}
      disabled={disabled}
      onPress={() => onValueChange?.(!value)}
      style={styles.switchTarget}
    >
      {/* On, react-native-web draws the thumb in its own teal unless it's told here: it ignores thumbColor then. */}
      <Switch {...props} {...{ activeThumbColor: props.thumbColor }} style={styles.switchOnWeb} />
    </Pressable>
  );
};

export const SearchField = ({
  value,
  onChangeText,
  placeholder,
  loading,
  autoFocus,
  clearLabel = "Clear search",
  style,
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  loading?: boolean;
  autoFocus?: boolean;
  clearLabel?: string;
  style?: StyleProp<ViewStyle>;
}) => {
  const t = useAppTheme();
  const reveal = useRevealFocusedInput();
  return (
    <View style={[styles.search, { backgroundColor: t.card, borderColor: t.border }, style]}>
      <Ionicons name="search-outline" size={18} color={t.faint} />
      <TextInput
        style={[styles.searchInput, { color: t.text }]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={t.faint}
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus={autoFocus}
        returnKeyType="search"
        onFocus={reveal}
      />
      {loading ? <SowSpinner size={20} /> : null}
      {value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={clearLabel}
          onPress={() => onChangeText("")}
          style={({ pressed }) => [styles.searchClearTarget, pressed && { opacity: 0.7 }]}
        >
          <View style={[styles.searchClear, { backgroundColor: t.ghost }]}>
            <Ionicons name="close" size={16} color={t.ghostText} />
          </View>
        </Pressable>
      ) : null}
    </View>
  );
};

type SelectOption =
  | string
  | { label: string; value: string; icon?: keyof typeof Ionicons.glyphMap };

const normalizeOptions = (options: readonly SelectOption[]) =>
  options.map((option) =>
    typeof option === "string" ? { label: option, value: option } : option
  );

export const OptionSheet = ({
  visible,
  title,
  onClose,
  children,
  contentStyle,
  footer,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  footer?: ReactNode;
}) => {
  const t = useAppTheme();
  useRegisterModal(visible);
  const swipe = useSwipeToClose(visible, onClose);
  /* eslint-disable react-hooks/refs -- intentional retain-through-fade pattern */
  const shownTitle = useRef(title);
  const shownChildren = useRef(children);
  const shownFooter = useRef(footer);
  if (visible) {
    shownTitle.current = title;
    shownChildren.current = children;
    shownFooter.current = footer;
  }
  const retainedTitle = shownTitle.current;
  const retainedChildren = shownChildren.current;
  const retainedFooter = shownFooter.current;
  const hasFooter = retainedFooter != null;
  const bodyStyle = [contentStyle ?? styles.optionList];
  return (
    <FastModal visible={visible} onRequestClose={onClose}>
      <View style={{ flex: 1 }}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: t.overlay }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <KeyboardFrame offset={spacing.md} style={styles.dialogOuter}>
          <Animated.View style={[styles.dialog, { backgroundColor: t.card }, swipe.dragStyle]}>
            <View style={styles.optionSheetHeader} testID="sheet-header" {...swipe.headerHandlers}>
              <Text
                style={[typography.headline, { color: t.text, flex: 1 }]}
                numberOfLines={1}
              >
                {retainedTitle}
              </Text>
              <Pressable
                onPress={onClose}
                hitSlop={2}
                accessibilityRole="button"
                accessibilityLabel="Close"
                testID="sheet-close"
                style={({ pressed }) => [styles.optionSheetCloseTarget, pressed && { opacity: 0.6 }]}
              >
                <View style={[styles.optionSheetClose, { backgroundColor: t.ghost }]}>
                  <Ionicons name="close" size={20} color={t.ghostText} />
                </View>
              </Pressable>
            </View>
            <ScrollView
              style={styles.sheetScroll}
              contentContainerStyle={bodyStyle}
              keyboardShouldPersistTaps="handled"
              onScrollEndDrag={swipe.onScrollEndDrag}
              testID="sheet-list"
            >
              {retainedChildren}
            </ScrollView>
            {hasFooter ? (
              <View style={styles.sheetFooter}>
                {retainedFooter}
              </View>
            ) : null}
          </Animated.View>
        </KeyboardFrame>
      </View>
    </FastModal>
  );
  /* eslint-enable react-hooks/refs */
};

export const OptionRow = ({
  label,
  selected,
  onPress,
  multi,
  badge,
  icon,
  detail,
  detailBelow = false,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  multi?: boolean;
  badge?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  detail?: string;
  // The detail on a line of its own under the label, for a narrow pop-up.
  detailBelow?: boolean;
}) => {
  const t = useAppTheme();
  const labelText = (
    <Text
      numberOfLines={1}
      style={[
        typography.body,
        { color: t.text, flexShrink: 1 },
        selected && { fontWeight: "700" },
      ]}
    >
      {label}
    </Text>
  );
  return (
    <Pressable
      style={({ pressed }) => [
        styles.optionRow,
        selected && { backgroundColor: t.primarySoft },
        pressed && { opacity: 0.7 },
      ]}
      onPress={onPress}
      accessibilityRole={multi ? "checkbox" : "radio"}
      accessibilityState={{ checked: selected }}
      accessibilityLabel={[label, detail, badge?.toLowerCase()].filter(Boolean).join(", ")}
    >
      <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        {icon ? <Ionicons name={icon} size={18} color={t.text} /> : null}
        {detailBelow && detail ? (
          <View style={{ flex: 1 }}>
            {labelText}
            <Text numberOfLines={1} style={[typography.caption, { color: t.muted }]}>
              {detail}
            </Text>
          </View>
        ) : (
          <>
            {labelText}
            {detail ? (
              <Text numberOfLines={1} style={[typography.body, { color: t.muted, flexShrink: 1 }]}>
                {detail}
              </Text>
            ) : null}
          </>
        )}
        {badge ? (
          <View
            style={{
              backgroundColor: t.accentSoft,
              borderRadius: 999,
              paddingHorizontal: 8,
              paddingVertical: 2,
            }}
          >
            <Text style={{ color: t.accent, fontSize: 11, fontWeight: "700" }}>{badge}</Text>
          </View>
        ) : null}
      </View>
      <Ionicons
        name={
          selected
            ? multi
              ? "checkbox"
              : "checkmark-circle"
            : multi
              ? "square-outline"
              : "ellipse-outline"
        }
        size={20}
        color={selected ? t.primary : t.faint}
      />
    </Pressable>
  );
};

export const Checkbox = ({
  checked,
  onToggle,
  label,
}: {
  checked: boolean;
  onToggle: () => void;
  label: string;
}) => {
  const t = useAppTheme();
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.checkboxRow,
        pressed && { opacity: 0.7 },
      ]}
    >
      <Ionicons
        name={checked ? "checkbox" : "square-outline"}
        size={24}
        color={checked ? t.primary : t.faint}
      />
      <Txt style={{ flex: 1, fontWeight: "600" }}>{label}</Txt>
    </Pressable>
  );
};

const YearPill = ({
  year,
  years,
  onSelect,
  formatLabel,
}: {
  year: number;
  years: number[];
  onSelect: (year: number) => void;
  formatLabel?: (year: number) => string;
}) => {
  const t = useAppTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        style={({ pressed }) => [
          styles.yearPill,
          t.surfaceEdge,
          { backgroundColor: t.card },
          pressed && { opacity: 0.7 },
        ]}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Year, ${formatLabel ? formatLabel(year) : year}`}
      >
        <Txt style={styles.yearPillText}>{year}</Txt>
        <Ionicons name="chevron-down" size={14} color={t.muted} />
      </Pressable>
      <OptionSheet visible={open} title="Year" onClose={() => setOpen(false)}>
        {years.map((y) => (
          <OptionRow
            key={y}
            label={formatLabel ? formatLabel(y) : String(y)}
            selected={y === year}
            onPress={() => {
              onSelect(y);
              setOpen(false);
            }}
          />
        ))}
      </OptionSheet>
    </>
  );
};

const SelectFace = ({
  label,
  display,
  hasValue,
  onOpen,
  disabled,
  icon,
}: {
  label: string;
  display: string;
  hasValue: boolean;
  onOpen: () => void;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
}) => {
  const t = useAppTheme();
  return (
    <View style={styles.field}>
      <Text style={[typography.label, { color: t.muted }]}>{label}</Text>
      <Pressable
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${display}`}
        accessibilityState={{ disabled: Boolean(disabled) }}
        style={({ pressed }) => [
          styles.input,
          styles.inlineRow,
          { backgroundColor: t.inputBackground, borderColor: "transparent" },
          disabled && { opacity: 0.6 },
          !disabled && pressed && { opacity: 0.7 },
        ]}
        onPress={onOpen}
      >
        {icon ? <Ionicons name={icon} size={18} color={t.text} /> : null}
        <Text
          numberOfLines={1}
          style={[typography.body, { color: hasValue ? t.text : t.faint, flex: 1 }]}
        >
          {display}
        </Text>
        <Ionicons
          name={disabled ? "lock-closed-outline" : "chevron-down"}
          size={16}
          color={t.faint}
        />
      </Pressable>
    </View>
  );
};

export const Select = ({
  label,
  value,
  options,
  onSelect,
  placeholder,
  disabled,
}: {
  label: string;
  value: string;
  options: SelectOption[];
  onSelect: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}) => {
  const [open, setOpen] = useState(false);
  const normalized = normalizeOptions(options);
  const selected = normalized.find((option) => option.value === value);
  const selectedLabel = selected?.label ?? value;
  return (
    <>
      <SelectFace
        label={label}
        display={selectedLabel || placeholder || "Select…"}
        hasValue={!!value}
        disabled={disabled}
        icon={selected?.icon}
        onOpen={() => setOpen(true)}
      />
      <OptionSheet visible={open} title={label} onClose={() => setOpen(false)}>
        {normalized.map((option) => (
          <OptionRow
            key={option.value || "(empty)"}
            label={option.label}
            icon={option.icon}
            selected={option.value === value}
            onPress={() => {
              onSelect(option.value);
              setOpen(false);
            }}
          />
        ))}
      </OptionSheet>
    </>
  );
};

export const MultiSelect = ({
  label,
  values,
  options,
  onSelect,
  placeholder,
}: {
  label: string;
  values: string[];
  options: readonly SelectOption[];
  onSelect: (values: string[]) => void;
  placeholder?: string;
}) => {
  const [open, setOpen] = useState(false);
  const normalized = normalizeOptions(options);
  const selectedLabels = values
    .map((v) => normalized.find((o) => o.value === v)?.label ?? v)
    .join(", ");
  const toggle = (value: string) => {
    onSelect(togglePicked(values, value));
  };
  return (
    <>
      <SelectFace
        label={label}
        display={selectedLabels || placeholder || "Select…"}
        hasValue={values.length > 0}
        onOpen={() => setOpen(true)}
      />
      <OptionSheet visible={open} title={label} onClose={() => setOpen(false)}>
        {normalized.map((option) => (
          <OptionRow
            key={option.value || "(empty)"}
            label={option.label}
            selected={values.includes(option.value)}
            multi
            onPress={() => toggle(option.value)}
          />
        ))}
      </OptionSheet>
    </>
  );
};

export type Segment = {
  key: string;
  label: string;
  accessibilityLabel?: string;
  badge?: number;
  messageBadge?: number;
};

const SEGMENT_FONT = styles.segmentText.fontSize;
const SEGMENT_FONT_LEAST = 10;
/** About how wide a letter of a bold segment label is, as a share of its font size. */
const SEGMENT_LETTER = 0.6;

/** One font size for all the labels, shrunk until the longest fits its segment ("Departments" on a phone was cut). */
const segmentFont = (labels: string[], segmentWidth: number) => {
  const room = segmentWidth - 2 * styles.segment.paddingHorizontal;
  if (room <= 0) return SEGMENT_FONT;
  const longest = Math.max(...labels.map((label) => label.length));
  return Math.max(SEGMENT_FONT_LEAST, Math.min(SEGMENT_FONT, room / (longest * SEGMENT_LETTER)));
};

export const Segmented = ({
  segments,
  active,
  onChange,
  pill = false,
}: {
  segments: Segment[];
  active: string;
  onChange: (key: string) => void;
  /** Fully rounded, for a toggle sitting in a pill of its own. */
  pill?: boolean;
}) => {
  const t = useAppTheme();
  const [trackWidth, setTrackWidth] = useState(0);
  const [slide] = useState(() => new Animated.Value(0));
  const activeIndex = Math.max(
    segments.findIndex((segment) => segment.key === active),
    0
  );
  const segmentWidth =
    segments.length > 0 ? (trackWidth - 2 * styles.segmented.padding) / segments.length : 0;
  const fontSize = segmentFont(segments.map((segment) => segment.label), segmentWidth);
  useEffect(() => {
    if (trackWidth === 0) return;
    Animated.timing(slide, {
      toValue: activeIndex * segmentWidth,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [activeIndex, segmentWidth, trackWidth, slide]);
  if (segments.length < 2) return null;
  return (
    <View
      style={[styles.segmented, { backgroundColor: t.ghost }, pill && styles.segmentedPill]}
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
    >
      {trackWidth > 0 && (
        <Animated.View
          style={[
            styles.segmentIndicator,
            pill && styles.segmentedPill,
            {
              backgroundColor: t.card,
              width: segmentWidth,
              transform: [{ translateX: slide }],
            },
          ]}
        />
      )}
      {segments.map((segment) => {
        const selected = segment.key === active;
        return (
          <Pressable
            key={segment.key}
            style={styles.segment}
            onPress={() => onChange(segment.key)}
            accessibilityLabel={segment.accessibilityLabel}
            accessibilityRole={segment.accessibilityLabel ? "button" : undefined}
            accessibilityState={segment.accessibilityLabel ? { selected } : undefined}
            {...(segment.accessibilityLabel ? { "aria-pressed": selected } : null)}
            testID={segment.accessibilityLabel ? `segment-${segment.key}` : undefined}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.segmentText,
                { fontSize },
                { color: selected ? t.text : t.muted },
                selected && { fontWeight: "700" },
              ]}
            >
              {segment.label}
            </Text>
            {segment.badge ? (
              <View style={[styles.segmentBadge, { backgroundColor: t.warning }]}>
                <Text maxFontSizeMultiplier={BADGE_MAX_FONT_SCALE} style={styles.segmentBadgeText}>{segment.badge}</Text>
              </View>
            ) : null}
            {segment.messageBadge ? (
              <View
                style={[
                  styles.segmentBadge,
                  { backgroundColor: fixedColours.messageBadge.bg, borderWidth: 1, borderColor: fixedColours.messageBadge.border },
                ]}
              >
                <Text maxFontSizeMultiplier={BADGE_MAX_FONT_SCALE} style={[styles.segmentBadgeText, { color: fixedColours.messageBadge.text }]}>
                  {segment.messageBadge}
                </Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
};

export const FloatingYearPicker = ({
  year,
  years,
  onSelect,
  formatLabel,
}: {
  year: number;
  years: number[];
  onSelect: (year: number) => void;
  formatLabel?: (year: number) => string;
}) => (
  <View pointerEvents="box-none" style={styles.floatingYearPicker}>
    <YearPill year={year} years={years} onSelect={onSelect} formatLabel={formatLabel} />
  </View>
);
