import Ionicons from "@expo/vector-icons/Ionicons";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { FunctionReturnType } from "convex/server";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type ViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "@convex/_generated/api";
import { Id } from "@convex/_generated/dataModel";
import {
  canReverseSignIn,
  eventHasEnded,
  formatEventRange,
  formatSignInTime,
  isMultiDayEvent,
  personKey,
  SOW_SUBGROUP,
} from "@shared/rollcall";
import { eventStaffYear, sydneyCalendarYear } from "@shared/flow";
import { EVENT_GUEST_NAME_MAX } from "@shared/eventGuests";
import {
  ATTENDANCE_ROW_ENTER_MS,
  ATTENDANCE_ROW_LEAVE_MS,
  AttendanceRow as AttendanceRowView,
} from "@/components/AttendanceRow";
import { RollCallRow, type RollCallHandlers } from "@/components/attendance/RollCallRow";
import { FOOTER_MIN_CLEARANCE, footerClearance } from "@/lib/footerClearance";
import { ROLL_CALL_COLUMNS_MIN_HEIGHT, rollCallColumnsHeight } from "@/lib/rollCallColumns";
import { AttendanceTagPill } from "@/components/attendance/AttendanceTagPill";
import { CheckInSheet, useCheckInPending } from "@/components/attendance/CheckInSheet";
import { CreateEventSheet } from "@/components/attendance/CreateEventSheet";
import { EditMemberSheet } from "@/components/attendance/EditMemberSheet";
import { ExportSheet } from "@/components/attendance/ExportSheet";
import { SubgroupPill } from "@/components/attendance/SubgroupPill";
import { useContentWidth } from "@/components/nav/layout";
import { fieldTestID } from "@/components/ui/fieldTestID";
import {
  EmptyState,
  errorMessage,
  FadeInView,
  FooterAction,
  hapticSelect,
  LoadingState,
  Muted,
  Screen,
  SearchField,
  SowSpinner,
  type ToastState,
} from "@/components/ui";
import { radius, spacing, typography, useAppTheme } from "@/theme";
import { SignInPrompt } from "@/components/SignInPrompt";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useHeldValue } from "@/hooks/useHeldValue";
import { backOr } from "@/lib/goBack";

type RosterEntry = FunctionReturnType<typeof api.attendance.roster>[number];
type AttendanceRow = FunctionReturnType<typeof api.attendance.listByEvent>[number];
type Guest = FunctionReturnType<typeof api.eventGuests.listByEvent>[number];

const ROSTER_PAGE_SIZE = 30;
const UNSIGNED_PAGE_SIZE = 10;
const LIKELY_LIMIT = 50;
const SEARCH_DEBOUNCE_MS = 300;
const UNSIGNED_ROW_HEIGHT = 72 + spacing.sm;
const UNSIGNED_VISIBLE_ROWS = 3;
const UNSIGNED_LIST_HEIGHT = UNSIGNED_ROW_HEIGHT * UNSIGNED_VISIBLE_ROWS;

const TWO_COLUMN_MIN_WIDTH = 700;
const META_BESIDE_TITLE_MIN_WIDTH = 600;

const NEWLY_ADDED_CLEAR_MS = ATTENDANCE_ROW_ENTER_MS + 40;

const LEAVE_SETTLE_MS = 80;

const withoutKey = <T extends Set<string> | Map<string, unknown>>(
  collection: T,
  key: string
): T => {
  if (!collection.has(key)) return collection;
  const next = (collection instanceof Set ? new Set(collection) : new Map(collection)) as T;
  next.delete(key);
  return next;
};

const entryOfAttendance = (a: AttendanceRow): RosterEntry => ({
  key: personKey(a),
  kind: a.kind,
  email: a.email ?? undefined,
  memberId: a.memberId,
  name: a.name,
  roles: a.roles,
  campuses: a.campuses,
  university: a.university,
  subtitle:
    [a.kind === "staff" ? a.roles.join(", ") : "", a.subtitle].filter(Boolean).join(", ") ||
    undefined,
  photo: a.photo,
});

const memberSubtitle = (member: {
  roles: string[];
  subtitle?: string;
}): string | undefined => {
  if (member.subtitle) return member.subtitle;
  if (member.roles.length > 0) return member.roles.join(", ");
  return undefined;
};

const signedInSubtitle = (
  member: {
    signInTime: number;
    notes?: string;
    roles: string[];
    subtitle?: string;
  },
  multiDay: boolean
): string => {
  const org = member.roles.length > 0 ? member.roles.join(", ") : "";
  const info = [org, member.subtitle].filter(Boolean).join(", ");
  const trimmed = member.notes?.trim();
  const notePreview = trimmed
    ? `Note: ${trimmed.length > 36 ? `${trimmed.slice(0, 36)}…` : trimmed}`
    : "";
  return [formatSignInTime(member.signInTime, multiDay), notePreview, info]
    .filter(Boolean)
    .join(", ");
};

function CountChip({
  count,
  accessibilityLabel,
  label,
  testID,
}: {
  count: number;
  accessibilityLabel: string;
  label?: string;
  testID?: string;
}) {
  const t = useAppTheme();
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[styles.countPill, { backgroundColor: t.primarySoft }]}
    >
      <Ionicons name="people" size={14} color={t.primary} accessible={false} />
      <Text style={[typography.caption, { color: t.primary, fontWeight: "700" }]}>
        {label ? `${label} ${count}` : count}
      </Text>
    </View>
  );
}

