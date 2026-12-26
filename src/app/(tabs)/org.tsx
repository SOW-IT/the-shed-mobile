import { useQuery } from "convex/react";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "../../../convex/_generated/api";
import { togglePicked } from "../../../shared/churches";
import { universityColour } from "../../../shared/flow";
import {
  departmentHeadTitle,
  filterOrgChart,
  isOrgSearchQuery,
  orgChartArgs,
  orgSearchArgs,
  refinesOrgSearch,
} from "../../../shared/orgChart";
import { radius, spacing, typography, useAppTheme } from "@/theme";
import { ChromeScreen } from "@/components/ChromeScreen";
import { FinanceSettingsButton } from "@/components/finance/FinanceSettings";
import { FilterChip, FilterRow, FilterSummary, NoMatches } from "@/components/FilterChips";
import { OrgSearchResults, type OrgSearchResult } from "@/components/OrgSearchResults";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useHeldValue } from "@/hooks/useHeldValue";
import { useSignedOut } from "@/hooks/useSignedOut";
import {
  Avatar,
  FadeInView,
  FloatingYearPicker,
  Grid,
  LoadingState,
  Muted,
  ReadableColumn,
  SearchField,
  stagger,
  Txt,
} from "@/components/ui";

const ORG_CARD_WIDTH = 340;
const SEARCH_DEBOUNCE_MS = 250;
// The colour stripe down a card's left edge. It's set beside t.surfaceEdge,
// after it: on web the edge's 1pt borderWidth is an inline style, and it beat
// a stripe width kept in the stylesheet, so the stripe came out 1pt wide.
const STRIPE = 4;

// The chart names people by email for staff and by id for everyone else, so a
// focus only holds while the viewer stays on the same side of that.
type Focus = { email: string; name: string | null };
const holdsFor = (focus: Focus, isStaff: boolean) => focus.email.includes("@") === isStaff;

const Person = ({
  person,
  bold,
  tag,
  size = 36,
}: {
  person: { email: string; name: string | null; photo: string | null; role: string | null };
  bold?: boolean;
  tag?: string;
  size?: number;
}) => {
  const t = useAppTheme();
  const router = useRouter();
  const signedOut = useSignedOut();
  const label = [person.name ?? person.email, tag ?? person.role].filter(Boolean).join(", ");
  // At least 44pt to press; a smaller avatar's row gives the extra back
  // with a negative margin, so the cards stay as tall as before.
  const rowStyle = [styles.personRow, { marginVertical: -Math.max(0, (44 - size) / 2) }];
  const row = (
    <>
      <Avatar photo={person.photo} name={person.name} size={size} />
      <Txt style={[styles.personName, bold && styles.personNameBold]} numberOfLines={1}>
        {person.name ?? person.email}
      </Txt>
      <Text style={[typography.caption, styles.personTag, { color: t.faint }]} numberOfLines={2}>
        {tag ?? person.role ?? ""}
      </Text>
    </>
  );
  const opens = signedOut || person.email.includes("@");
  return opens ? (
    <Pressable
      testID="org-person"
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [rowStyle, pressed && { opacity: 0.5 }]}
      onPress={() => router.push({ pathname: "/person/[email]", params: { email: person.email } })}
    >
      {row}
    </Pressable>
  ) : (
    <View testID="org-person" accessible accessibilityLabel={label} style={rowStyle}>
      {row}
    </View>
  );
};

// The tab stays open through signing in and out, so a new key starts it afresh:
// nobody sees the search, filters, year or person the last one left there.
export default function OrgChartScreen() {
  const signedOut = useSignedOut();
  return <OrgChart key={signedOut ? "signed-out" : "signed-in"} signedOut={signedOut} />;
}

