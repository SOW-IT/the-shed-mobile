import { SignInPrompt } from "@/components/SignInPrompt";
import {
  Avatar,
  Btn,
  Card,
  Chip,
  EmptyState,
  ErrorBanner,
  IconButton,
  LoadingState,
  Muted,
  Screen,
  type ToastState,
  errorMessage,
} from "@/components/ui";
import { spokenState } from "@/components/ui/spokenState";
import { radius, spacing, typography, useAppTheme } from "@/theme";
import Ionicons from "@expo/vector-icons/Ionicons";
import { monthGrid, shiftMonth } from "@shared/calendar";
import {
  completionTier,
  effectiveSharingLevel,
  formatGroupDateRange,
  groupPhase,
  initialGroupMonth,
  inviteSharingNote,
  isDateInRange,
  monthOverlapsRange,
  monthWithinRange,
  pokeCooldownLabel,
  SHARING_LEVEL_DESCRIPTIONS,
  SHARING_LEVEL_LABELS,
} from "@shared/devotionalGroups";
import { isFutureDevotionalDate, todayDevotionalDate } from "@shared/devotionals";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "../../../convex/_generated/api";
import { Id } from "../../../convex/_generated/dataModel";
import { dayLabel, monthLabel, WEEKDAYS } from "./dayNames";
import { AssignedPassage } from "./AssignedPassage";
import { GroupPassageSheet } from "./GroupPassageSheet";
import { GroupFormSheet, type GroupFormValues } from "./GroupFormSheet";
import { GroupSettingsSheet } from "./GroupSettingsSheet";
import { InviteMembersSheet } from "./InviteMembersSheet";
import { lastOpenedGroup } from "./lastOpenedGroup";
import { PokeGroupSheet } from "./PokeGroupSheet";
import { SharingSettingsSheet } from "./SharingSettingsSheet";

const dayHeading = (key: string, today: string) => (key === today ? `Today, ${dayLabel(key)}` : dayLabel(key));

const fullDateLabel = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
};

const LEGEND = [
  { tier: "full", label: "Everyone" },
  { tier: "high", label: "Most" },
  { tier: "mid", label: "Half" },
  { tier: "low", label: "A few" },
  { tier: "zero", label: "No one" },
] as const;