// Adds a guest, or fixes the name of one already added.
function GuestNameForm({
  value,
  onChangeText,
  onCancel,
  onSubmit,
  saving,
  submitLabel,
  submitAccessibilityLabel,
  cancelAccessibilityLabel,
}: {
  value: string;
  onChangeText: (text: string) => void;
  onCancel: () => void;
  onSubmit: () => void;
  saving: boolean;
  submitLabel: string;
  submitAccessibilityLabel: string;
  cancelAccessibilityLabel: string;
}) {
  const t = useAppTheme();
  const blocked = !value.trim() || saving;
  return (
    <View style={[styles.guestForm, { backgroundColor: t.card, borderColor: t.separator }]}>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder="Guest's name"
        placeholderTextColor={t.faint}
        autoFocus
        selectTextOnFocus
        editable={!saving}
        autoCapitalize="words"
        maxLength={EVENT_GUEST_NAME_MAX}
        returnKeyType="done"
        onSubmitEditing={onSubmit}
        accessibilityLabel="Guest's name"
        testID={fieldTestID("Guest's name")}
        style={[typography.body, styles.guestInput, { color: t.text }]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={cancelAccessibilityLabel}
        hitSlop={8}
        onPress={onCancel}
        style={({ pressed }) => pressed && { opacity: 0.6 }}
      >
        <Text style={[typography.caption, { color: t.muted, fontWeight: "700" }]}>Cancel</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={submitAccessibilityLabel}
        accessibilityState={{ disabled: blocked }}
        disabled={blocked}
        onPress={onSubmit}
        style={({ pressed }) => [
          styles.guestAdd,
          { backgroundColor: t.primary, opacity: blocked ? 0.4 : 1 },
          pressed && { opacity: 0.7 },
        ]}
      >
        <Text style={[typography.caption, { color: t.onPrimary, fontWeight: "700" }]}>
          {submitLabel}
        </Text>
      </Pressable>
    </View>
  );
}

export default function EventAttendanceScreen() {
  const t = useAppTheme();
  const router = useRouter();
  const { isAuthenticated } = useConvexAuth();
  const insets = useSafeAreaInsets();
  const footerBottomOffset = spacing.xl;
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const evId = eventId as Id<"events">;

  const event = useQuery(api.events.get, { eventId: evId });
  const attendance = useQuery(api.attendance.listByEvent, { eventId: evId });
  const guests = useQuery(api.eventGuests.listByEvent, { eventId: evId });
  const addGuest = useMutation(api.eventGuests.add);
  const removeGuest = useMutation(api.eventGuests.remove);
  const renameGuest = useMutation(api.eventGuests.rename);
  const eventSubgroup = event?.subgroups[0];
  const roster = useQuery(
    api.attendance.roster,
    event
      ? { year: eventStaffYear(event.dateStart), subgroup: eventSubgroup, eventId: evId, limit: LIKELY_LIMIT }
      : "skip"
  );
  const signIn = useMutation(api.attendance.signIn);
  const checkInPending = useCheckInPending(evId);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const signOut = useMutation(api.attendance.signOut);
  const ensureForStaff = useMutation(api.attendanceMembers.ensureForStaff);
  const metadataFields = useQuery(
    api.attendanceMetadata.list,
    event ? { subgroup: eventSubgroup } : "skip"
  );
  const subgroups = useQuery(api.events.subgroups);
  const signInTags = useQuery(api.weeklyInsights.signInTags, event ? { eventId: evId } : "skip");
  const tagsByKey = useMemo(
    () => new Map((signInTags ?? []).map((tag) => [tag.key, { label: tag.label, colour: tag.colour }])),
    [signInTags]
  );

  const [optimisticSignedIn, setOptimisticSignedIn] = useState<Map<string, RosterEntry>>(
    new Map()
  );
  const [returned, setReturned] = useState<Map<string, RosterEntry>>(new Map());
  const keepReturned = (rows: AttendanceRow[]) =>
    setReturned((prev) => {
      const fresh = rows.filter((row) => !prev.has(personKey(row)));
      if (fresh.length === 0) return prev;
      const next = new Map(prev);
      for (const row of fresh) next.set(personKey(row), entryOfAttendance(row));
      return next;
    });
  const [optimisticSignedOut, setOptimisticSignedOut] = useState<Set<string>>(
    new Set()
  );
  const [signedOutOrder, setSignedOutOrder] = useState<string[]>([]);

  const [remoteSignedIn, setRemoteSignedIn] = useState<Set<string>>(new Set());
  const [remoteSignedOut, setRemoteSignedOut] = useState<
    Map<string, NonNullable<typeof attendance>[number]>
  >(new Map());

  const [leavingUnsigned, setLeavingUnsigned] = useState<Set<string>>(new Set());
  const [leavingSignedIn, setLeavingSignedIn] = useState<
    Map<string, NonNullable<typeof attendance>[number]>
  >(new Map());
  const [rowRetries, setRowRetries] = useState<Map<string, number>>(new Map());
  const retryRow = (key: string) =>
    setRowRetries((prev) => new Map(prev).set(key, (prev.get(key) ?? 0) + 1));

  const [suppressFadeIn, setSuppressFadeIn] = useState<Set<string>>(new Set());
  const [suppressUnsignedFadeIn, setSuppressUnsignedFadeIn] = useState<Set<string>>(
    new Set()
  );

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, SEARCH_DEBOUNCE_MS).trim();
  const [toast, setToast] = useState<ToastState>(null);
  const [eventEditOpen, setEventEditOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [createMemberOpen, setCreateMemberOpen] = useState(false);
  const [createPrefillName, setCreatePrefillName] = useState("");
  const [editMemberId, setEditMemberId] = useState<Id<"attendanceMembers"> | null>(
    null
  );
  const [editAttendance, setEditAttendance] = useState<{
    attendanceId: Id<"attendance">;
    notes?: string;
  } | null>(null);
  const [editUnlocked, setEditUnlocked] = useState(false);
  const [guestFormOpen, setGuestFormOpen] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [addingGuest, setAddingGuest] = useState(false);
  const [removingGuests, setRemovingGuests] = useState<Set<string>>(new Set());
  const [renaming, setRenaming] = useState<{ guestId: Id<"eventGuests">; name: string } | null>(
    null
  );
  const [savingRename, setSavingRename] = useState(false);
  const [unsignedLimit, setUnsignedLimit] = useState(UNSIGNED_PAGE_SIZE);
  const [signedInLimit, setSignedInLimit] = useState(ROSTER_PAGE_SIZE);
  const lastUnsignedEndHeight = useRef(-1);
  const lastSignedInEndHeight = useRef(-1);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset unlock when opening another event
    setEditUnlocked(false);
  }, [event?._id]);

  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setClock(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const pastEvent = event != null && eventHasEnded(event.dateEnd, clock);
  const tagFor = (key: string, memberId?: string | null) =>
    pastEvent ? undefined : (tagsByKey.get(key) ?? (memberId ? tagsByKey.get(`member:${memberId}`) : undefined));
  const canEdit = !pastEvent || editUnlocked;
  const { height: windowHeight } = useWindowDimensions();
  const contentWidth = useContentWidth();
  const twoColumn = contentWidth >= TWO_COLUMN_MIN_WIDTH;
  const metaUnderTitle = contentWidth < META_BESIDE_TITLE_MIN_WIDTH;

  const closeEdit = () => {
    setEditOpen(false);
    setEditAttendance(null);
  };

  const signedInKeys = useMemo(
    () => new Set((attendance ?? []).map((a) => personKey(a)).filter(Boolean)),
    [attendance]
  );

  const checkInMembers = useMemo(
    () =>
      roster?.flatMap((entry) =>
        entry.memberId
          ? [{ memberId: entry.memberId, name: entry.name, university: entry.university ?? null, subtitle: entry.subtitle }]
          : []
      ),
    [roster]
  );
  const signedInMemberIds = useMemo(
    () => new Set<string>((attendance ?? []).map((a) => a.memberId)),
    [attendance]
  );

  const attendanceByKey = useMemo(() => {
    const map = new Map<string, NonNullable<typeof attendance>[number]>();
    for (const row of attendance ?? []) {
      const key = personKey(row);
      if (key) map.set(key, row);
    }
    return map;
  }, [attendance]);

  const transitionTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const timers = transitionTimers.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
    };
  }, []);
  const afterTransition = (id: string, done: () => void) => {
    const timers = transitionTimers.current;
    clearTimeout(timers.get(id));
    timers.set(
      id,
      setTimeout(() => {
        timers.delete(id);
        done();
      }, ATTENDANCE_ROW_LEAVE_MS + LEAVE_SETTLE_MS)
    );
  };
  const cancelTransition = (id: string) => {
    clearTimeout(transitionTimers.current.get(id));
    transitionTimers.current.delete(id);
  };

  const settleRemoteSignedIn = (key: string) => {
    cancelTransition(`remoteIn:${key}`);
    setRemoteSignedIn((s) => withoutKey(s, key));
    setSuppressFadeIn((s) => (s.has(key) ? s : new Set(s).add(key)));
  };
  const settleRemoteSignedOut = (key: string) => {
    cancelTransition(`remoteOut:${key}`);
    setRemoteSignedOut((s) => withoutKey(s, key));
    setSuppressUnsignedFadeIn((s) => (s.has(key) ? s : new Set(s).add(key)));
  };

  const prevSignedInKeysRef = useRef<Set<string>>(new Set());
  const prevAttendanceByKeyRef = useRef<
    Map<string, NonNullable<typeof attendance>[number]>
  >(new Map());
  const remoteSyncInitializedRef = useRef(false);

  useEffect(() => {
    const prevByKey = prevAttendanceByKeyRef.current;
    prevAttendanceByKeyRef.current = attendanceByKey;

    if (!remoteSyncInitializedRef.current) {
      if (attendance === undefined) return;
      remoteSyncInitializedRef.current = true;
      prevSignedInKeysRef.current = signedInKeys;
      return;
    }

    const prev = prevSignedInKeysRef.current;
    const next = signedInKeys;
    prevSignedInKeysRef.current = next;

    const added = [...next].filter((k) => !prev.has(k));
    const removed = [...prev].filter((k) => !next.has(k));
    if (added.length === 0 && removed.length === 0) return;

    if (added.length > 0) {
      const addedSet = new Set(added);
      setSignedOutOrder((order) =>
        order.some((k) => addedSet.has(k))
          ? order.filter((k) => !addedSet.has(k))
          : order
      );
    }

    const confirmedSignedIn = added.filter((k) => optimisticSignedIn.has(k));
    const genuinelyRemoteSignedIn = added.filter((k) => !optimisticSignedIn.has(k));
    const confirmedSignedOut = removed.filter((k) => optimisticSignedOut.has(k));
    const genuinelyRemoteSignedOut = removed.filter((k) => !optimisticSignedOut.has(k));

    if (confirmedSignedIn.length > 0) {
      setOptimisticSignedIn((o) => { const n = new Map(o); for (const k of confirmedSignedIn) n.delete(k); return n.size < o.size ? n : o; });
      setSuppressFadeIn((s) => { const n = new Set(s); for (const k of confirmedSignedIn) n.add(k); return n; });
    }
    if (confirmedSignedOut.length > 0) {
      setOptimisticSignedOut((o) => { const n = new Set(o); for (const k of confirmedSignedOut) n.delete(k); return n.size < o.size ? n : o; });
      setSuppressUnsignedFadeIn((s) => { const n = new Set(s); for (const k of confirmedSignedOut) n.add(k); return n; });
    }
    if (genuinelyRemoteSignedIn.length > 0) {
      setRemoteSignedIn((r) => { const n = new Set(r); for (const k of genuinelyRemoteSignedIn) n.add(k); return n; });
      for (const k of genuinelyRemoteSignedIn) {
        afterTransition(`remoteIn:${k}`, () => settleRemoteSignedIn(k));
      }
    }
    if (genuinelyRemoteSignedOut.length > 0) {
      setRemoteSignedOut((r) => {
        const n = new Map(r);
        for (const k of genuinelyRemoteSignedOut) {
          const row = prevByKey.get(k);
          if (row) n.set(k, row);
        }
        return n;
      });
      keepReturned(genuinelyRemoteSignedOut.flatMap((k) => prevByKey.get(k) ?? []));
      for (const k of genuinelyRemoteSignedOut) {
        afterTransition(`remoteOut:${k}`, () => settleRemoteSignedOut(k));
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- optimisticSignedIn/Out + attendance read as snapshot; only re-run when query fires
  }, [signedInKeys]);

  const searchQuery = search.trim().toLowerCase();
  const isSearching = searchQuery.length > 0;
  const serverSearching = isSearching && debouncedSearch.length > 0;
  const { value: searchResults, stale: searchStale } = useHeldValue(
    useQuery(
      api.attendance.searchRoster,
      serverSearching ? { eventId: evId, search: debouncedSearch } : "skip"
    ),
    serverSearching ? "search" : "idle"
  );
  const searchLoading =
    isSearching && (search.trim() !== debouncedSearch || searchResults === undefined || searchStale);

  const matchesSearch = useCallback(
    (p: {
      name: string;
      email?: string | null;
      subtitle?: string;
      roles?: string[];
      university?: string;
    }) =>
      p.name.toLowerCase().includes(searchQuery) ||
      (p.email?.toLowerCase().includes(searchQuery) ?? false) ||
      (p.subtitle?.toLowerCase().includes(searchQuery) ?? false) ||
      (p.roles?.some((role) => role.toLowerCase().includes(searchQuery)) ??
        false) ||
      (p.university?.toLowerCase().includes(searchQuery) ?? false),
    [searchQuery]
  );
  // Until the newest search arrives, the last one's results stay only while they
  // still match what's typed.
  const liveSearchResults = useMemo(
    () => (searchLoading ? searchResults?.filter(matchesSearch) : searchResults),
    [searchLoading, searchResults, matchesSearch]
  );

  const columnsRef = useRef<ViewInstance>(null);
  const [columnsHeight, setColumnsHeight] = useState<number>();
  const [footerHeight, setFooterHeight] = useState(0);
  const hasFooter = (isSearching && canEdit) || pastEvent;
  const measureColumns = useCallback(() => {
    columnsRef.current?.measureInWindow((_x, y) => {
      const gap = footerClearance(
        footerHeight,
        insets.bottom + (hasFooter ? FOOTER_MIN_CLEARANCE : spacing.md)
      );
      setColumnsHeight(rollCallColumnsHeight(windowHeight, y, gap));
    });
  }, [windowHeight, insets.bottom, hasFooter, footerHeight]);
  useEffect(() => {
    measureColumns();
  }, [measureColumns, twoColumn]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset paging when roster/search changes
    setUnsignedLimit(UNSIGNED_PAGE_SIZE);
    setSignedInLimit(ROSTER_PAGE_SIZE);
    lastUnsignedEndHeight.current = -1;
    lastSignedInEndHeight.current = -1;
  }, [search, event?._id]);

  const pool = useMemo(() => {
    const rows = [...(roster ?? [])];
    const keys = new Set(rows.map((m) => m.key));
    for (const [key, entry] of returned) if (!keys.has(key)) rows.push(entry);
    return rows;
  }, [roster, returned]);
  const searchKeys = useMemo(
    () => new Set((isSearching ? (liveSearchResults ?? []) : []).map((m) => m.key)),
    [isSearching, liveSearchResults]
  );
  const searchExtras = useMemo(() => {
    const keys = new Set(pool.map((m) => m.key));
    return isSearching ? (liveSearchResults ?? []).filter((m) => !keys.has(m.key)) : [];
  }, [pool, liveSearchResults, isSearching]);
  const rosterByKey = useMemo(() => {
    const map = new Map<string, RosterEntry>();
    for (const m of [...pool, ...searchExtras]) map.set(m.key, m);
    for (const [key, m] of optimisticSignedIn) if (!map.has(key)) map.set(key, m);
    return map;
  }, [pool, searchExtras, optimisticSignedIn]);

  const signedInList = useMemo(() => {
    const enteringKeys = new Set(
      [...optimisticSignedIn.keys(), ...remoteSignedIn].filter((key) => rosterByKey.has(key))
    );
    const real = (attendance ?? []).filter((a) => !enteringKeys.has(personKey(a)));
    const realKeys = new Set(real.map((a) => personKey(a)));
    const leaving = new Map<string, NonNullable<typeof attendance>[number]>();
    for (const [key, row] of [...leavingSignedIn, ...remoteSignedOut]) {
      if (!realKeys.has(key) && !enteringKeys.has(key)) leaving.set(key, row);
    }
    const withExiting =
      leaving.size > 0
        ? [...real, ...leaving.values()].sort((a, b) => b.signInTime - a.signInTime)
        : real;
    if (enteringKeys.size === 0) return withExiting;
    // eslint-disable-next-line react-hooks/purity -- optimistic placeholder timestamp, replaced on confirm
    const now = Date.now();
    // eslint-disable-next-line no-restricted-syntax -- an optimistic row has no `kind`, and null ids, until the server confirms it (docs/agent-retro.md, follow-ups)
    const pending = [...enteringKeys]
      .map((key) => rosterByKey.get(key))
      .filter((m): m is RosterEntry => m != null)
      .map((m) => ({
        _id: `optimistic:${m.key}` as NonNullable<typeof attendance>[number]["_id"],
        _creationTime: now,
        eventId: evId,
        name: m.name,
        subtitle: m.subtitle,
        photo: m.photo ?? null,
        university: m.university,
        email: m.email ?? null,
        memberId: m.memberId ?? null,
        roles: m.roles,
        campuses: m.campuses,
        signInTime: now,
        notes: undefined,
        key: m.key,
      })) as unknown as NonNullable<typeof attendance>;
    return [...pending, ...withExiting];
  }, [attendance, optimisticSignedIn, remoteSignedIn, remoteSignedOut, leavingSignedIn, rosterByKey, evId]);

  const signedInByKey = useMemo(
    () => new Map(signedInList.map((a) => [personKey(a), a])),
    [signedInList]
  );

  const unsignedList = useMemo(() => {
    const enteringKeys = new Set([...optimisticSignedOut, ...remoteSignedOut.keys()]);
    const real = pool.filter(
      (m) =>
        !enteringKeys.has(m.key) &&
        (!signedInKeys.has(m.key) || remoteSignedIn.has(m.key) || leavingUnsigned.has(m.key))
    );
    const pending = [...enteringKeys]
      .map((key) => rosterByKey.get(key))
      .filter((m): m is RosterEntry => m != null);
    const combined = enteringKeys.size === 0 ? real : [...pending, ...real];

    if (signedOutOrder.length === 0) return combined;
    const rank = new Map(signedOutOrder.map((k, i) => [k, i]));
    const pinned: RosterEntry[] = [];
    const rest: RosterEntry[] = [];
    for (const m of combined) (rank.has(m.key) ? pinned : rest).push(m);
    pinned.sort((a, b) => rank.get(a.key)! - rank.get(b.key)!);
    return [...pinned, ...rest];
  }, [pool, signedInKeys, optimisticSignedOut, remoteSignedIn, remoteSignedOut, leavingUnsigned, rosterByKey, signedOutOrder]);

  const unsignedKeySig = useMemo(
    () => unsignedList.map((m) => m.key).join(" "),
    [unsignedList]
  );
  const [prevUnsignedSig, setPrevUnsignedSig] = useState<string | null>(null);
  const [newlyAddedUnsigned, setNewlyAddedUnsigned] = useState<Set<string>>(
    () => new Set()
  );
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset per-event baseline
    setPrevUnsignedSig(null);
    setNewlyAddedUnsigned(new Set());
    setSignedOutOrder([]);
    setSuppressUnsignedFadeIn(new Set());
    setReturned(new Map());
  }, [event?._id]);
  if (roster !== undefined && prevUnsignedSig !== unsignedKeySig) {
    const prevKeys =
      prevUnsignedSig === null
        ? null
        : new Set(prevUnsignedSig.split(" ").filter(Boolean));
    const added = new Set<string>();
    if (prevKeys) {
      for (const m of unsignedList) if (!prevKeys.has(m.key)) added.add(m.key);
    }
    setPrevUnsignedSig(unsignedKeySig);
    setNewlyAddedUnsigned(added);
  }

  useEffect(() => {
    if (newlyAddedUnsigned.size === 0) return;
    const keys = newlyAddedUnsigned;
    const timer = setTimeout(() => {
      setSuppressUnsignedFadeIn((s) => {
        const n = new Set(s);
        for (const k of keys) n.add(k);
        return n;
      });
      setNewlyAddedUnsigned((prev) => (prev === keys ? new Set() : prev));
    }, NEWLY_ADDED_CLEAR_MS);
    return () => clearTimeout(timer);
  }, [newlyAddedUnsigned]);

  const filteredUnsignedList = useMemo(() => {
    if (!isSearching) return unsignedList;
    const found = searchExtras.filter(
      (m) =>
        !optimisticSignedOut.has(m.key) &&
        !remoteSignedOut.has(m.key) &&
        (!signedInKeys.has(m.key) || remoteSignedIn.has(m.key) || leavingUnsigned.has(m.key))
    );
    return [...unsignedList.filter((m) => matchesSearch(m) || searchKeys.has(m.key)), ...found];
  }, [
    unsignedList,
    isSearching,
    matchesSearch,
    searchKeys,
    searchExtras,
    optimisticSignedOut,
    remoteSignedOut,
    signedInKeys,
    remoteSignedIn,
    leavingUnsigned,
  ]);
  const filteredSignedInList = useMemo(
    () => (isSearching ? signedInList.filter(matchesSearch) : signedInList),
    [signedInList, isSearching, matchesSearch]
  );

  const pendingSignedIn = [...optimisticSignedIn.keys()].filter(
    (k) => !signedInKeys.has(k)
  ).length;
  const pendingSignedOut = [...optimisticSignedOut].filter((k) =>
    signedInKeys.has(k)
  ).length;
  const shownGuests = (guests ?? []).filter((g) => !removingGuests.has(g._id));
  const filteredGuests = isSearching
    ? shownGuests.filter((g) => g.name.toLowerCase().includes(searchQuery))
    : shownGuests;
  const optimisticSignedInCount =
    (attendance?.length ?? 0) + pendingSignedIn - pendingSignedOut + shownGuests.length;
  const optimisticUnsignedCount = pool.filter(
    (m) =>
      !(
        optimisticSignedIn.has(m.key) ||
        (signedInKeys.has(m.key) && !optimisticSignedOut.has(m.key))
      )
  ).length;

  const visibleUnsigned = filteredUnsignedList.slice(0, unsignedLimit);
  const visibleSignedIn = filteredSignedInList.slice(0, signedInLimit);
  const hasMoreUnsigned = visibleUnsigned.length < filteredUnsignedList.length;
  const hasMoreSignedIn = visibleSignedIn.length < filteredSignedInList.length;

  const onUnsignedScroll = useCallback(
    (e: { nativeEvent: { layoutMeasurement: { height: number }; contentOffset: { y: number }; contentSize: { height: number } } }) => {
      const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
      if (contentSize.height < lastUnsignedEndHeight.current) {
        lastUnsignedEndHeight.current = -1;
      }
      if (!hasMoreUnsigned) return;
      const distance =
        contentSize.height - (contentOffset.y + layoutMeasurement.height);
      if (distance < 200 && contentSize.height > lastUnsignedEndHeight.current) {
        lastUnsignedEndHeight.current = contentSize.height;
        setUnsignedLimit((limit) => limit + UNSIGNED_PAGE_SIZE);
      }
    },
    [hasMoreUnsigned]
  );
  const onSignedInColumnScroll = useCallback(
    (e: { nativeEvent: { layoutMeasurement: { height: number }; contentOffset: { y: number }; contentSize: { height: number } } }) => {
      const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
      if (contentSize.height < lastSignedInEndHeight.current) {
        lastSignedInEndHeight.current = -1;
      }
      if (!hasMoreSignedIn) return;
      const distance =
        contentSize.height - (contentOffset.y + layoutMeasurement.height);
      if (distance < 200 && contentSize.height > lastSignedInEndHeight.current) {
        lastSignedInEndHeight.current = contentSize.height;
        setSignedInLimit((limit) => limit + ROSTER_PAGE_SIZE);
      }
    },
    [hasMoreSignedIn]
  );
  const loadMoreSignedIn = useCallback(() => {
    if (!hasMoreSignedIn) return;
    setSignedInLimit((limit) => limit + ROSTER_PAGE_SIZE);
  }, [hasMoreSignedIn]);

  const onSignInStart = (m: RosterEntry) => {
    setOptimisticSignedIn((prev) => new Map(prev).set(m.key, m));
    setLeavingUnsigned((prev) => new Set(prev).add(m.key));
    afterTransition(`signIn:${m.key}`, () =>
      setLeavingUnsigned((prev) => withoutKey(prev, m.key))
    );
    setSignedOutOrder((order) =>
      order.includes(m.key) ? order.filter((k) => k !== m.key) : order
    );
  };
  const onSignIn = (m: RosterEntry) => {
    if (!canEdit) return;
    hapticSelect();
    const onFailure = (e: unknown) => {
      setOptimisticSignedIn((prev) => {
        const next = new Map(prev);
        next.delete(m.key);
        return next;
      });
      cancelTransition(`signIn:${m.key}`);
      setLeavingUnsigned((prev) => withoutKey(prev, m.key));
      retryRow(m.key);
      setToast({ text: errorMessage(e), tone: "error" });
    };
    if (m.kind === "staff" && m.email) {
      void signIn({ eventId: evId, email: m.email }).catch(onFailure);
    } else if (m.memberId) {
      void signIn({ eventId: evId, memberId: m.memberId as Id<"attendanceMembers"> }).catch(
        onFailure
      );
    }
  };
  const onSignOutStart = (a: NonNullable<typeof attendance>[number]) => {
    const key = personKey(a);
    if (!key) return;
    keepReturned([a]);
    setOptimisticSignedOut((prev) => new Set(prev).add(key));
    setLeavingSignedIn((prev) => new Map(prev).set(key, a));
    afterTransition(`signOut:${key}`, () =>
      setLeavingSignedIn((prev) => withoutKey(prev, key))
    );
    setSignedOutOrder((order) => [key, ...order.filter((k) => k !== key)]);
  };
  const onSignOut = (a: NonNullable<typeof attendance>[number]) => {
    if (!canEdit) return;
    hapticSelect();
    const key = personKey(a);
    const onFailure = (e: unknown) => {
      if (key) {
        setOptimisticSignedOut((prev) => {
          const next = new Set(prev);
          next.delete(key);
          return next;
        });
        cancelTransition(`signOut:${key}`);
        setLeavingSignedIn((prev) => withoutKey(prev, key));
        retryRow(key);
      }
      setToast({ text: errorMessage(e), tone: "error" });
    };
    if (a.email) void signOut({ eventId: evId, email: a.email }).catch(onFailure);
    else if (a.memberId) void signOut({ eventId: evId, memberId: a.memberId }).catch(onFailure);
  };

  const openMemberEdit = (memberId: Id<"attendanceMembers">) => {
    setEditMemberId(memberId);
    setEditOpen(true);
  };

  const openCreateMember = () => {
    if (!canEdit) return;
    hapticSelect();
    setCreatePrefillName(search.trim());
    setCreateMemberOpen(true);
  };

  const onMemberCreated = (memberId: Id<"attendanceMembers">) => {
    if (!canEdit) return;
    hapticSelect();
    void signIn({ eventId: evId, memberId }).catch((e: unknown) =>
      setToast({ text: errorMessage(e), tone: "error" })
    );
    setSearch("");
  };

  // The guest form is read-only while it saves, so clearing it can't drop new
  // typing; search stays editable, so it's cleared only if it still holds the
  // submitted name.
  const onAddGuest = async (rawName: string, from: "form" | "search") => {
    const name = rawName.trim();
    if (!canEdit || !name || addingGuest) return;
    hapticSelect();
    setAddingGuest(true);
    try {
      await addGuest({ eventId: evId, name });
      setToast({ text: `Added ${name} as a guest for this event only.` });
      if (from === "form") {
        setGuestName("");
        setGuestFormOpen(false);
      } else {
        setSearch((current) => (current === rawName ? "" : current));
      }
    } catch (e) {
      setToast({ text: errorMessage(e), tone: "error" });
    } finally {
      setAddingGuest(false);
    }
  };

  const onRenameGuest = async () => {
    if (!renaming || !canEdit || savingRename) return;
    const { guestId } = renaming;
    const name = renaming.name.trim();
    if (!name) return;
    hapticSelect();
    setSavingRename(true);
    try {
      await renameGuest({ guestId, name });
      // Another guest's name box may have opened while this one saved.
      setRenaming((current) => (current?.guestId === guestId ? null : current));
    } catch (e) {
      setToast({ text: errorMessage(e), tone: "error" });
    } finally {
      setSavingRename(false);
    }
  };

  const onRemoveGuest = (guest: Guest) => {
    if (!canEdit) return;
    hapticSelect();
    setRemovingGuests((prev) => new Set(prev).add(guest._id));
    void removeGuest({ guestId: guest._id })
      .catch((e: unknown) => setToast({ text: errorMessage(e), tone: "error" }))
      .finally(() => setRemovingGuests((prev) => withoutKey(prev, guest._id)));
  };

  const openEdit = async (opts: {
    memberId?: Id<"attendanceMembers">;
    staffEmail?: string;
    attendance?: { attendanceId: Id<"attendance">; notes?: string };
  }) => {
    if (!canEdit) return;
    hapticSelect();
    setEditAttendance(opts.attendance ?? null);
    try {
      let id = opts.memberId;
      if (!id && opts.staffEmail) {
        id = await ensureForStaff({
          staffEmail: opts.staffEmail,
          staffYear: event ? eventStaffYear(event.dateStart) : undefined,
        });
      }
      if (id) openMemberEdit(id);
    } catch (e) {
      console.error("ensureForStaff failed", e);
      setToast({ text: errorMessage(e), tone: "error" });
    }
  };

  const editRosterEntry = (m: RosterEntry) => {
    if (m.memberId) {
      void openEdit({ memberId: m.memberId as Id<"attendanceMembers"> });
    } else if (m.email) {
      void openEdit({ staffEmail: m.email });
    }
  };

  const editSignedIn = (a: NonNullable<typeof attendance>[number]) => {
    const attendanceCtx = { attendanceId: a._id, notes: a.notes };
    if (a.memberId) void openEdit({ memberId: a.memberId, attendance: attendanceCtx });
    else if (a.email) void openEdit({ staffEmail: a.email, attendance: attendanceCtx });
  };

  const rollCallImpl: RollCallHandlers = {
    actionStart: (mode, key) => {
      if (mode === "suggested") {
        const m = rosterByKey.get(key);
        if (m) onSignInStart(m);
      } else {
        const a = signedInByKey.get(key);
        if (a) onSignOutStart(a);
      }
    },
    action: (mode, key) => {
      if (mode === "suggested") {
        const m = rosterByKey.get(key);
        if (m) onSignIn(m);
      } else {
        const a = signedInByKey.get(key);
        if (a) onSignOut(a);
      }
    },
    edit: (mode, key) => {
      if (mode === "suggested") {
        const m = rosterByKey.get(key);
        if (m) editRosterEntry(m);
      } else {
        const a = signedInByKey.get(key);
        if (a) editSignedIn(a);
      }
    },
    exited: (mode, key) => {
      if (mode === "suggested") settleRemoteSignedIn(key);
      else settleRemoteSignedOut(key);
    },
  };
  const rollCallImplRef = useRef(rollCallImpl);
  useLayoutEffect(() => {
    rollCallImplRef.current = rollCallImpl;
  });
  const rollCallHandlers = useMemo<RollCallHandlers>(
    () => ({
      actionStart: (mode, key) => rollCallImplRef.current.actionStart(mode, key),
      action: (mode, key) => rollCallImplRef.current.action(mode, key),
      edit: (mode, key) => rollCallImplRef.current.edit(mode, key),
      exited: (mode, key) => rollCallImplRef.current.exited(mode, key),
    }),
    []
  );

  if (
    event === undefined ||
    attendance === undefined ||
    guests === undefined ||
    subgroups === undefined
  ) {
    return <LoadingState />;
  }
  if (event === null) {
    return (
      <Screen
        title="Event"
        onBack={() => backOr(router, "/attendance")}
      >
        {isAuthenticated ? (
          <EmptyState
            icon="lock-closed-outline"
            title="Event not found"
            message="It may have been deleted, or it isn't one you can see."
          />
        ) : (
          <SignInPrompt what="event" />
        )}
      </Screen>
    );
  }
  if (roster === undefined) return <LoadingState />;

  const showGuestLink = canEdit && !isSearching && !guestFormOpen;
  const closeGuestForm = () => {
    setGuestFormOpen(false);
    setGuestName("");
  };
  const notSignedInHeader = (
    <>
      <View style={[styles.section, styles.sectionHeader]}>
        <View style={styles.sectionTitle}>
          <Text style={[typography.label, { color: t.muted }]}>Not signed in</Text>
          {showGuestLink ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add a guest for this event only"
              testID="add-guest"
              hitSlop={GUEST_HIT_SLOP}
              onPress={() => {
                hapticSelect();
                setGuestFormOpen(true);
              }}
              style={({ pressed }) => [styles.guestTarget, pressed && { opacity: 0.6 }]}
            >
              <View style={[styles.guestLink, { backgroundColor: t.card, borderColor: t.separator }]}>
                <Ionicons name="add" size={12} color={t.muted} />
                <Text style={[typography.caption, styles.guestLinkText, { color: t.muted }]}>
                  Guest
                </Text>
              </View>
            </Pressable>
          ) : null}
        </View>
        <CountChip
          count={optimisticUnsignedCount}
          accessibilityLabel={`${optimisticUnsignedCount} not signed in`}
        />
      </View>
      {guestFormOpen && canEdit ? (
        <View style={styles.guestFormWrap}>
          <GuestNameForm
            value={guestName}
            onChangeText={setGuestName}
            onCancel={closeGuestForm}
            onSubmit={() => void onAddGuest(guestName, "form")}
            saving={addingGuest}
            submitLabel="Add"
            submitAccessibilityLabel="Add guest"
            cancelAccessibilityLabel="Cancel adding a guest"
          />
        </View>
      ) : null}
    </>
  );

  const signedInHeader = (
    <View style={[styles.section, styles.sectionHeader]}>
      <Text style={[typography.label, { color: t.muted }]}>Signed in</Text>
      <CountChip
        count={optimisticSignedInCount}
        accessibilityLabel={`${optimisticSignedInCount} signed in`}
      />
    </View>
  );

  const unsignedRows = (
    <>
      {visibleUnsigned.map((m, index) => {
        const isEntering =
          optimisticSignedOut.has(m.key) ||
          remoteSignedOut.has(m.key) ||
          newlyAddedUnsigned.has(m.key);
        const isExiting = remoteSignedIn.has(m.key);
        const isAnimating = isEntering || isExiting;
        const busy = isAnimating || leavingUnsigned.has(m.key);
        const isSuppressed = suppressUnsignedFadeIn.has(m.key);
        const rowKey = `${m.key}#${rowRetries.get(m.key) ?? 0}`;
        const row = (
          <RollCallRow
            rowKey={m.key}
            mode="suggested"
            name={m.name}
            subtitle={memberSubtitle(m)}
            photo={m.photo ?? null}
            university={m.university}
            roles={m.roles}
            tag={tagFor(m.key)}
            disabled={busy || !canEdit}
            dimmed={!canEdit}
            entering={isEntering}
            exiting={isExiting}
            actionable={!busy && canEdit}
            editable={!busy && canEdit}
            handlers={rollCallHandlers}
          />
        );
        return isAnimating || isSuppressed ? (
          <View key={rowKey}>{row}</View>
        ) : (
          <FadeInView key={rowKey} delay={Math.min(index, 12) * 35}>{row}</FadeInView>
        );
      })}
      {visibleUnsigned.length < filteredUnsignedList.length ? (
        <View style={{ alignItems: "center", paddingVertical: spacing.sm }}>
          <SowSpinner size={28} />
        </View>
      ) : null}
    </>
  );

  const signedInStaggerOffset = Math.min(visibleUnsigned.length, UNSIGNED_VISIBLE_ROWS);
  const multiDay = isMultiDayEvent(event.dateStart, event.dateEnd);

  const signedInRows = (
    <>
      {visibleSignedIn.map((a, index) => {
        const aKey = personKey(a);
        const isEntering = (a._id as string).startsWith("optimistic:");
        const isExiting = remoteSignedOut.has(aKey);
        const isAnimating = isEntering || isExiting;
        const busy = isAnimating || leavingSignedIn.has(aKey);
        const isSuppressed = suppressFadeIn.has(aKey);
        const signOutLocked = !canReverseSignIn(event, a.addedAt ?? a.signInTime, clock);
        const rowKey = `${aKey || (a._id)}#${rowRetries.get(aKey) ?? 0}`;
        const row = (
          <RollCallRow
            rowKey={aKey}
            mode="signedIn"
            name={a.name}
            subtitle={signedInSubtitle(a, multiDay)}
            photo={a.photo ?? null}
            university={a.university}
            roles={a.roles}
            tag={tagFor(aKey, a.memberId)}
            disabled={!canEdit || busy}
            actionDisabled={signOutLocked}
            dimmed={!canEdit}
            entering={isEntering}
            exiting={isExiting}
            actionable={!busy}
            editable={canEdit && !busy}
            handlers={rollCallHandlers}
          />
        );
        return isAnimating || isSuppressed ? (
          <View key={rowKey}>{row}</View>
        ) : (
          <FadeInView key={rowKey} delay={Math.min(signedInStaggerOffset + index, 12) * 35}>
            {row}
          </FadeInView>
        );
      })}
      {visibleSignedIn.length < filteredSignedInList.length ? (
        <View style={{ alignItems: "center", paddingVertical: spacing.sm }}>
          <SowSpinner size={28} />
        </View>
      ) : (
        <>
          {filteredGuests.map((g) =>
            canEdit && renaming?.guestId === g._id ? (
              <View key={g._id} style={styles.guestRenameWrap}>
                <GuestNameForm
                  value={renaming.name}
                  onChangeText={(name) => setRenaming({ guestId: g._id, name })}
                  onCancel={() => setRenaming(null)}
                  onSubmit={() => void onRenameGuest()}
                  saving={savingRename}
                  submitLabel="Save"
                  submitAccessibilityLabel="Save guest's name"
                  cancelAccessibilityLabel="Cancel renaming the guest"
                />
              </View>
            ) : (
              <AttendanceRowView
                key={g._id}
                mode="signedIn"
                name={g.name}
                subtitle={formatSignInTime(g.addedAt, multiDay)}
                photo={null}
                showCampus={false}
                tag={{ label: "Guest", colour: t.muted }}
                disabled={!canEdit}
                actionDisabled={!canReverseSignIn(event, g.addedAt, clock)}
                dimmed={!canEdit}
                onAction={() => onRemoveGuest(g)}
                onEdit={canEdit ? () => setRenaming({ guestId: g._id, name: g.name }) : undefined}
                editLabel="Rename guest"
              />
            )
          )}
        </>
      )}
    </>
  );

  const unsignedEmptyState = isSearching ? null : (
    <Muted>
      {optimisticSignedInCount > 0
        ? "Everyone expected is signed in."
        : "Search to sign people in."}
    </Muted>
  );

  // Everyone at the event: members signed in plus guests, the event's headcount.
  const totalChip = (
    <CountChip
      count={optimisticSignedInCount}
      label="Total"
      testID="attendance-total"
      accessibilityLabel={`${optimisticSignedInCount} attended in total, including guests`}
    />
  );

  const eventActions = (
    <View style={[styles.headerActions, metaUnderTitle && styles.headerActionsUnder]}>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Edit event"
      accessibilityState={{ disabled: !canEdit }}
      disabled={!canEdit}
      onPress={() => {
        if (!canEdit) return;
        setEventEditOpen(true);
      }}
      hitSlop={PILL_HIT_SLOP}
      style={({ pressed }) => [
        styles.actionTarget,
        { opacity: canEdit ? 1 : 0.4 },
        pressed && canEdit && { opacity: 0.7 },
      ]}
    >
      <View style={[styles.editEventButton, { borderColor: t.primary }]}>
        <Text style={[typography.caption, styles.editEventText, { color: t.primary }]}>
          Edit
        </Text>
      </View>
    </Pressable>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        checkInPending && checkInPending.length > 0
          ? `Self check-in, ${checkInPending.length} waiting`
          : "Self check-in"
      }
      onPress={() => setCheckInOpen(true)}
      hitSlop={PILL_HIT_SLOP}
      style={({ pressed }) => [styles.actionTarget, pressed && { opacity: 0.7 }]}
    >
      <View
        style={[
          styles.editEventButton,
          styles.checkInButton,
          {
            borderColor: t.primary,
            backgroundColor: checkInPending && checkInPending.length > 0 ? t.primary : "transparent",
          },
        ]}
      >
        <Ionicons
          name="qr-code-outline"
          size={14}
          color={checkInPending && checkInPending.length > 0 ? t.onPrimary : t.primary}
        />
        {checkInPending && checkInPending.length > 0 ? (
          <Text style={[typography.caption, styles.editEventText, { color: t.onPrimary }]}>
            {checkInPending.length}
          </Text>
        ) : null}
      </View>
    </Pressable>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Export event attendance"
      onPress={() => setExportOpen(true)}
      hitSlop={PILL_HIT_SLOP}
      style={({ pressed }) => [styles.actionTarget, pressed && { opacity: 0.7 }]}
    >
      <View style={[styles.editEventButton, { borderColor: t.primary }]}>
        <Ionicons name="download-outline" size={14} color={t.primary} />
      </View>
    </Pressable>
    {metaUnderTitle ? null : totalChip}
    </View>
  );
  const eventDate = (
    <View style={{ gap: 2 }}>
      <Text style={[typography.caption, { color: t.muted }]}>
        {formatEventRange(event.dateStart, event.dateEnd)}
      </Text>
      {event.eventRequestId ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push(`/event-requests/${event.eventRequestId}`)}
          hitSlop={6}
          style={({ pressed }) => pressed && { opacity: 0.6 }}
        >
          <Text style={[typography.caption, { color: t.primary, fontWeight: "700" }]}>
            From an event request ›
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
  const eventMeta = metaUnderTitle ? (
    <View style={styles.metaUnderTitle}>
      {eventDate}
      {eventActions}
    </View>
  ) : (
    <View style={styles.headerMeta}>
      {eventActions}
      {eventDate}
    </View>
  );

  return (
    <Screen
      title={event.name}
      subtitle="Attendance"
      onBack={() => backOr(router, "/attendance")}
      toast={toast}
      maxWidth={840}
      stickyHeaderIndices={twoColumn ? undefined : [1]}
      onEndReached={
        !twoColumn && hasMoreSignedIn ? loadMoreSignedIn : undefined
      }
      headerRight={metaUnderTitle ? totalChip : eventMeta}
      onFooterHeightChange={setFooterHeight}
      footer={
        isSearching && canEdit ? (
          <FooterAction
            title={`Create "${
              search.trim().length > 22
                ? `${search.trim().slice(0, 22)}…`
                : search.trim()
            }"`}
            onPress={openCreateMember}
            secondary={{
              title: "Guest",
              icon: "person-add-outline",
              accessibilityLabel: `Add "${search.trim()}" as a guest for this event only`,
              disabled: addingGuest,
              onPress: () => void onAddGuest(search, "search"),
            }}
            bottomOffset={footerBottomOffset}
          />
        ) : pastEvent ? (
          <FooterAction
            title={editUnlocked ? "Disable editing" : "Enable editing"}
            note={editUnlocked ? null : "This event has ended."}
            onPress={() => {
              hapticSelect();
              setEditUnlocked((unlocked) => !unlocked);
            }}
            bottomOffset={footerBottomOffset}
          />
        ) : undefined
      }
    >
      <View collapsable={false}>
      {metaUnderTitle ? eventMeta : null}
      <View style={styles.badgeRow}>
        <View style={styles.badgeGroup}>
          {event.subgroups.map((s) => (
            <SubgroupPill key={s} subgroup={s} />
          ))}
        </View>
        {event.tags && event.tags.length > 0 ? (
          <View style={[styles.badgeGroup, styles.badgeGroupRight, styles.tagGroup]}>
            {event.tags.map((tag) => (
              <AttendanceTagPill key={tag._id} name={tag.name} colour={tag.colour} small />
            ))}
          </View>
        ) : null}
      </View>

      </View>

      <View style={{ backgroundColor: t.background, paddingTop: spacing.sm }}>
        <SearchField
          value={search}
          onChangeText={setSearch}
          placeholder="Search members…"
          loading={searchLoading}
          style={styles.search}
        />
      </View>

      {twoColumn ? (
        <View
          ref={columnsRef}
          onLayout={measureColumns}
          style={[
            styles.columns,
            { height: columnsHeight ?? ROLL_CALL_COLUMNS_MIN_HEIGHT },
          ]}
        >
          <View style={styles.column}>
            {notSignedInHeader}
            {filteredUnsignedList.length === 0 ? (
              unsignedEmptyState
            ) : (
              <ScrollView
                style={styles.columnScroll}
                nestedScrollEnabled
                showsVerticalScrollIndicator
                keyboardShouldPersistTaps="handled"
                scrollEventThrottle={16}
                onScroll={onUnsignedScroll}
              >
                {unsignedRows}
              </ScrollView>
            )}
          </View>
          <View style={styles.column}>
            {signedInHeader}
            <ScrollView
              style={styles.columnScroll}
              nestedScrollEnabled
              showsVerticalScrollIndicator
              keyboardShouldPersistTaps="handled"
              scrollEventThrottle={16}
              onScroll={onSignedInColumnScroll}
            >
              {signedInRows}
            </ScrollView>
          </View>
        </View>
      ) : (
        <>
          {notSignedInHeader}
          {filteredUnsignedList.length === 0 ? (
            unsignedEmptyState
          ) : (
            <ScrollView
              style={styles.unsignedScroll}
              nestedScrollEnabled
              showsVerticalScrollIndicator
              keyboardShouldPersistTaps="handled"
              scrollEventThrottle={16}
              onScroll={onUnsignedScroll}
            >
              {unsignedRows}
            </ScrollView>
          )}
          {signedInHeader}
          <View>{signedInRows}</View>
        </>
      )}
      {twoColumn ? null : <View style={{ height: spacing.xxl }} />}

      {metadataFields ? (
        <EditMemberSheet
          visible={editOpen}
          onClose={closeEdit}
          year={sydneyCalendarYear(new Date(event.dateStart))}
          staffYear={eventStaffYear(event.dateStart)}
          memberId={editMemberId}
          metadataFields={metadataFields}
          eventAttendance={editAttendance}
        />
      ) : null}
      {metadataFields ? (
        <EditMemberSheet
          visible={createMemberOpen}
          onClose={() => setCreateMemberOpen(false)}
          year={sydneyCalendarYear(new Date(event.dateStart))}
          staffYear={eventStaffYear(event.dateStart)}
          memberId={null}
          metadataFields={metadataFields}
          prefillName={createPrefillName}
          onCreated={onMemberCreated}
        />
      ) : null}
      <CheckInSheet
        eventId={evId}
        visible={checkInOpen}
        onClose={() => setCheckInOpen(false)}
        members={checkInMembers}
        signedInMemberIds={signedInMemberIds}
      />
      <CreateEventSheet
        visible={eventEditOpen}
        onClose={() => setEventEditOpen(false)}
        onDeleted={() => backOr(router, "/attendance")}
        subgroup={event.subgroups[0] ?? SOW_SUBGROUP}
        subgroups={subgroups}
        event={event}
      />
      <ExportSheet
        visible={exportOpen}
        onClose={() => setExportOpen(false)}
        subgroup={event.subgroups[0] ?? SOW_SUBGROUP}
        eventId={evId}
      />
    </Screen>
  );
}

