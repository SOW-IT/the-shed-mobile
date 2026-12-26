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
import { useSignedOut } from "@/hooks/useSignedOut";
import { HOME_LINKS } from "@shared/homeContent";

type SowTab = NonNullable<FunctionReturnType<typeof api.sowInsights.tabs>>[number];
type SowChoice = { staffYear?: number; campus: string | null };
type OpenPerson = (personKey: string, subgroup?: string) => void;

const WEEKLIES = "weeklies";
const GENERAL = "general";

function SowPage({
  tab,
  opened,
  choice,
  onChoice,
  onOpenPerson,
}: {
  tab: SowTab;
  opened: boolean;
  choice: SowChoice;
  onChoice: (choice: SowChoice) => void;
  onOpenPerson: OpenPerson;
}) {
  const { staffYear, campus } = choice;
  const latest = useQuery(
    api.sowInsights.view,
    opened ? { mode: tab.key, staffYear, ...(campus ? { campus } : {}) } : "skip"
  );
  // While a pick loads, the chips stay and show it; the page under them shows it's loading.
  const [held, setHeld] = useState(latest);
  if (latest !== undefined && latest !== held) setHeld(latest);
  const view = latest === undefined && held ? { ...held, year: staffYear ?? held.year, campus } : latest;
  const pickYear = (key: string) => onChoice({ campus, staffYear: Number(key) });
  return (
    <InsightsPage
      view={latest}
      viewKey={`${view?.year}-${view?.campus}`}
      controls={
        view ? (
          <>
            {tab.campusPicker && view.campuses?.length ? (
              <CampusChip campuses={view.campuses} value={view.campus ?? null} onChange={(picked) => onChoice({ staffYear, campus: picked })} />
            ) : null}
            {view.years.length ? (
              <PeriodChip
                periods={view.years}
                value={String(view.year)}
                onChange={pickYear}
                sheetTitle={tab.pickerTitle}
              />
            ) : null}
          </>
        ) : null
      }
      onOpenPerson={onOpenPerson}
      onPickPeriod={pickYear}
    />
  );
}

function WeekliesPage({
  campuses,
  campus,
  opened,
  period,
  onCampusChange,
  onPeriodChange,
  onOpenPerson,
}: {
  campuses: string[];
  campus: string | null;
  opened: boolean;
  period: string | undefined;
  onCampusChange: (campus: string) => void;
  onPeriodChange: (period: string) => void;
  onOpenPerson: OpenPerson;
}) {
  const view = useQuery(
    api.weeklyInsights.view,
    opened && campus ? { subgroup: campus, period } : "skip"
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
            onChange={onPeriodChange}
            sheetTitle={view.pickerTitle}
            placeholder={view.pickerLabel}
          />
        ) : null
      }
      onOpenPerson={(personKey) => onOpenPerson(personKey, campus ?? undefined)}
    />
  );
}

function GeneralPage({
  opened,
  scope,
  onScope,
}: {
  opened: boolean;
  scope: GeneralScope;
  onScope: (scope: GeneralScope) => void;
}) {
  const view = useQuery(api.generalMetrics.view, opened ? { scope, lines: true } : "skip");
  return (
    <InsightsPage
      view={view}
      controls={
        <GeneralScopeChip
          years={view?.years ?? []}
          value={scope}
          onChange={onScope}
          recentYears={GENERAL_RECENT_YEARS}
        />
      }
    />
  );
}

export default function InsightsScreen() {
  const signedOut = useSignedOut();
  return <Insights key={signedOut ? "signed-out" : "signed-in"} />;
}

function Insights() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const router = useRouter();
  const me = useQuery(api.directory.me);
  const subgroups = useQuery(api.events.subgroups);
  const sowTabs = useQuery(api.sowInsights.tabs, me?.profile ? {} : "skip");
  const campuses = subgroups?.filter((subgroup) => !isOrgWideSubgroup(subgroup));
  const [campus, setCampus] = useAttendanceSubgroup(campuses, me?.profile?.assignments);
  const [picked, setPicked] = useState<string | null>(null);
  const [opened, setOpened] = useState<string[]>([]);
  // Kept here, not in the pages: the web draws only the open tab, so a page forgets its choices when you leave it.
  const [sowChoices, setSowChoices] = useState<Record<string, SowChoice>>({});
  const [periodByCampus, setPeriodByCampus] = useState<Record<string, string>>({});
  const [scope, setScope] = useState<GeneralScope>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- deep-link tab param
    if (tab) setPicked(tab);
  }, [tab]);

  if (me === undefined || subgroups === undefined) return <LoadingState />;
  if (me === null || !me.profile) return <Redirect href={HOME_LINKS.home} />;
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
          choice={sowChoices[sowTab.key] ?? { campus: (sowTab.campusPicker && homeCampus) || null }}
          onChoice={(choice) => setSowChoices((current) => ({ ...current, [sowTab.key]: choice }))}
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
          period={campus ? periodByCampus[campus] : undefined}
          onCampusChange={setCampus}
          onPeriodChange={(period) => campus && setPeriodByCampus((current) => ({ ...current, [campus]: period }))}
          onOpenPerson={openPerson}
        />
      ),
    },
    { key: GENERAL, label: "General", render: () => <GeneralPage opened={isOpened(GENERAL)} scope={scope} onScope={setScope} /> },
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
