import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "convex/react";
import { staffYearForDate, sydneyCalendarYear } from "../../../shared/flow";
import { eventListFilterCount } from "../../../shared/rollcall";
import { api } from "../../../convex/_generated/api";
import { Id } from "../../../convex/_generated/dataModel";
import { CreateEventSheet } from "@/components/attendance/CreateEventSheet";
import { EditMemberSheet } from "@/components/attendance/EditMemberSheet";
import {
  EventFilterSheet,
  NO_EVENTS_FILTER,
  type EventsFilter,
} from "@/components/attendance/EventFilterSheet";
import { AuditTab } from "@/components/attendance/AuditTab";
import { EventsTab } from "@/components/attendance/EventsTab";
import { MembersTab } from "@/components/attendance/MembersTab";
import { MetadataTab, type SaveControls } from "@/components/attendance/MetadataTab";
import { SettingsTab } from "@/components/attendance/SettingsTab";
import { TwigAbsencesSheet, type AbsencesStart } from "@/components/attendance/TwigAbsences";
import {
  ConfirmDialog,
  FooterAction,
  FooterIconActions,
  LoadingState,
  type FooterIconAction,
} from "@/components/ui";
import { PagerScreen, type PagerTab } from "@/components/PagerScreen";
import { useMergeSuggestions } from "@/components/attendance/MergesTab";
import { useAttendanceSubgroup } from "@/hooks/useAttendanceSubgroup";
import { HOME_LINKS } from "@shared/homeContent";