export const DevotionalGroupScreen = ({
  groupId,
  openSharing = false,
  onBack,
}: {
  groupId: Id<"devotionalGroups">;
  /** Opened from a notice about the group's level: show where this person picks their own. */
  openSharing?: boolean;
  onBack: () => void;
}) => {
  const t = useAppTheme();
  const router = useRouter();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const today = todayDevotionalDate();

  const group = useQuery(
    api.devotionalGroups.getGroup,
    isAuthenticated ? { groupId, today } : "skip"
  );

  const [periodOverride, setPeriodOverride] = useState<{ year: number; month: number } | null>(null);
  const [selectedDayOverride, setSelectedDayOverride] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [pokeOpen, setPokeOpen] = useState(false);
  const [passageDay, setPassageDay] = useState<string | null>(null);
  const [sharingClosed, setSharingClosed] = useState(!openSharing);
  const [now, setNow] = useState(() => Date.now());
  const [responding, setResponding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState>(null);

  const respondInvite = useMutation(api.devotionalGroups.respondInvite);
  const agreeToSharing = useMutation(api.devotionalGroups.agreeToSharingLevel);
  const updateGroup = useMutation(api.devotionalGroups.update);
  const removeMember = useMutation(api.devotionalGroups.removeMember);
  const setPassage = useMutation(api.devotionalGroupPassages.set);
  const removeGroup = useMutation(api.devotionalGroups.removeGroup);
  const leaveGroup = useMutation(api.devotionalGroups.leave);
  const pokeGroup = useMutation(api.devotionalGroups.poke);
  const markRead = useMutation(api.notifications.markReadForDevotionalGroup);

  const seenGroup = useRef(false);
  const left = useRef(false);
  const leave = useCallback(() => {
    if (left.current) return;
    left.current = true;
    onBack();
  }, [onBack]);
  useEffect(() => {
    if (group) seenGroup.current = true;
    else if (group === null && seenGroup.current) leave();
  }, [group, leave]);

  const groupKind = group?.kind ?? null;
  useEffect(() => {
    if (!isAuthenticated || !groupKind) return;
    void markRead({ groupId }).catch(() => {});
  }, [isAuthenticated, groupKind, groupId, markRead]);

  const isMember = group?.kind === "member";
  const openedId = isMember && groupPhase(group, today) === "active" ? group.id : null;
  useEffect(() => {
    if (openedId) lastOpenedGroup.set(openedId);
  }, [openedId]);
  const pokeAgainAt = isMember ? group.pokeAgainAt : 0;
  useEffect(() => {
    if (!pokeAgainAt) return;
    const refresh = () => setNow(Date.now());
    const soon = setTimeout(refresh, 0);
    const remaining = pokeAgainAt - Date.now();
    if (remaining <= 0) return () => clearTimeout(soon);
    const tick = setInterval(refresh, 60_000);
    const whenAllowed = setTimeout(refresh, remaining + 250);
    return () => {
      clearTimeout(soon);
      clearInterval(tick);
      clearTimeout(whenAllowed);
    };
  }, [pokeAgainAt]);
  const defaultPeriod = isMember
    ? initialGroupMonth(today, group.startDate, group.endDate)
    : (() => {
        const [y, m] = today.split("-").map(Number);
        return { year: y, month: m };
      })();
  const activePeriod =
    periodOverride &&
    isMember &&
    monthOverlapsRange(periodOverride.year, periodOverride.month, group.startDate, group.endDate)
      ? periodOverride
      : defaultPeriod;

  const defaultSelectedDay = isMember
    ? isDateInRange(today, group.startDate, group.endDate)
      ? today
      : today > group.endDate
        ? group.endDate
        : null
    : null;
  const selectedDay =
    selectedDayOverride &&
    isMember &&
    isDateInRange(selectedDayOverride, group.startDate, group.endDate)
      ? selectedDayOverride
      : defaultSelectedDay;

  const progress = useQuery(
    api.devotionalGroups.monthProgress,
    isAuthenticated && isMember
      ? { groupId, year: activePeriod.year, month: activePeriod.month }
      : "skip"
  );

  const day = useQuery(
    api.devotionalGroups.dayDetail,
    isAuthenticated && isMember && selectedDay && !isFutureDevotionalDate(selectedDay, today) ? { groupId, date: selectedDay } : "skip"
  );

  const [thisYear, thisMonth] = today.split("-").map(Number);
  const passagesThisMonth = useQuery(
    api.devotionalGroupPassages.month,
    isAuthenticated && isMember ? { groupId, year: thisYear, month: thisMonth } : "skip"
  );
  const passagesShown = useQuery(
    api.devotionalGroupPassages.month,
    isAuthenticated && isMember ? { groupId, year: activePeriod.year, month: activePeriod.month } : "skip"
  );
  const [selectedYear, selectedMonth] = (selectedDay ?? today).split("-").map(Number);
  const passagesSelected = useQuery(
    api.devotionalGroupPassages.month,
    isAuthenticated && isMember ? { groupId, year: selectedYear, month: selectedMonth } : "skip"
  );
  const passageOn = (date: string) => (date === selectedDay ? passagesSelected : passagesThisMonth)?.[date];

  if (isLoading) {
    return (
      <Screen title="Group" onBack={onBack}>
        <LoadingState />
      </Screen>
    );
  }

  if (!isAuthenticated) {
    return (
      <Screen title="Group" onBack={onBack}>
        <SignInPrompt what="page" />
      </Screen>
    );
  }

  if (group === undefined) {
    return (
      <Screen title="Group" onBack={onBack}>
        <LoadingState />
      </Screen>
    );
  }

  if (group === null) {
    return (
      <Screen title="Group" onBack={onBack}>
        <EmptyState
          icon="people-outline"
          title="Group not found"
          message="You may no longer have access to this group."
          action={{ label: "Back to Devotionals", onPress: onBack }}
        />
      </Screen>
    );
  }

  if (group.kind === "invited") {
    const respond = async (accept: boolean) => {
      setError(null);
      setResponding(true);
      try {
        await respondInvite({ groupId, accept, sharingLevel: group.sharingLevel });
        if (!accept) leave();
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setResponding(false);
      }
    };

    return (
      <Screen title="Group invite" onBack={onBack}>
        <Card style={styles.inviteCard}>
          <View style={styles.inviteHeader}>
            <View style={[styles.inviteIcon, { backgroundColor: t.primarySoft }]}>
              <Ionicons name="people" size={24} color={t.dark ? t.text : t.primary} />
            </View>
            <View style={styles.inviteText}>
              <Text style={[typography.title, { color: t.text }]}>{group.name}</Text>
              <Muted>Invited by {group.ownerName}</Muted>
            </View>
          </View>
          <View style={[styles.inviteFacts, { backgroundColor: t.inputBackground }]}>
            <View style={styles.factRow}>
              <Ionicons name="eye-outline" size={15} color={t.muted} />
              <Text style={[typography.caption, styles.factText, { color: t.text }]}>
                {inviteSharingNote(group.sharingLevel)}
              </Text>
            </View>
          </View>
          <ErrorBanner message={error} />
          <View style={styles.inviteButtons}>
            <View style={styles.inviteBtn}>
              <Btn
                title="Accept"
                icon="checkmark"
                loading={responding}
                onPress={() => void respond(true)}
              />
            </View>
            <View style={styles.inviteBtn}>
              <Btn
                title="Decline"
                variant="tonal"
                disabled={responding}
                onPress={() => void respond(false)}
              />
            </View>
          </View>
        </Card>
      </Screen>
    );
  }

  const rangeBounds = monthWithinRange(
    activePeriod.year,
    activePeriod.month,
    group.startDate,
    group.endDate
  );

  const stepMonth = (dir: -1 | 1) => {
    if (dir === -1 && !rangeBounds.hasPrev) return;
    if (dir === 1 && !rangeBounds.hasNext) return;
    setPeriodOverride(shiftMonth(activePeriod.year, activePeriod.month, dir));
  };

  const phase = groupPhase(group, today);
  const ended = phase === "ended";
  const todayInRange = phase === "active";
  const todayDone = group.todayDone ?? 0;
  const todayTotal = group.todayTotal ?? group.memberCount;
  const todayRatio = todayTotal > 0 ? Math.min(1, todayDone / todayTotal) : 0;
  const todayAllDone = todayInRange && todayTotal > 0 && todayDone >= todayTotal;
  const pokeWaitMs = Math.max(0, pokeAgainAt - now);
  const canSeePoke = todayInRange && group.meDoneToday && group.pokeableCount > 0;

  const wouldShare = effectiveSharingLevel(group.sharingLevel, group.personalSharingLevel);
  const asksForMore = wouldShare !== group.effectiveMyLevel;
  const shareMore = async () => {
    setError(null);
    setSharingClosed(true);
    setResponding(true);
    try {
      await agreeToSharing({ groupId, sharingLevel: wouldShare });
      setToast({ text: "Sharing updated" });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setResponding(false);
    }
  };

  const handleEdit = async (values: GroupFormValues) => {
    await updateGroup({ groupId, ...values });
    setToast({ text: "Group updated" });
  };

  const handlePoke = async (message?: string) => {
    const result = await pokeGroup({ groupId, today: todayDevotionalDate(), message });
    if (result.ok) {
      setToast({
        text: `Poked ${result.pokedCount} ${result.pokedCount === 1 ? "member" : "members"}`,
      });
    }
    return result;
  };

  return (
    <Screen
      title={group.name}
      subtitle={formatGroupDateRange(group.startDate, group.endDate)}
      onBack={onBack}
      toast={toast}
      headerRight={
        <View style={styles.headerActions}>
          {group.isOwner && !ended ? (
            <IconButton
              name="person-add-outline"
              accessibilityLabel="Invite members"
              onPress={() => setInviteOpen(true)}
            />
          ) : null}
          <IconButton
            name={group.isOwner ? "settings-outline" : "people-outline"}
            accessibilityLabel={group.isOwner ? "Group settings" : "Group info"}
            onPress={() => setSettingsOpen(true)}
          />
        </View>
      }
    >
      {asksForMore ? (
        <Card>
          <Text style={[typography.headline, { color: t.text }]}>
            {`This group now shares: ${SHARING_LEVEL_LABELS[group.sharingLevel]}`}
          </Text>
          <Muted>
            {`You still share: ${SHARING_LEVEL_DESCRIPTIONS[group.effectiveMyLevel].toLowerCase()}. If you share more, the group sees it for every day since you joined.`}
          </Muted>
          <ErrorBanner message={error} />
          <Btn
            title={`Share ${SHARING_LEVEL_LABELS[wouldShare].toLowerCase()}`}
            variant="tonal"
            loading={responding}
            onPress={() => void shareMore()}
          />
        </Card>
      ) : null}

      <Card style={styles.todayCard} >
        {todayInRange ? (
          <>
            <View style={styles.todayTop} testID="group-today-progress">
              <View style={styles.todayNumbers}>
                <Text style={[typography.title, { color: t.text }]}>
                  {todayDone} of {todayTotal} done today
                </Text>
                <Text style={[typography.caption, { color: todayAllDone ? t.success : t.muted }]}>
                  {todayAllDone
                    ? "Everyone is done today"
                    : `${Math.round(todayRatio * 100)}% done`}
                </Text>
              </View>
              {todayAllDone ? (
                <View style={[styles.doneBadge, { backgroundColor: t.devoCalendar.full.bg }]}>
                  <Ionicons name="checkmark" size={18} color={t.devoCalendar.full.text} />
                </View>
              ) : null}
            </View>
            <View style={[styles.progressTrack, { backgroundColor: t.ghost }]}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${Math.round(todayRatio * 100)}%`,
                    backgroundColor: todayAllDone ? t.devoCalendar.full.bg : t.primary,
                  },
                ]}
              />
            </View>
          </>
        ) : (
          <View style={styles.todayTop} testID={ended ? "group-ended" : undefined}>
            {ended ? (
              <View style={[styles.doneBadge, { backgroundColor: t.ghost }]}>
                <Ionicons name="flag-outline" size={16} color={t.muted} />
              </View>
            ) : null}
            <View style={styles.todayNumbers}>
              <Text style={[typography.headline, { color: t.text }]}>
                {ended ? "This group has ended" : `Starts ${fullDateLabel(group.startDate)}`}
              </Text>
              <Muted>
                {ended
                  ? `It finished on ${fullDateLabel(group.endDate)}. You can still look back at each day.`
                  : `${group.memberCount} ${group.memberCount === 1 ? "member" : "members"}`}
              </Muted>
            </View>
          </View>
        )}

        {todayInRange && passagesThisMonth?.[today] ? (
          <AssignedPassage passage={passagesThisMonth[today]} title="Today's passage" testID="group-today-passage" />
        ) : null}

        <View style={styles.todayActions}>
          {group.isOwner && phase !== "active" ? (
            <Btn title="Change dates" variant="tonal" icon="calendar-outline" onPress={() => setEditOpen(true)} />
          ) : null}
          {group.isOwner && todayInRange && passagesThisMonth ? (
            <Btn
              title={passagesThisMonth[today] ? "Change passage" : "Choose today's passage"}
              variant="tonal"
              icon="bookmark-outline"
              onPress={() => setPassageDay(today)}
            />
          ) : null}
          {todayInRange ? (
            group.meDoneToday ? (
              <View style={[styles.meDoneRow, { backgroundColor: t.successSoft }]}>
                <Ionicons name="checkmark-circle" size={16} color={t.success} />
                <Text style={[typography.caption, { color: t.success, fontWeight: "700" }]}>
                  You&apos;re done today
                </Text>
              </View>
            ) : (
              <Btn
                title="Log today"
                icon="book-outline"
                onPress={() => router.push(`/devotionals/${today}`)}
              />
            )
          ) : null}
          {canSeePoke ? (
            <Btn
              title="Poke group"
              variant="tonal"
              icon="notifications-outline"
              disabled={pokeWaitMs > 0}
              onPress={() => setPokeOpen(true)}
            />
          ) : null}
          {group.isOwner && !ended ? (
            <Btn
              title="Invite members"
              variant="tonal"
              icon="person-add-outline"
              onPress={() => setInviteOpen(true)}
            />
          ) : null}
        </View>
        {canSeePoke && pokeWaitMs > 0 ? (
          <Muted>Group poked recently. Try again in {pokeCooldownLabel(pokeWaitMs)}.</Muted>
        ) : null}
      </Card>

      <Card style={styles.calendarCard}>
        <View style={styles.monthHeader}>
          <IconButton
            name="chevron-back"
            size={44}
            accessibilityLabel="Previous month"
            disabled={!rangeBounds.hasPrev}
            onPress={() => stepMonth(-1)}
          />
          <Text style={[typography.headline, styles.monthTitle, { color: t.text }]} numberOfLines={1}>
            {monthLabel(activePeriod.year, activePeriod.month)}
          </Text>
          <IconButton
            name="chevron-forward"
            size={44}
            accessibilityLabel="Next month"
            disabled={!rangeBounds.hasNext}
            onPress={() => stepMonth(1)}
          />
        </View>

        <View style={styles.weekRow}>
          {WEEKDAYS.map((w) => (
            <Text key={w.key} style={[styles.weekday, typography.caption, { color: t.faint }]}>
              {w.label}
            </Text>
          ))}
        </View>

        <View style={styles.grid} testID="group-calendar-grid">
          {monthGrid(activePeriod.year, activePeriod.month).map((week) => (
            <View key={week[0].key} style={styles.weekRow}>
              {week.map((cell) => {
                const inRange = cell.inMonth && isDateInRange(cell.key, group.startDate, group.endDate);
                const future = isFutureDevotionalDate(cell.key, today);
                const total = progress?.dayTotals[cell.key] ?? group.memberCount;
                const done = progress?.doneCounts[cell.key] ?? 0;
                const tier = completionTier(done, total, future);
                const palette = t.devoCalendar[tier];
                const isToday = cell.key === today;
                const isSelected = cell.key === selectedDay;
                const isFull = inRange && !future && tier === "full";
                const assigned = inRange ? passagesShown?.[cell.key] : undefined;
                const tappable = inRange && (!future || group.isOwner || assigned !== undefined);

                const glowStyle = isFull
                  ? Platform.OS === "web"
                    ? { boxShadow: `0px 0px 10px ${t.devoCalendar.full.glow}` }
                    : {
                        shadowColor: t.devoCalendar.full.bg,
                        shadowOpacity: 0.4,
                        shadowRadius: 6,
                        shadowOffset: { width: 0, height: 1 },
                        elevation: 3,
                      }
                  : null;

                return (
                  <Pressable
                    key={cell.key}
                    disabled={!tappable}
                    onPress={() => setSelectedDayOverride(cell.key)}
                    accessibilityRole="button"
                    {...spokenState({ disabled: !tappable, pressed: isSelected })}
                    accessibilityLabel={
                      (inRange
                        ? future
                          ? `${fullDateLabel(cell.key)}, upcoming`
                          : `${fullDateLabel(cell.key)}, ${done} of ${total} done`
                        : fullDateLabel(cell.key)) + (assigned ? `, passage ${assigned}` : "")
                    }
                    testID={`group-day-${cell.key}`}
                    style={styles.dayHit}
                  >
                    {({ pressed }) => (
                      <View
                        style={[
                          styles.dayCell,
                          inRange
                            ? {
                                backgroundColor: palette.bg,
                                borderColor: isSelected
                                  ? t.text
                                  : isToday
                                    ? t.primary
                                    : palette.border,
                                borderWidth: isSelected ? 2 : isToday ? 1.5 : 1,
                              }
                            : styles.outOfRangeCell,
                          glowStyle,
                          pressed && tappable && { opacity: 0.72 },
                        ]}
                      >
                        <View style={styles.dayTopRow}>
                          <Text
                            style={[
                              styles.dayNumText,
                              {
                                color: inRange ? palette.text : t.faint,
                                opacity: inRange ? 1 : 0.3,
                                fontWeight: isToday || isFull ? "800" : "600",
                              },
                            ]}
                          >
                            {cell.day}
                          </Text>
                          {isFull ? (
                            <Ionicons
                              name="checkmark-circle"
                              size={11}
                              color={t.devoCalendar.full.text}
                            />
                          ) : null}
                        </View>
                        {inRange && !future ? (
                          <Text
                            style={[styles.ratioText, { color: palette.subtext }]}
                            numberOfLines={1}
                          >
                            {done}/{total}
                          </Text>
                        ) : (
                          <View style={styles.ratioPlaceholder}>
                            {assigned ? <Ionicons name="bookmark" size={10} color={palette.text} /> : null}
                          </View>
                    )}
                  </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
        <View style={styles.legend} testID="group-calendar-legend">
          {LEGEND.map(({ tier, label }) => (
            <View key={tier} style={styles.legendItem}>
              <View
                style={[
                  styles.legendSwatch,
                  { backgroundColor: t.devoCalendar[tier].bg, borderColor: t.devoCalendar[tier].border },
                ]}
              />
              <Text style={[typography.caption, { color: t.muted }]}>{label}</Text>
            </View>
          ))}
        </View>
      </Card>

      {selectedDay ? (
        <Card style={styles.detailCard} >
          <View style={styles.detailHeader} testID="group-day-detail">
            <Text style={[typography.section, { color: t.text, flex: 1 }]}>
              {dayHeading(selectedDay, today)}
            </Text>
            {day ? (
              <Chip>
                {`${day.doneCount} of ${day.totalMembers} done`}
              </Chip>
            ) : null}
          </View>

          {passageOn(selectedDay) ? (
            <AssignedPassage passage={passageOn(selectedDay) ?? ""} title="The group's passage" testID="group-day-passage" />
          ) : null}
          {group.isOwner && selectedDay > today && passagesSelected ? (
            <Btn
              title={passageOn(selectedDay) ? "Change passage" : "Choose the passage"}
              variant="tonal"
              icon="bookmark-outline"
              onPress={() => setPassageDay(selectedDay)}
            />
          ) : null}

          {isFutureDevotionalDate(selectedDay, today) ? null : day === undefined ? (
            <Muted>Loading…</Muted>
          ) : day === null ? (
            <Muted>Select a day in the group range.</Muted>
          ) : (
            <View style={styles.memberDetailList}>
              {day.members.filter((member) => member.done).map((member) => (
                <View
                  key={member.email}
                  testID={`day-member-${member.email}`}
                  style={[styles.memberDetailRow, { borderTopColor: t.separator }]}
                >
                  <View style={styles.memberHeaderRow}>
                    <Avatar photo={member.photo} name={member.name} size={34} />
                    <View style={styles.memberNameWrap}>
                      <Text style={[typography.body, { color: t.text, fontWeight: "700" }]} numberOfLines={1}>
                        {member.name}
                        {member.isMe ? " (You)" : ""}
                      </Text>
                      <Text
                        style={[
                          typography.caption,
                          { color: member.done ? t.success : t.muted },
                        ]}
                      >
                        {member.done ? "Done" : "Not done"}
                      </Text>
                    </View>
                    <Ionicons
                      name={member.done ? "checkmark-circle" : "ellipse-outline"}
                      size={22}
                      color={member.done ? t.success : t.faint}
                    />
                  </View>

                  {member.passage ? (
                    <View style={[styles.passageBox, { backgroundColor: t.inputBackground, borderColor: t.border }]}>
                      <Ionicons name="book-outline" size={14} color={t.primary} />
                      <Text style={[typography.label, { color: t.text, flex: 1 }]}>
                        {member.passage}
                      </Text>
                    </View>
                  ) : null}

                  {member.notes ? (
                    <View style={styles.textBlock}>
                      <Text style={[typography.caption, { color: t.muted, fontWeight: "700" }]}>
                        Notes
                      </Text>
                      <Text style={[typography.body, { color: t.text }]}>{member.notes}</Text>
                    </View>
                  ) : null}

                  {member.prayer ? (
                    <View style={styles.textBlock}>
                      <Text style={[typography.caption, { color: t.muted, fontWeight: "700" }]}>
                        Prayer
                      </Text>
                      <Text style={[typography.body, { color: t.text }]}>{member.prayer}</Text>
                    </View>
                  ) : null}
                </View>
              ))}
              {day.members.some((member) => !member.done) ? (
                <View
                  style={[
                    styles.notDoneBlock,
                    day.members.some((member) => member.done) && [styles.notDoneDivider, { borderTopColor: t.separator }],
                  ]}
                >
                  <Text style={[typography.caption, styles.notDoneTitle, { color: t.muted }]}>
                    {ended ? "Not done" : "Not done yet"}
                  </Text>
                  {day.members
                    .filter((member) => !member.done)
                    .map((member) => (
                      <View key={member.email} testID={`day-member-${member.email}`} style={styles.notDoneRow}>
                        <Avatar photo={member.photo} name={member.name} size={28} />
                        <Text
                          style={[typography.body, styles.notDoneName, { color: t.muted }]}
                          numberOfLines={1}
                        >
                          {member.name}
                          {member.isMe ? " (You)" : ""}
                        </Text>
                        <Ionicons name="ellipse-outline" size={18} color={t.faint} />
                      </View>
                    ))}
                </View>
              ) : null}
            </View>
          )}
        </Card>
      ) : null}

      <InviteMembersSheet
        visible={inviteOpen}
        groupId={groupId}
        groupName={group.name}
        onClose={() => setInviteOpen(false)}
      />

      <GroupPassageSheet
        date={passageDay}
        heading={passageDay ? dayHeading(passageDay, today) : ""}
        passage={(passageDay && passageOn(passageDay)) || ""}
        onSave={async (date, passage) => {
          await setPassage({ groupId, date, passage });
          setToast({ text: passage ? "Passage saved" : "Passage removed" });
        }}
        onClose={() => setPassageDay(null)}
      />

      <GroupSettingsSheet
        visible={settingsOpen}
        group={group}
        onEdit={() => setEditOpen(true)}
        onInvite={() => setInviteOpen(true)}
        onRemoveMember={async (email) => {
          await removeMember({ groupId, email });
          setToast({ text: "Removed from the group" });
        }}
        onDeleteGroup={async () => {
          await removeGroup({ groupId });
          setSettingsOpen(false);
          leave();
        }}
        onLeaveGroup={async () => {
          await leaveGroup({ groupId });
          setSettingsOpen(false);
          leave();
        }}
        onClose={() => setSettingsOpen(false)}
      />

      <GroupFormSheet
        visible={editOpen}
        title="Edit group"
        submitLabel="Save changes"
        initial={{
          name: group.name,
          startDate: group.startDate,
          endDate: group.endDate,
          sharingLevel: group.sharingLevel,
        }}
        onSubmit={handleEdit}
        onClose={() => setEditOpen(false)}
      />

      {/* When the group asks for more, the card at the top is the choice. */}
      <SharingSettingsSheet
        visible={!sharingClosed && !asksForMore}
        personalLevel={group.personalSharingLevel}
        onClose={() => setSharingClosed(true)}
      />

      <PokeGroupSheet
        visible={pokeOpen}
        groupName={group.name}
        unfinishedCount={group.pokeableCount}
        onSubmit={handlePoke}
        onClose={() => setPokeOpen(false)}
      />
    </Screen>
  );
};

const styles = StyleSheet.create({
  headerActions: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  inviteCard: { gap: spacing.md },
  inviteHeader: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  inviteIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  inviteText: { flex: 1, gap: 2 },
  inviteButtons: { flexDirection: "row", gap: spacing.sm },
  inviteBtn: { flex: 1 },
  inviteFacts: { gap: spacing.sm, borderRadius: radius.md, padding: spacing.md },
  factRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  factText: { flex: 1 },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    columnGap: spacing.md,
    rowGap: spacing.xs,
    paddingTop: spacing.xs,
  },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  legendSwatch: { width: 12, height: 12, borderRadius: 4, borderWidth: 1 },
  notDoneBlock: { paddingTop: spacing.sm, gap: spacing.sm },
  notDoneDivider: { paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  notDoneTitle: { fontWeight: "700" },
  notDoneRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  notDoneName: { flex: 1 },
  todayCard: { gap: spacing.sm },
  todayTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  todayNumbers: { flex: 1, gap: 2 },
  doneBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  progressTrack: { height: 10, borderRadius: radius.full, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: radius.full },
  todayActions: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  meDoneRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    minHeight: 40,
  },
  // 12pt sides, not the card's 18pt, so each day is 44pt+ on a 375pt phone
  // too (iPhone SE, mini), not just on a 390pt one.
  calendarCard: { gap: spacing.sm, paddingHorizontal: spacing.md },
  monthHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  monthTitle: { flex: 1, textAlign: "center" },
  // No gap between the days: each one's 2pt clear edge makes the 4pt gap, so
  // the tap target is the whole seventh of the row (45pt on a 375pt phone).
  weekRow: { flexDirection: "row" },
  weekday: { flex: 1, textAlign: "center", fontWeight: "700", paddingHorizontal: 2 },
  grid: { gap: 4 },
  dayHit: { flex: 1, paddingHorizontal: 2 },
  dayCell: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    paddingHorizontal: 2,
    borderRadius: radius.sm + 2,
    minHeight: 46,
    gap: 2,
  },
  outOfRangeCell: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: "transparent",
  },
  dayTopRow: { flexDirection: "row", alignItems: "center", gap: 2 },
  dayNumText: { fontSize: 13, lineHeight: 16 },
  ratioText: { fontSize: 10.5, fontWeight: "700", lineHeight: 13 },
  ratioPlaceholder: { height: 13 },
  detailCard: { gap: spacing.sm },
  detailHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  memberDetailList: { gap: 0 },
  memberDetailRow: {
    gap: spacing.xs + 2,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  memberHeaderRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  memberNameWrap: { flex: 1, minWidth: 0, gap: 1 },
  passageBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs + 2,
    borderWidth: 1,
    borderRadius: radius.sm + 2,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
  },
  textBlock: { gap: 2, paddingLeft: 2 },
});
