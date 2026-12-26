import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import { type FunctionReturnType } from "convex/server";
import { GENERAL_RECENT_YEARS } from "../../../shared/attendanceMetrics";
import { isOrgWideSubgroup } from "../../../shared/rollcall";
import { api } from "../../../convex/_generated/api";
import { CampusSelector } from "@/components/attendance/CampusSelector";
import { InsightsPage } from "@/components/attendance/InsightsPage";
import { CampusChip, type GeneralScope, GeneralScopeChip, PeriodChip } from "@/components/attendance/InsightsSelectors";
import { LoadingState } from "@/components/ui";
import { PagerScreen, type PagerTab } from "@/components/PagerScreen";
import { useAttendanceSubgroup } from "@/hooks/useAttendanceSubgroup";
import { HOME_LINKS } from "@shared/homeContent";

type SowTab = NonNullable<FunctionReturnType<typeof api.sowInsights.tabs>>[number];
type OpenPerson = (personKey: string, subgroup?: string) => void;

const WEEKLIES = "weeklies";
const GENERAL = "general";

function SowPage({
  tab,
  opened,
  homeCampus,
  onOpenPerson,
}: {
  tab: SowTab;
  opened: boolean;
  homeCampus: string | null;
  onOpenPerson: OpenPerson;
}) {
  const [staffYear, setStaffYear] = useState<number | undefined>(undefined);
  const [campus, setCampus] = useState(tab.campusPicker ? homeCampus : null);
  const latest = useQuery(
    api.sowInsights.view,
    opened ? { mode: tab.key, staffYear, ...(campus ? { campus } : {}) } : "skip"
  );
  const [view, setView] = useState(latest);
  if (latest !== undefined && latest !== view) setView(latest);
  return (
    <InsightsPage
      view={view}
      viewKey={`${view?.year}-${view?.campus}`}
      controls={
        view ? (
          <>
            {tab.campusPicker && view.campuses?.length ? (
              <CampusChip campuses={view.campuses} value={view.campus ?? null} onChange={setCampus} />
            ) : null}
            {view.years.length ? (
              <PeriodChip
                periods={view.years}
                value={String(view.year)}
                onChange={(key) => setStaffYear(Number(key))}
                sheetTitle={tab.pickerTitle}
              />
            ) : null}
          </>
        ) : null
      }
      onOpenPerson={onOpenPerson}
      onPickPeriod={(period) => setStaffYear(Number(period))}
    />
  );
}

function WeekliesPage({
  campuses,
  campus,
  opened,
  onCampusChange,
  onOpenPerson,
}: {
  campuses: string[];
  campus: string | null;
  opened: boolean;
  onCampusChange: (campus: string) => void;
  onOpenPerson: OpenPerson;
}) {
  const [periodByCampus, setPeriodByCampus] = useState<Record<string, string>>({});
  const view = useQuery(
    api.weeklyInsights.view,
    opened && campus ? { subgroup: campus, period: periodByCampus[campus] } : "skip"
  );
  return (
    <InsightsPage
      view={campus ? view : null}
      viewKey={`${campus}-${view?.period}`}
      header={
        <CampusSelector
          subgroups={campuses}
          selected={campus}
          onSelect={onCampusChange}
          labelOf={(subgroup) => subgroup}
          showLabels
        />
      }
      controls={
        campus && view?.periods.length ? (
          <PeriodChip
            periods={view.periods}
            value={view.period}
            onChange={(key) => setPeriodByCampus((current) => ({ ...current, [campus]: key }))}
            sheetTitle={view.pickerTitle}
            placeholder={view.pickerLabel}
          />
        ) : null
      }
      onOpenPerson={(personKey) => onOpenPerson(personKey, campus ?? undefined)}
    />
  );
}

function GeneralPage({ opened }: { opened: boolean }) {
  const [scope, setScope] = useState<GeneralScope>(null);
  const view = useQuery(api.generalMetrics.view, opened ? { scope, lines: true } : "skip");
  return (
    <InsightsPage
      view={view}
      controls={
        <GeneralScopeChip
          years={view?.years ?? []}
          value={scope}
          onChange={setScope}
          recentYears={GENERAL_RECENT_YEARS}
        />
      }
    />
  );
}

export default function InsightsScreen() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const router = useRouter();
  const me = useQuery(api.directory.me);
  const subgroups = useQuery(api.events.subgroups);
  const sowTabs = useQuery(api.sowInsights.tabs, me?.profile ? {} : "skip");
  const campuses = subgroups?.filter((subgroup) => !isOrgWideSubgroup(subgroup));
  const [campus, setCampus] = useAttendanceSubgroup(campuses, me?.profile?.assignments);
  const [picked, setPicked] = useState<string | null>(null);
  const [opened, setOpened] = useState<string[]>([]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- deep-link tab param
    if (tab) setPicked(tab);
  }, [tab]);

  if (me === undefined || subgroups === undefined) return <LoadingState />;
  if (!me?.profile) return <Redirect href={me === null ? HOME_LINKS.signedOut : HOME_LINKS.home} />;
  if (!sowTabs || !campuses) return <LoadingState />;

  const homeCampus = me.profile.assignments.find((a) => a.university && campuses.includes(a.university))?.university;
  const yearTabs = sowTabs.filter((sowTab) => sowTab.picker === "years");
  const keys = [...yearTabs.map((sowTab) => sowTab.key), WEEKLIES, GENERAL];
  const activeKey = picked && keys.includes(picked) ? picked : keys[0];
  if (!opened.includes(activeKey)) setOpened([...opened, activeKey]);
  const isOpened = (key: string) => opened.includes(key);

  const openPerson: OpenPerson = (personKey, subgroup) =>
    router.push({
      pathname: "/attendance/member/[key]",
      params: { key: personKey, ...(subgroup ? { subgroup } : {}) },
    });

  const tabs: PagerTab[] = [
    ...yearTabs.map((sowTab) => ({
      key: sowTab.key,
      label: sowTab.label,
      render: () => (
        <SowPage
          key={sowTab.key}
          tab={sowTab}
          opened={isOpened(sowTab.key)}
          homeCampus={homeCampus ?? null}
          onOpenPerson={openPerson}
        />
      ),
    })),
    {
      key: WEEKLIES,
      label: "Weeklies",
      render: () => (
        <WeekliesPage
          campuses={campuses}
          campus={campus}
          opened={isOpened(WEEKLIES)}
          onCampusChange={setCampus}
          onOpenPerson={openPerson}
        />
      ),
    },
    { key: GENERAL, label: "General", render: () => <GeneralPage opened={isOpened(GENERAL)} /> },
  ];

  return (
    <PagerScreen
      tabs={tabs}
      activeKey={activeKey}
      onActiveKeyChange={setPicked}
      fullWidth
      header={{ title: "Insights", icon: "stats-chart-outline" }}
    />
  );
}