export default function AttendanceScreen() {
  const { tab, absences: absencesParam } = useLocalSearchParams<{ tab?: string; absences?: string }>();
  const router = useRouter();
  const me = useQuery(api.directory.me);
  const absences = useQuery(api.twigAbsences.viewer);
  // Leaders who can ask, HR, and anyone with requests of their own (a former
  // leader still reads HR's notes and can withdraw one).
  const showAbsences = !!(absences?.canRequest || absences?.isHr || absences?.hasRequests);
  const year = me?.year ?? staffYearForDate(new Date());
  const calendarYear = sydneyCalendarYear(new Date());
  const subgroups = useQuery(api.events.subgroups);
  const metadata = useQuery(api.attendanceMetadata.list, {});
  const tags = useQuery(api.attendanceTags.list, {});
  const [active, setActive] = useState("events");
  const merges = useMergeSuggestions(!!me?.profile && active === "members");
  const [subgroup, setSelectedSubgroup] = useAttendanceSubgroup(
    subgroups,
    me?.profile?.assignments
  );
  const canManage = Boolean(me?.canManageAttendance);
  const [createEventOpen, setCreateEventOpen] = useState(false);
  const [eventFilterOpen, setEventFilterOpen] = useState(false);
  const [pickedEventFilter, setEventFilter] = useState<EventsFilter>(NO_EVENTS_FILTER);
  const eventFilter = useMemo(() => {
    if (!tags) return pickedEventFilter;
    const live = new Set(tags.map((tag) => tag._id));
    const tagIds = pickedEventFilter.tagIds.filter((id) => live.has(id));
    return tagIds.length === pickedEventFilter.tagIds.length
      ? pickedEventFilter
      : { ...pickedEventFilter, tagIds };
  }, [tags, pickedEventFilter]);
  const eventFilterCount = eventListFilterCount(eventFilter);
  const [memberSheetOpen, setMemberSheetOpen] = useState(false);
  const [memberSheetId, setMemberSheetId] = useState<Id<"attendanceMembers"> | null>(
    null
  );
  const noSave: SaveControls = {
    dirty: false,
    saving: false,
    save: () => {},
    revert: () => {},
  };
  const [tagsSave, setTagsSave] = useState<SaveControls>(noSave);
  const [metaSave, setMetaSave] = useState<SaveControls>(noSave);
  const [confirmSaveTags, setConfirmSaveTags] = useState(false);
  const [confirmSaveMeta, setConfirmSaveMeta] = useState(false);
  const [confirmRevertTags, setConfirmRevertTags] = useState(false);
  const [confirmRevertMeta, setConfirmRevertMeta] = useState(false);

  const eventsLoadMoreRef = useRef<(() => void) | null>(null);
  const membersLoadMoreRef = useRef<(() => void) | null>(null);
  const auditLoadMoreRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (
      tab === "members" ||
      tab === "settings" ||
      tab === "metadata" ||
      tab === "audit" ||
      tab === "events"
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- deep-link tab param
      setActive(tab);
    }
  }, [tab]);

  // TWIG absences open in a pop-up from the button at the bottom left.
  // ?absences=mine|review|new opens it (old /attendance/twig-absence links
  // redirect here), as does the Absences tab's old ?tab=absences.
  const [absencesOpen, setAbsencesOpen] = useState<AbsencesStart | null>(null);
  useEffect(() => {
    const start: AbsencesStart | null =
      absencesParam === "review" || absencesParam === "new" || absencesParam === "mine"
        ? absencesParam
        : tab === "absences"
          ? "mine"
          : null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- deep-link param
    if (start) setAbsencesOpen(start);
  }, [absencesParam, tab]);
  const closeAbsences = () => {
    setAbsencesOpen(null);
    // Keep a real tab in the link (?tab=members), so a reload stays on it.
    if (tab === "absences") router.setParams({ absences: undefined, tab: undefined });
    else if (absencesParam) router.setParams({ absences: undefined });
  };

  const openCreateMember = () => {
    setMemberSheetId(null);
    setMemberSheetOpen(true);
  };

  const openEditMember = (memberId: Id<"attendanceMembers">) => {
    setMemberSheetId(memberId);
    setMemberSheetOpen(true);
  };

  const tabFooters = useMemo(() => {
    // TWIG absences: a round button at the bottom left of every tab, for the
    // campus leaders who can ask and the HR members who decide.
    const leading: FooterIconAction | undefined = showAbsences
      ? {
          icon: "airplane-outline",
          accessibilityLabel:
            absences?.isHr && absences.waiting > 0
              ? `TWIG absences, ${absences.waiting} to review`
              : "TWIG absences",
          onPress: () => setAbsencesOpen("mine"),
          badge: absences?.isHr ? absences.waiting : undefined,
        }
      : undefined;
    const items: { tabKey: string; node: ReactNode }[] = [];
    if (subgroups && subgroups.length > 0 && subgroup) {
      items.push({
        tabKey: "events",
        node: (
          <FooterIconActions
            leading={leading}
            actions={[
              {
                icon: "filter",
                accessibilityLabel:
                  eventFilterCount > 0
                    ? `Filter events, ${eventFilterCount} on`
                    : "Filter events",
                onPress: () => setEventFilterOpen(true),
                badge: eventFilterCount,
              },
              {
                icon: "add",
                accessibilityLabel: "Create event",
                onPress: () => setCreateEventOpen(true),
                primary: true,
              },
            ]}
          />
        ),
      });
    } else if (leading) {
      items.push({ tabKey: "events", node: <FooterIconActions leading={leading} actions={[]} /> });
    }
    items.push({
      tabKey: "members",
      node: (
        <FooterAction
          title="+ Create member"
          onPress={openCreateMember}
          avoidKeyboard={active === "members"}
          leading={leading}
        />
      ),
    });
    if (leading) items.push({ tabKey: "audit", node: <FooterIconActions leading={leading} actions={[]} /> });
    if (!canManage) {
      if (leading) {
        for (const tabKey of ["settings", "metadata"]) {
          items.push({ tabKey, node: <FooterIconActions leading={leading} actions={[]} /> });
        }
      }
      return items;
    }
    items.push({
      tabKey: "settings",
      node: (
        <FooterAction
          title={tagsSave.saving ? "Saving…" : "Save tags"}
          disabled={!tagsSave.dirty || tagsSave.saving}
          note={
            tagsSave.error && !tagsSave.saving
              ? `Not saved: ${tagsSave.error}`
              : tagsSave.dirty && !tagsSave.saving
                ? (tagsSave.clash ?? "You have unsaved changes")
                : null
          }
          onPress={() => setConfirmSaveTags(true)}
          avoidKeyboard={false}
          hidden={!tagsSave.dirty && !tagsSave.saving && !tagsSave.error}
          leading={leading}
          cancel={{
            onPress: () => setConfirmRevertTags(true),
            disabled: !tagsSave.dirty || tagsSave.saving,
          }}
        />
      ),
    });
    items.push({
      tabKey: "metadata",
      node: (
        <FooterAction
          title={metaSave.saving ? "Saving…" : "Save metadata"}
          disabled={!metaSave.dirty || metaSave.saving}
          note={
            metaSave.error && !metaSave.saving
              ? `Not saved: ${metaSave.error}`
              : metaSave.dirty && !metaSave.saving
                ? (metaSave.clash ?? "You have unsaved changes")
                : null
          }
          onPress={() => setConfirmSaveMeta(true)}
          avoidKeyboard={false}
          hidden={!metaSave.dirty && !metaSave.saving && !metaSave.error}
          leading={leading}
          cancel={{
            onPress: () => setConfirmRevertMeta(true),
            disabled: !metaSave.dirty || metaSave.saving,
          }}
        />
      ),
    });
    return items;
  }, [active, subgroup, subgroups, tagsSave, metaSave, canManage, eventFilterCount, showAbsences, absences?.isHr, absences?.waiting]);

  if (me === undefined || subgroups === undefined || metadata === undefined) {
    return <LoadingState />;
  }

  if (!me?.profile) return <Redirect href={me === null ? HOME_LINKS.signedOut : "/org"} />;

  const tabs: PagerTab[] = [
    {
      key: "events",
      label: "Events",
      render: () => (
        <EventsTab
          subgroups={subgroups}
          selectedSubgroup={subgroup}
          onSelectedSubgroupChange={setSelectedSubgroup}
          loadMoreRef={eventsLoadMoreRef}
          onCreateEvent={subgroup ? () => setCreateEventOpen(true) : undefined}
          filter={eventFilter}
          onEditFilter={() => setEventFilterOpen(true)}
          onClearFilter={() => setEventFilter(NO_EVENTS_FILTER)}
        />
      ),
    },
    {
      key: "members",
      label: "Members",
      selfScrolling: true,
      render: (scrollProps) => (
        <MembersTab
          year={year}
          mergeCount={merges.count}
          onEditMember={openEditMember}
          scrollProps={scrollProps}
          loadMoreRef={membersLoadMoreRef}
        />
      ),
    },
    {
      key: "settings",
      label: "Tags",
      render: () => (
        <SettingsTab
          subgroups={subgroups}
          onSaveStateChange={setTagsSave}
          readOnly={!canManage}
        />
      ),
    },
    {
      key: "metadata",
      label: "Metadata",
      render: () => (
        <MetadataTab
          subgroups={subgroups}
          defaultSubgroup={subgroup}
          onSaveStateChange={setMetaSave}
          readOnly={!canManage}
        />
      ),
    },
    {
      key: "audit",
      label: "Audit",
      selfScrolling: true,
      render: (scrollProps) => (
        <AuditTab scrollProps={scrollProps} loadMoreRef={auditLoadMoreRef} />
      ),
    },
  ];

  return (
    <>
      <PagerScreen
        tabs={tabs}
        activeKey={tabs.some((t) => t.key === active) ? active : "events"}
        onActiveKeyChange={setActive}
        header={{ title: "Attendance", icon: "checkbox-outline" }}
        footers={tabFooters}
        onEndReached={(key) => {
          if (key === "events") eventsLoadMoreRef.current?.();
          else if (key === "members") membersLoadMoreRef.current?.();
          else if (key === "audit") auditLoadMoreRef.current?.();
        }}
      />
      {subgroup && subgroups ? (
        <CreateEventSheet
          key={subgroup}
          visible={createEventOpen}
          onClose={() => setCreateEventOpen(false)}
          subgroup={subgroup}
          subgroups={subgroups}
        />
      ) : null}
      {subgroup ? (
        <EventFilterSheet
          visible={eventFilterOpen}
          onClose={() => setEventFilterOpen(false)}
          subgroup={subgroup}
          filter={eventFilter}
          onChange={setEventFilter}
        />
      ) : null}
      {showAbsences ? <TwigAbsencesSheet start={absencesOpen} onClose={closeAbsences} /> : null}
      <EditMemberSheet
        visible={memberSheetOpen}
        onClose={() => setMemberSheetOpen(false)}
        year={calendarYear}
        staffYear={year}
        memberId={memberSheetId}
        metadataFields={metadata}
      />
      <ConfirmDialog
        visible={confirmSaveTags}
        title="Save tags?"
        message="Changes apply across all events that use them."
        confirmLabel="Save tags"
        destructive={false}
        onConfirm={tagsSave.save}
        onClose={() => setConfirmSaveTags(false)}
      />
      <ConfirmDialog
        visible={confirmSaveMeta}
        title="Save metadata?"
        message="Updates the fields shown for every member."
        confirmLabel="Save metadata"
        destructive={false}
        onConfirm={metaSave.save}
        onClose={() => setConfirmSaveMeta(false)}
      />
      <ConfirmDialog
        visible={confirmRevertTags}
        title="Discard changes?"
        message="Your unsaved tag changes will be lost."
        confirmLabel="Discard changes"
        onConfirm={tagsSave.revert}
        onClose={() => setConfirmRevertTags(false)}
      />
      <ConfirmDialog
        visible={confirmRevertMeta}
        title="Discard changes?"
        message="Your unsaved metadata changes will be lost."
        confirmLabel="Discard changes"
        onConfirm={metaSave.revert}
        onClose={() => setConfirmRevertMeta(false)}
      />
    </>
  );
}
