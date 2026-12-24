import { Platform, StyleSheet } from "react-native";
import { FOOTER_GAP } from "@/lib/footerClearance";
import { radius, spacing, fixedColours } from "@/theme";
import { SEGMENT_FONT } from "./segmentFont";

// A count in a fixed-size badge grows with Dynamic Type only this far; past
// it the number spilled out of its circle at the largest text sizes.
export const BADGE_MAX_FONT_SCALE = 1.4;

// Text in a bar of fixed height (the top bar's title, the tabs under it, an
// avatar's initials) grows this far and no further, as iOS caps its own
// navigation bars. At the largest sizes the title was cut in half.
export const CHROME_MAX_FONT_SCALE = 1.3;

export const styles = StyleSheet.create({
  screen: { flex: 1 },
  tabBar: {
    flexDirection: "row",
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    // 44pt+ to tap: the tab reaches 8pt up into the space above the bar, and
    // the margin takes it back so the bar stays where it was.
    paddingTop: spacing.sm + 10,
    marginTop: -8,
    gap: spacing.sm,
  },
  tabLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 4,
    // A label longer than its share of the bar ellipsizes instead of running
    // into the next tab or off the screen.
    maxWidth: "100%",
  },
  tabText: { fontSize: 14.5, letterSpacing: -0.15, flexShrink: 1 },
  tabIndicator: { height: 3, alignSelf: "stretch" },
  tabIndicatorBar: {
    position: "absolute",
    left: 0,
    bottom: 0,
    height: 3,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },
  floatingYearPicker: { position: "absolute", right: spacing.lg, bottom: spacing.md },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: 48,
    gap: spacing.md,
    maxWidth: 720,
    width: "100%",
    alignSelf: "center",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: 0,
    marginBottom: spacing.sm,
  },
  headerText: { flex: 1 },
  headerBack: Platform.select({
    // hitSlop doesn't reach web, so there the box itself is a 44pt target;
    // the margins keep the chevron where it sat as a bare 26pt icon.
    web: {
      width: 44,
      height: 44,
      marginLeft: -15,
      marginRight: -9,
      marginVertical: -8,
      alignItems: "center",
      justifyContent: "center",
    },
    // Native reaches 44pt with hitSlop and keeps its box inside the header.
    default: { marginLeft: -6, justifyContent: "center" },
  }),
  card: {
    borderRadius: radius.lg,
    padding: spacing.lg + 2,
    gap: spacing.sm + 2,
  },
  sectionTitle: { marginTop: spacing.lg, marginBottom: -spacing.xs },
  inlineRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  sectionTitleText: { flexShrink: 1 },
  chip: {
    flexShrink: 0,
    paddingHorizontal: spacing.sm,
    minWidth: 24,
    minHeight: 22,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: { fontSize: 12.5, fontWeight: "700", fontVariant: ["tabular-nums"] },
  facts: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.md, rowGap: 2 },
  // On the web a long unbroken value (a URL, an email) won't shrink below its
  // width or break without these, and runs past its card.
  fact: Platform.select({
    web: { flexShrink: 1, minWidth: 0, maxWidth: "100%", overflowWrap: "anywhere", wordBreak: "break-word" },
    default: { flexShrink: 1 },
  }),
  row: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap", alignItems: "center" },
  rowLoading: { minHeight: 42, alignItems: "center", justifyContent: "center" },
  answer: { gap: 4 },
  loadMore: { alignItems: "center", paddingVertical: spacing.md },
  // 44pt to tap around the 26pt row; the margins keep the layout where it was.
  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: 9,
    marginVertical: -9,
  },
  yearPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: radius.full,
    paddingHorizontal: 14,
    paddingVertical: 9,
    minHeight: 44,
  },
  yearPillText: { fontWeight: "700", fontSize: 15 },
  btn: {
    paddingHorizontal: spacing.lg + 2,
    paddingVertical: 11,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
  },
  btnText: { fontWeight: "700", fontSize: 14.5, letterSpacing: -0.15 },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBadge: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBadgeText: { color: fixedColours.onColour, fontSize: 10, fontWeight: "800" },
  field: { gap: 6 },
  input: {
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    minHeight: 46,
  },
  inputRow: {
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  inputInner: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 11,
    // 44pt to tap, reaching 1.5pt into the row's border so the row stays 46.
    minHeight: 44,
  },
  inputSingleLine: { marginVertical: -1.5 },
  inputMultiline: { minHeight: 88, textAlignVertical: "top" },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    minHeight: 46,
  },
  // The bar's full height inside its border, 44pt, so the whole bar takes the
  // tap (the text alone was 18pt).
  searchInput: { flex: 1, alignSelf: "stretch", fontSize: 15 },
  // The 26pt circle sits in a 44pt target whose negative margins keep the
  // bar's layout: react-native-web ignores hitSlop (26pt), and iOS's 8pt of
  // it made 42pt. Its left reaches only as far as the bar's 8pt gap, so it
  // never covers the input or the spinner beside it.
  searchClearTarget: {
    width: 44,
    height: 44,
    marginVertical: -9,
    marginLeft: -spacing.sm,
    marginRight: -9,
    alignItems: "center",
    justifyContent: "center",
  },
  searchClear: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  optionSheetHeader: {
    userSelect: "none",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingLeft: spacing.xl,
    paddingRight: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  // The 32pt circle sits in a 44pt target, its negative margins keeping the
  // header's layout: react-native-web ignores hitSlop, so the web had 32pt.
  optionSheetCloseTarget: {
    width: 44,
    height: 44,
    margin: -6,
    alignItems: "center",
    justifyContent: "center",
  },
  optionSheetClose: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  // A 44pt box around the web's 40×20 switch. Its margins take back exactly
  // what it adds (2pt a side, 12pt above and below), so the switch stays on
  // the content edge; -12 all round hung it 10pt into the card's padding.
  switchTarget: {
    minWidth: 44,
    minHeight: 44,
    marginHorizontal: -2,
    marginVertical: -12,
    alignItems: "center",
    justifyContent: "center",
  },
  switchOnWeb: { pointerEvents: "none" },
  optionList: { paddingHorizontal: spacing.md, paddingBottom: spacing.lg, gap: 2 },
  confirmContent: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: 14,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 13,
    borderRadius: radius.md,
  },
  error: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  empty: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xxxl,
    paddingHorizontal: spacing.xl,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  emptyMessage: { textAlign: "center", lineHeight: 18 },
  loading: {
    flex: 1,
    minHeight: 200,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarFallback: { alignItems: "center", justifyContent: "center" },
  segmented: {
    flexDirection: "row",
    borderRadius: radius.md,
    padding: 3,
  },
  segmentedPill: { borderRadius: radius.full },
  segmentIndicator: {
    position: "absolute",
    top: 3,
    bottom: 3,
    left: 3,
    borderRadius: radius.sm + 1,
  },
  segment: {
    minHeight: 44,
    flex: 1,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 5,
    borderRadius: radius.sm + 1,
    // 44pt+ to tap: 6pt more padding each side, taken back by the margins, so
    // the segment reaches past the track's edge and the track keeps its height.
    paddingVertical: 15,
    marginVertical: -6,
    paddingHorizontal: 6,
  },
  segmentText: { fontSize: SEGMENT_FONT, fontWeight: "600", letterSpacing: -0.1 },
  segmentBadge: {
    borderRadius: radius.full,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentBadgeText: { color: fixedColours.onColour, fontSize: 11, fontWeight: "800" },
  dialogOuter: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.xl,
  },
  dialog: {
    borderRadius: radius.xl,
    width: "100%",
    maxWidth: 480,
    maxHeight: "70%",
    overflow: "hidden",
    flexDirection: "column",
  },
  sheetScroll: { flexShrink: 1 },
  sheetContent: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    gap: spacing.sm + 2,
  },
  sheetFooter: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    gap: spacing.sm,
  },
  cannotUndo: { flexDirection: "row", alignItems: "center", gap: 8 },
  toast: {
    position: "absolute",
    bottom: 28,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: radius.full,
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  toastText: { fontWeight: "700", fontSize: 13 },
  footerWrap: {
    position: "absolute",
    bottom: FOOTER_GAP,
    paddingHorizontal: spacing.lg,
    maxWidth: 720,
    width: "100%",
    alignSelf: "center",
  },
  // Reaches past the row's side padding (spacing.lg in the footer and the
  // Calendar's bar) and starts a fade's height above it.
  floatingBacking: {
    position: "absolute",
    top: -spacing.xl,
    left: -spacing.lg,
    right: -spacing.lg,
  },
  floatingBackingFade: { height: spacing.xl },
  footerNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.lg - 2,
    borderWidth: 1,
  },
  footerNoteText: { flex: 1, fontWeight: "700" },
  footerInfoBtn: {
    width: 50,
    height: 50,
    borderRadius: radius.lg - 2,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  footerAction: {
    // At least 50, and taller rather than clipped at large text sizes.
    minHeight: 50,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg - 2,
    alignItems: "center",
    justifyContent: "center",
  },
  // Centred, so a label that wraps at large text sizes stays in the middle.
  footerActionText: { fontSize: 16, fontWeight: "700", letterSpacing: -0.2, textAlign: "center" },
  footerSecondary: {
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: spacing.md,
    borderWidth: 1.5,
  },
  footerSecondaryText: { fontSize: 14, fontWeight: "700" },
  footerIconBadge: {
    position: "absolute",
    top: -2,
    right: -2,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
});