// Native only (react-native-web ignores hitSlop): 27pt pills reach 45pt.
const PILL_HIT_SLOP = { top: 9, bottom: 9, left: 2, right: 2 };
// And the 24pt guest chip reaches 44pt.
const GUEST_HIT_SLOP = { top: 10, bottom: 10, left: 8, right: 8 };

const styles = StyleSheet.create({
  headerMeta: {
    alignItems: "flex-end",
    gap: spacing.xs,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  headerActionsUnder: { flexWrap: "wrap", flexShrink: 1, maxWidth: "100%" },
  metaUnderTitle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: -spacing.sm,
    marginBottom: spacing.md,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  // The pills are 27pt tall. On web (no hitSlop) a transparent box around
  // each makes the target 44pt without moving them; native uses hitSlop.
  actionTarget: Platform.select({
    web: { minHeight: 44, minWidth: 44, marginVertical: -8.5, alignItems: "center", justifyContent: "center" },
    default: {},
  }),
  editEventButton: {
    borderWidth: 1.5,
    borderRadius: radius.full,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  editEventText: { fontWeight: "700" },
  checkInButton: { flexDirection: "row", alignItems: "center", gap: 4 },
  countPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginTop: -spacing.xs,
    marginBottom: -spacing.xs,
  },
  badgeGroup: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    alignItems: "center",
    flexShrink: 1,
  },
  badgeGroupRight: {
    justifyContent: "flex-end",
  },
  tagGroup: {
    flexShrink: 0,
    maxWidth: "50%",
  },
  search: { marginBottom: spacing.sm },
  sectionTitle: { flexDirection: "row", alignItems: "center", gap: spacing.sm, flexShrink: 1 },
  // The chip is 24pt tall. On web (no hitSlop) a transparent box around it
  // makes the target 44pt without moving it; native uses hitSlop.
  guestTarget: Platform.select({
    web: { minHeight: 44, marginVertical: -10, justifyContent: "center" },
    default: {},
  }),
  guestLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingLeft: 6,
    paddingRight: 8,
    paddingVertical: 2,
  },
  guestLinkText: { fontSize: 11, fontWeight: "700" },
  guestFormWrap: { marginBottom: spacing.sm },
  guestRenameWrap: { marginBottom: spacing.sm },
  guestForm: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    paddingVertical: spacing.xs,
  },
  guestInput: { flex: 1, minWidth: 0, paddingVertical: spacing.sm },
  guestAdd: {
    borderRadius: radius.full,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  section: { marginTop: spacing.md, marginBottom: spacing.sm },
  unsignedScroll: { height: UNSIGNED_LIST_HEIGHT, flexGrow: 0, flexShrink: 0 },
  columns: { flexDirection: "row", gap: spacing.md },
  column: { flex: 1, minWidth: 0 },
  columnScroll: { flex: 1 },
});