const OrgChart = ({ signedOut }: { signedOut: boolean }) => {
  const t = useAppTheme();
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [savedFocus, setFocus] = useState<Focus | null>(null);
  // Signed out, this can still be the answer from before.
  const liveMe = useQuery(api.directory.me);
  const me = signedOut ? null : liveMe;
  const focus = savedFocus && (me === undefined || holdsFor(savedFocus, !!me?.profile)) ? savedFocus : null;
  const chart = useQuery(api.directory.orgChart, orgChartArgs(signedOut, selectedYear));
  const settledSearch = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS);
  const searchingAllYears = isOrgSearchQuery(search);
  const liveFound = useQuery(
    api.orgSearch.searchAllYears,
    searchingAllYears && isOrgSearchQuery(settledSearch) ? orgSearchArgs(signedOut, settledSearch) : "skip"
  );
  const { value: held } = useHeldValue(
    liveFound === undefined ? undefined : { query: settledSearch, found: liveFound },
    "org-search"
  );
  const found = held && refinesOrgSearch(search, held.query) ? held.found : undefined;

  if (!chart) {
    return (
      <ChromeScreen>
        <LoadingState />
      </ChromeScreen>
    );
  }

  const { areas, active, counts, shown, people } = filterOrgChart(chart, focus?.email ?? null, picked);
  const filtering = active.length > 0;
  const searching = focus !== null;
  const campuses = shown.universities.filter((u) => u.members.length > 0);
  const showEveryone = () => {
    setPicked([]);
    setFocus(null);
  };
  const openResult = (result: OrgSearchResult) => {
    setSelectedYear(result.year);
    setFocus({ email: result.email, name: result.name });
    setPicked([]);
    setSearch("");
  };
  const focusName = focus ? (focus.name ?? focus.email) : null;

  return (
    <ChromeScreen
      fullWidth
      header={{ title: "People", icon: "people-outline" }}
      floating={
        chart.availableYears.length > 1 ? (
          <FloatingYearPicker
            year={chart.year}
            years={chart.availableYears}
            onSelect={setSelectedYear}
            formatLabel={(y) =>
              y === chart.nextYear ? `${y} (next year)` : String(y)
            }
          />
        ) : undefined
      }
    >
      <ReadableColumn>
        {/* Next year's Finance Head may have no other way in: they land here with no profile this year. */}
        {me ? <FinanceSettingsButton year={me.year} nextYearOnly /> : null}
        <View style={styles.finder}>
          <SearchField
            value={search}
            onChangeText={setSearch}
            placeholder={signedOut ? "Search people, roles or teams" : "Search people, roles or teams in every year"}
            loading={searchingAllYears && (liveFound === undefined || search.trim() !== settledSearch)}
          />
          {searchingAllYears ? null : areas.length > 1 ? (
            <FilterRow title="Teams and campuses">
              {areas.map((area) => (
                <FilterChip
                  key={area.key}
                  on={active.includes(area.key)}
                  label={area.label}
                  count={counts.get(area.key) ?? 0}
                  colour={area.kind === "campus" ? universityColour(area.name) : undefined}
                  onPress={() => setPicked((prev) => togglePicked(prev, area.key))}
                />
              ))}
            </FilterRow>
          ) : null}
          {searchingAllYears ? null : (
            <FilterSummary onShowEveryone={filtering || searching ? showEveryone : undefined}>
              <Text style={[typography.caption, { color: t.muted, flex: 1 }]} accessibilityLiveRegion="polite">
                {focusName ? `${focusName} in ${chart.year}` : people === 1 ? "1 person" : `${people} people`}
              </Text>
            </FilterSummary>
          )}
        </View>
        {searchingAllYears && found ? <OrgSearchResults found={found} onOpen={openResult} everyYear={!signedOut} /> : null}
      </ReadableColumn>

      {searchingAllYears ? null : (
        <>
          {shown.director ? (
            <FadeInView delay={40}>
              <ReadableColumn maxWidth={ORG_CARD_WIDTH}>
                <View style={[styles.directorCard, t.surfaceEdge, { backgroundColor: t.card }]}>
                  <Person person={shown.director} bold tag={shown.director.role ?? "Director"} size={46} />
                </View>
              </ReadableColumn>
            </FadeInView>
          ) : filtering || searching ? null : (
            <Text style={[typography.caption, styles.centerLabel, { color: t.muted }]}>
              No Director assigned for {chart.year} yet.
            </Text>
          )}

          {(filtering || searching) && people === 0 ? (
            <NoMatches
              message={focusName ? `${focusName} isn't on the ${chart.year} chart.` : "Nobody matches these filters."}
              onShowEveryone={showEveryone}
            />
          ) : null}

          {shown.staff.length > 0 && (
            <FadeInView delay={stagger(1)}>
              <View style={styles.divisionBlock}>
                <Text style={[typography.label, styles.centerLabel, { color: t.muted }]}>
                  Staff
                </Text>
                <ReadableColumn maxWidth={ORG_CARD_WIDTH}>
                  <View
                    style={[
                      styles.deptCard,
                      t.surfaceEdge,
                      { backgroundColor: t.card, borderLeftWidth: STRIPE, borderLeftColor: t.primary },
                    ]}
                  >
                    {shown.staff.map((member) => (
                      <Person key={member.email} person={member} />
                    ))}
                  </View>
                </ReadableColumn>
              </View>
            </FadeInView>
          )}

          {shown.divisions.map((division, divisionIndex) => (
            <FadeInView key={division.name} delay={stagger(divisionIndex + 2)}>
              <View style={styles.divisionBlock}>
                <Text style={[typography.label, styles.centerLabel, { color: t.muted }]}>
                  {division.name}
                </Text>

                {division.head ? (
                  <ReadableColumn maxWidth={ORG_CARD_WIDTH}>
                    <View style={[styles.divisionHeadRow, t.surfaceEdge, { backgroundColor: t.card }]}>
                      <Person
                        person={division.head}
                        bold
                        tag={division.head.role ?? "Head of Division"}
                        size={34}
                      />
                    </View>
                  </ReadableColumn>
                ) : null}

                {division.departments.length === 0 ? (
                  searching ? null : (
                    <Text style={[typography.caption, styles.centerLabel, { color: t.muted }]}>
                      No departments.
                    </Text>
                  )
                ) : (
                  <Grid fixedWidth={ORG_CARD_WIDTH}>
                    {division.departments.map((dept) => (
                      <View
                        key={dept.name}
                        style={[
                          styles.deptCard,
                          t.surfaceEdge,
                          { backgroundColor: t.card, borderLeftWidth: STRIPE, borderLeftColor: dept.colour ?? t.primary },
                        ]}
                      >
                        <Text style={[typography.label, { color: t.faint }]}>{dept.name}</Text>
                        {dept.head ? (
                          <Person
                            person={dept.head}
                            bold
                            tag={departmentHeadTitle(chart.roleTitles)}
                          />
                        ) : null}
                        {dept.members.map((member) => (
                          <Person key={member.email} person={member} />
                        ))}
                        {dept.members.length === 0 && !dept.head ? (
                          <Muted>No members yet</Muted>
                        ) : null}
                      </View>
                    ))}
                  </Grid>
                )}
              </View>
            </FadeInView>
          ))}

          {campuses.length > 0 && (
            <FadeInView delay={stagger(shown.divisions.length + 2)}>
              <View style={styles.divisionBlock}>
                <Text style={[typography.label, styles.centerLabel, { color: t.muted }]}>
                  Campus
                </Text>
                <Grid fixedWidth={ORG_CARD_WIDTH}>
                  {campuses.map((u) => (
                    <View
                      key={u.name}
                      style={[
                        styles.deptCard,
                        t.surfaceEdge,
                        {
                          backgroundColor: t.card,
                          borderLeftWidth: STRIPE,
                          borderLeftColor: universityColour(u.name) ?? t.primary,
                        },
                      ]}
                    >
                      <Text style={[typography.label, { color: t.faint }]}>{u.name}</Text>
                      {u.members.map((member) => (
                        <Person key={member.email} person={member} />
                      ))}
                    </View>
                  ))}
                </Grid>
              </View>
            </FadeInView>
          )}
        </>
      )}
    </ChromeScreen>
  );
};

const styles = StyleSheet.create({
  finder: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  directorCard: {
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg - 2,
    marginBottom: spacing.md,
  },
  divisionBlock: {
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  centerLabel: {
    textAlign: "center",
  },
  divisionHeadRow: {
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg - 2,
    paddingVertical: spacing.md,
  },
  deptCard: {
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg - 2,
    paddingVertical: spacing.lg - 2,
    gap: spacing.sm + 2,
  },
  personRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md - 2,
    minHeight: 44,
  },
  personName: {
    fontSize: 15,
    flexGrow: 1,
    flexShrink: 1,
  },
  personNameBold: {
    fontWeight: "700",
  },
  personTag: {
    textAlign: "right",
    maxWidth: 110,
  },
});
