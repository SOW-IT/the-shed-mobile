import { PagerScreen, type PagerTab } from "@/components/PagerScreen";
import { SignInPrompt } from "@/components/SignInPrompt";
import { AdminsCard } from "@/components/admin/AdminsCard";
import { AppErrorsCard } from "@/components/admin/AppErrorsCard";
import { ConnectStaffRecordSheet, type OldStaff } from "@/components/admin/ConnectStaffRecordSheet";
import {
  CardGrid,
  type DeleteConfirm,
  MetaItem,
  StructureEditor,
  useStructureDraft,
} from "@/components/admin/StructureEditor";
import {
  DirectorStandIns,
  type StandInsLeftOnHold,
  StandInsLeftOnHoldDialog,
  useDirectorStandIns,
} from "@/components/admin/DirectorStandIns";
import { TeamJobsCard } from "@/components/admin/TeamJobsCard";
import { newestVersions, UserActivityLine } from "@/components/admin/UserActivityLine";
import {
  Btn,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  errorMessage,
  FloatingYearPicker,
  IconButton,
  InfoBanner,
  LoadingState,
  Muted,
  ReadableColumn,
  Row,
  Screen,
  SectionTitle,
  Segmented,
  Select,
  Toast,
  type ToastState,
  Txt,
  Facts,
} from "@/components/ui";
import { useAdminMutations } from "@/hooks/useAdminMutations";
import { useGroupedProfiles } from "@/hooks/useGroupedProfiles";
import { useRestartHold } from "@/hooks/useRestartHold";
import { useRowIds } from "@/hooks/useRowIds";
import { keysFor } from "@/lib/listKeys";
import { spokenState } from "@/components/ui/spokenState";
import { sydneyDateTime } from "@/lib/sydneyTime";
import {
  radius,
  spacing,
  typography,
  useAppTheme,
} from "@/theme";
import { api } from "@convex/_generated/api";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  type Assignment,
  DIRECTOR,
  formatAssignment,
  HEAD_OF_DEPARTMENT,
  HEAD_OF_DIVISION,
  isChaplainRole,
  isSystemRole,
  MEMBER,
  roleNeedsDepartment,
  roleNeedsUniversity,
  ROLES,
  scopeKindFor,
  universityColour,
  yearLabel,
} from "@shared/flow";
import { canonicalEmailKey, uniqueStaffByEmail } from "@shared/rollcallImport";
import { activityBatches } from "@shared/userActivity";
import { useMutation, useQueries, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

const VISIBLE_USERS = 4;

type AdminTab = "users" | "structure" | "teams" | "system";
const ADMIN_TABS = [
  { key: "users", label: "Users" },
  { key: "structure", label: "Structure" },
  { key: "teams", label: "Teams" },
  { key: "system", label: "System" },
];

type StructureSubTab = "roles" | "divisions" | "departments" | "universities";
const STRUCTURE_SUB_TABS = [
  { key: "roles", label: "Roles" },
  { key: "divisions", label: "Divisions" },
  { key: "departments", label: "Departments" },
  { key: "universities", label: "Universities" },
];

const STAFF_EDITABLE_ROLES = ROLES.filter(
  (r) => r !== HEAD_OF_DEPARTMENT && r !== HEAD_OF_DIVISION && r !== MEMBER,
);

type AssignmentDraft = { role: string; department: string; university: string };
const emptyDraft = (role = STAFF_EDITABLE_ROLES[0]): AssignmentDraft => ({
  role,
  department: "",
  university: "",
});

const dropsARoleWithoutReplacing = (
  savedRoles: string[],
  nextRoles: string[],
): boolean =>
  nextRoles.every((role) => savedRoles.includes(role)) &&
  savedRoles.some((role) => !nextRoles.includes(role));

const sameAssignments = (a: AssignmentDraft[], b: AssignmentDraft[]): boolean =>
  a.length === b.length &&
  a.every(
    (x, i) =>
      x.role === b[i].role &&
      x.department === b[i].department &&
      x.university === b[i].university,
  );

const AssignmentEditor = ({
  assignments,
  onChange,
  departments,
  universities,
  roles = STAFF_EDITABLE_ROLES,
  startIndex = 0,
  minCount = 1,
  canRemove = () => true,
}: {
  assignments: AssignmentDraft[];
  onChange: (a: AssignmentDraft[]) => void;
  departments: string[];
  universities: string[];
  roles?: string[];
  startIndex?: number;
  minCount?: number;
  canRemove?: (remaining: AssignmentDraft[]) => boolean;
}) => {
  const t = useAppTheme();
  const totalCount = startIndex + assignments.length;
  const [removeIndex, setRemoveIndex] = useState<number | null>(null);
  const rowIds = useRowIds(assignments.length);
  return (
    <View style={{ gap: 8 }}>
      {assignments.map((a, i) => {
        const needsUni = roleNeedsUniversity(a.role);
        const isChaplain = isChaplainRole(a.role);
        const needsDept = roleNeedsDepartment(a.role) && !isChaplain;
        const update = (patch: Partial<AssignmentDraft>) => {
          const next = [...assignments];
          next[i] = { ...next[i], ...patch };
          onChange(next);
        };
        const rowRoles = roles.includes(a.role) ? roles : [a.role, ...roles];
        return (
          <View
            key={rowIds.keyAt(i)}
            style={{
              backgroundColor: t.ghost,
              borderRadius: radius.md,
              padding: 12,
              gap: 8,
            }}
          >
            <View
              style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}
            >
              <View style={{ flex: 1 }}>
                <Select
                  label={
                    totalCount > 1 ? `Assignment ${startIndex + i + 1}` : "Role"
                  }
                  value={a.role}
                  options={rowRoles}
                  onSelect={(role) =>
                    update({ role, department: "", university: "" })
                  }
                />
              </View>
              {assignments.length > minCount &&
                canRemove(assignments.filter((_, j) => j !== i)) && (
                  <View style={{ marginBottom: 6 }}>
                    <IconButton
                      name="trash-outline"
                      color={t.danger}
                      onPress={() => setRemoveIndex(i)}
                      accessibilityLabel="Remove assignment"
                    />
                  </View>
                )}
            </View>
            {needsDept && (
              <Select
                label="Department"
                value={a.department}
                options={departments}
                onSelect={(department) => update({ department })}
                placeholder="Choose a department…"
              />
            )}
            {needsUni && (
              <Select
                label="University"
                value={a.university}
                options={universities}
                onSelect={(university) => update({ university })}
                placeholder="Choose a university…"
              />
            )}
            {isChaplain && (
              <Select
                label="University (optional)"
                value={a.university}
                options={[
                  { label: "— None —", value: "" },
                  ...universities.map((u) => ({ label: u, value: u })),
                ]}
                onSelect={(university) => update({ university })}
                placeholder="Choose a university…"
              />
            )}
          </View>
        );
      })}
      <Btn
        title="+ Add assignment"
        variant="ghost"
        onPress={() => {
          rowIds.add();
          onChange([...assignments, emptyDraft()]);
        }}
      />
      <ConfirmDialog
        visible={removeIndex !== null}
        title={
          removeIndex !== null
            ? `Remove the ${formatAssignment(assignments[removeIndex])} assignment?`
            : ""
        }
        confirmLabel="Remove assignment"
        onConfirm={() => {
          if (removeIndex !== null) {
            rowIds.remove(removeIndex);
            onChange(assignments.filter((_, j) => j !== removeIndex));
          }
        }}
        onClose={() => setRemoveIndex(null)}
      />
    </View>
  );
};

const assignmentKey = (a: Assignment) => `${a.role}|${a.department ?? ""}|${a.university ?? ""}`;

const LockedAssignmentRow = ({
  a,
  index,
  totalCount,
}: {
  a: Assignment;
  index: number;
  totalCount: number;
}) => {
  const t = useAppTheme();
  const kind = scopeKindFor(a.role);
  const scopeLabel =
    kind === "division"
      ? "Division"
      : kind === "university"
        ? "University"
        : kind === "department"
          ? "Department"
          : null;
  const scopeValue =
    kind === "division"
      ? (a.division ?? null)
      : kind === "university"
        ? (a.university ?? null)
        : kind === "department"
          ? (a.department ?? null)
          : null;
  return (
    <View
      style={{
        backgroundColor: t.ghost,
        borderRadius: radius.md,
        padding: 12,
        gap: 8,
        opacity: 0.6,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={[typography.label, { color: t.muted }]}>
            {totalCount > 1 ? `Assignment ${index + 1}` : "Role"}
          </Text>
          <View
            style={{
              borderRadius: radius.md,
              borderWidth: 1.5,
              paddingHorizontal: 14,
              minHeight: 46,
              borderColor: "transparent",
              backgroundColor: t.inputBackground,
              flexDirection: "row",
              alignItems: "center",
            }}
          >
            <Text style={[typography.body, { color: t.text, flex: 1 }]}>
              {a.role}
            </Text>
          </View>
        </View>
        <Ionicons
          name="lock-closed-outline"
          size={20}
          color={t.muted}
          style={{ marginBottom: 12 }}
          accessibilityLabel="Locked – managed in Structure tab"
        />
      </View>
      {scopeLabel && scopeValue && (
        <View style={{ gap: 6 }}>
          <Text style={[typography.label, { color: t.muted }]}>
            {scopeLabel}
          </Text>
          <View
            style={{
              borderRadius: radius.md,
              borderWidth: 1.5,
              paddingHorizontal: 14,
              minHeight: 46,
              borderColor: "transparent",
              backgroundColor: t.inputBackground,
              justifyContent: "center",
            }}
          >
            <Text style={[typography.body, { color: t.text }]}>
              {scopeValue}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
};

export default function AdminScreen() {
  const t = useAppTheme();
  const me = useQuery(api.directory.me);
  const isAdmin = !!me?.isAdmin;
  const hasAccess = isAdmin;
  const years = useQuery(api.directory.availableYears, isAdmin ? {} : "skip");
  const currentYear = me?.year ?? new Date().getFullYear();
  const [year, setYear] = useState<number | null>(null);
  const selectedYear = year ?? currentYear;
  const editable =
    selectedYear === currentYear || selectedYear === currentYear + 1;
  const [tab, setTab] = useState<AdminTab>("users");
  const { tab: tabParam } = useLocalSearchParams<{ tab?: string }>();
  useEffect(() => {
    if (
      tabParam === "users" ||
      tabParam === "structure" ||
      tabParam === "teams" ||
      tabParam === "system"
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- deep-link tab param
      setTab(tabParam);
    }
  }, [tabParam]);
  const activeTab: AdminTab = tab;
  const [structureSubTab, setStructureSubTab] =
    useState<StructureSubTab>("roles");

  const structure = useQuery(
    api.directory.yearStructure,
    hasAccess ? { year: selectedYear } : "skip",
  );
  const profiles = useQuery(
    api.admin.listStaffProfiles,
    me?.isAdmin ? { year: selectedYear } : "skip",
  );
  const unassigned = useQuery(
    api.admin.listUnassignedUsers,
    me?.isAdmin && editable ? { year: selectedYear } : "skip",
  );
  const leavers = useQuery(
    api.admin.listLeavers,
    me?.isAdmin && editable ? { year: selectedYear } : "skip",
  );
  const people = useQuery(
    api.admin.people,
    hasAccess ? { year: selectedYear } : "skip",
  );
  const lockedNames = useQuery(api.admin.lockedNames, hasAccess ? {} : "skip");
  const activityEmails = [
    ...new Set(
      [...(profiles ?? []), ...(unassigned ?? []), ...(leavers ?? [])].map(
        (user) => user.email,
      ),
    ),
  ].sort();
  const activityResults = useQueries(
    Object.fromEntries(
      (me?.isAdmin ? activityBatches(activityEmails) : []).map((emails, i) => [
        String(i),
        { query: api.admin.userActivity, args: { emails } },
      ]),
    ),
  );
  type ActivityRows = NonNullable<FunctionReturnType<typeof api.admin.userActivity>>;
  const activity: ActivityRows = Object.values(activityResults).flatMap(
    (rows: unknown) => (Array.isArray(rows) ? (rows as ActivityRows) : []),
  );
  const activityByEmail = new Map(activity.map((row) => [row.email, row]));
  const newestVersion = newestVersions(activity);
  const activityLine = (email: string) => (
    <UserActivityLine
      activity={activityByEmail.get(email)}
      newest={newestVersion}
    />
  );
  const teamView = useQuery(
    api.teams.view,
    hasAccess ? { year: selectedYear } : "skip",
  );
  const jobsOf = (department: string) =>
    (teamView?.jobs ?? [])
      .filter((job) => job.department === department)
      .map((job) => job.title);
  const lockedDepartments = new Set(lockedNames?.departments ?? []);
  const lockedDivisions = new Set(lockedNames?.divisions ?? []);
  const holdersLoaded = profiles != null;
  const holdersOf = (holds: (a: Assignment) => boolean) =>
    (profiles ?? []).filter((p) => p.assignments.some(holds)).length;
  const personOptions = (people ?? []).map((person) => ({
    label: person.name ?? person.email,
    value: person.email,
  }));
  const nameByEmail = new Map((people ?? []).map((p) => [p.email, p.name]));
  const unassignedEmails = new Set((unassigned ?? []).map((u) => u.email));

  const [onlyNotSignedIn, setOnlyNotSignedIn] = useState(false);
  const notSignedInCount = (profiles ?? []).filter((p) => !p.signedIn).length;
  const showingNotSignedIn = onlyNotSignedIn;
  const {
    director,
    groupedProfiles,
    campusByUniversity,
    nonCampusOtherProfiles,
  } = useGroupedProfiles(
    structure,
    showingNotSignedIn ? profiles?.filter((p) => !p.signedIn) : profiles,
  );

  const {
    setStaffProfile,
    removeStaffProfile,
    markLeaving,
    unmarkLeaving,
    upsertDivision,
    updateDivision,
    removeDivision,
    upsertDepartment,
    updateDepartment,
    removeDepartment,
    upsertUniversity,
    updateUniversity,
    removeUniversity,
    upsertRole,
    updateRole,
    removeRole,
  } = useAdminMutations();
  const requestSync = useMutation(api.directorySync.requestSync);
  const syncState = useQuery(
    api.directorySync.list,
    me?.isAdmin ? { year: selectedYear } : "skip",
  );
  const [syncing, setSyncing] = useState(false);
  const [syncConfirm, setSyncConfirm] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState>(null);
  const [connecting, setConnecting] = useState<OldStaff | null>(null);
  const run = async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    }
  };

  const [standInsLeft, setStandInsLeft] = useState<StandInsLeftOnHold | null>(null);
  const saveProfile = (args: Parameters<typeof setStaffProfile>[0]) =>
    run(async () => {
      const { standInsStillOnHold: emails } = await setStaffProfile(args);
      if (emails.length > 0) setStandInsLeft({ year: args.year, emails });
    });

  const roleDraft = useStructureDraft();
  const divisionDraft = useStructureDraft();
  const universityDraft = useStructureDraft();
  const departmentDraft = useStructureDraft();

  const [editingUserEmail, setEditingUserEmail] = useState<string | null>(null);
  const [editingAssignments, setEditingAssignments] = useState<
    AssignmentDraft[]
  >([emptyDraft()]);
  const [savingEditUser, setSavingEditUser] = useState(false);
  const [assigningUserEmail, setAssigningUserEmail] = useState<string | null>(
    null,
  );
  const [assigningAssignments, setAssigningAssignments] = useState<
    AssignmentDraft[]
  >([emptyDraft()]);
  const [savingAssign, setSavingAssign] = useState(false);
  const isDirectorNow = (email: string | null) =>
    (profiles ?? []).some(
      (p) => p.email === email && p.assignments.some((a) => a.role === DIRECTOR),
    );
  const becomingDirector = (email: string | null, drafts: AssignmentDraft[]) =>
    drafts.some((a) => a.role === DIRECTOR) && !isDirectorNow(email)
      ? email
      : null;
  const editStandIns = useDirectorStandIns(
    selectedYear,
    becomingDirector(editingUserEmail, editingAssignments),
  );
  const assignStandIns = useDirectorStandIns(
    selectedYear,
    becomingDirector(assigningUserEmail, assigningAssignments),
  );
  const nameOf = (email: string) => nameByEmail.get(email) ?? email;
  useRestartHold(editingUserEmail !== null || assigningUserEmail !== null);
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirm | null>(
    null,
  );
  const [removeProfileTarget, setRemoveProfileTarget] = useState<
    NonNullable<typeof profiles>[number] | null
  >(null);

  const startEditUser = (email: string) => {
    const existing = (profiles ?? []).find((p) => p.email === email);
    const all = existing?.assignments ?? [];
    const nonHead = all.filter(
      (a) => a.role !== HEAD_OF_DEPARTMENT && a.role !== HEAD_OF_DIVISION,
    );
    let initial: AssignmentDraft[];
    if (nonHead.length > 0) {
      initial = nonHead.map((a) => ({
        role: a.role,
        department: a.department ?? "",
        university: a.university ?? "",
      }));
    } else if (all.length > 0) {
      initial = [];
    } else {
      initial = [emptyDraft()];
    }
    setEditingAssignments(initial);
    editStandIns.reset();
    setEditingUserEmail(email);
  };

  const startAssign = (email: string) => {
    setAssigningAssignments([emptyDraft()]);
    assignStandIns.reset();
    setAssigningUserEmail(email);
  };

  if (me === undefined) {
    return (
      <Screen>
        <LoadingState />
      </Screen>
    );
  }

  if (!hasAccess) {
    return (
      <Screen title="Admin">
        {me === null ? (
          <SignInPrompt what="page" />
        ) : (
          <EmptyState
            icon="lock-closed-outline"
            title="Only admins can open Admin"
          />
        )}
      </Screen>
    );
  }

  const yearRoles = structure?.roles ?? [];
  const yearAssignableRoles = yearRoles.filter(
    (r) => r !== HEAD_OF_DEPARTMENT && r !== HEAD_OF_DIVISION && r !== MEMBER,
  );
  const assignableRoles =
    yearAssignableRoles.length > 0 ? yearAssignableRoles : STAFF_EDITABLE_ROLES;
  const directorExists = (profiles ?? []).some((p) =>
    p.assignments.some((a) => a.role === DIRECTOR),
  );
  const availableRoles = directorExists
    ? assignableRoles.filter((r) => r !== DIRECTOR)
    : assignableRoles;

  const divisionNames = (structure?.divisions ?? []).map((d) => d.name);
  const departmentsOf = (division: string) =>
    new Set(
      (structure?.departments ?? [])
        .filter((d) => d.division === division)
        .map((d) => d.name),
    );
  const structureProps = {
    year: selectedYear,
    editable,
    holdersLoaded,
    run,
    confirmDelete: setDeleteConfirm,
  };

  const leaverEmails = new Set((leavers ?? []).map((u) => u.email));
  const directoryOnlyUnassigned = (syncState?.users ?? []).filter(
    (u) =>
      !u.hasProfile &&
      !unassignedEmails.has(u.email) &&
      !leaverEmails.has(u.email),
  );
  const returningByEmail = new Map<
    string,
    { email: string; name?: string | null; previousYear?: number | null }
  >();
  for (const user of unassigned ?? []) {
    if (user.previousYear != null) {
      returningByEmail.set(canonicalEmailKey(user.email) ?? user.email, user);
    }
  }
  for (const user of directoryOnlyUnassigned) {
    const key = canonicalEmailKey(user.email) ?? user.email;
    if (user.previousYear != null && !returningByEmail.has(key)) {
      returningByEmail.set(key, user);
    }
  }
  const signedInNeverStaff = uniqueStaffByEmail(
    (unassigned ?? []).filter((u) => u.previousYear == null),
  );
  const directoryNeverStaff = uniqueStaffByEmail(
    directoryOnlyUnassigned.filter((u) => u.previousYear == null),
  );
  const returningStaff = uniqueStaffByEmail([...returningByEmail.values()]);

  const saveAssign = (email: string) => {
    if (
      directorExists &&
      assigningAssignments.some((a) => a.role === DIRECTOR)
    ) {
      setError("A Director is already assigned for this year.");
      return;
    }
    setSavingAssign(true);
    void saveProfile({
      email,
      year: selectedYear,
      assignments: assigningAssignments.map((a) => ({
        role: a.role,
        department: a.department || undefined,
        university: a.university || undefined,
      })),
      standIns: assignStandIns.standIns,
    })
      .then((ok) => {
        if (ok) {
          setAssigningUserEmail(null);
          setToast({ text: `Saved ${email}` });
        }
      })
      .finally(() => setSavingAssign(false));
  };

  const renderUnassignedCard = (user: {
    email: string;
    name?: string | null;
    previousYear?: number | null;
  }) => {
    const isAssigning = assigningUserEmail === user.email;
    return (
      <Card key={user.email}>
        {isAssigning ? (
          <>
            <Txt style={{ fontWeight: "600" }}>{user.name ?? user.email}</Txt>
            {user.name ? <Muted>{user.email}</Muted> : null}
            {user.previousYear ? (
              <Muted>Last on staff in {user.previousYear}</Muted>
            ) : null}
            <AssignmentEditor
              assignments={assigningAssignments}
              onChange={setAssigningAssignments}
              departments={(structure?.departments ?? []).map((d) => d.name)}
              universities={structure?.universities ?? []}
              roles={availableRoles}
            />
            <DirectorStandIns standIns={assignStandIns} nameOf={nameOf} />
            <Row spread loading={savingAssign}>
              <Btn
                title="Cancel"
                variant="ghost"
                onPress={() => setAssigningUserEmail(null)}
              />
              <Btn
                title="Save"
                disabled={!assignStandIns.ready}
                onPress={() => saveAssign(user.email)}
              />
            </Row>
          </>
        ) : (
          <View style={styles.cardRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt style={{ fontWeight: "600" }}>{user.name ?? user.email}</Txt>
              {user.name ? <Muted>{user.email}</Muted> : null}
              {user.previousYear ? (
                <Muted>Last on staff in {user.previousYear}</Muted>
              ) : null}
              {activityLine(user.email)}
            </View>
            {me?.isAdmin && user.previousYear ? (
              <IconButton
                name="git-merge-outline"
                size={40}
                accessibilityLabel={`Connect an attendance record to ${user.name ?? user.email}`}
                onPress={() =>
                  setConnecting({
                    email: user.email,
                    name: user.name ?? user.email,
                    year: user.previousYear as number,
                  })
                }
              />
            ) : null}
            <IconButton
              name="log-out-outline"
              size={40}
              color={t.danger}
              accessibilityLabel="Leaving"
              onPress={() =>
                void run(() =>
                  markLeaving({ email: user.email, year: selectedYear }),
                )
              }
            />
            <IconButton
              name="person-add-outline"
              size={40}
              accessibilityLabel="Assign"
              onPress={() => startAssign(user.email)}
            />
          </View>
        )}
      </Card>
    );
  };

  const renderLeaverCard = (user: { email: string; name?: string | null }) => (
    <Card key={user.email}>
      <View style={styles.cardRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt style={{ fontWeight: "600" }}>{user.name ?? user.email}</Txt>
          {user.name ? <Muted>{user.email}</Muted> : null}
          {activityLine(user.email)}
        </View>
        <Btn
          title="Retain"
          variant="ghost"
          onPress={() =>
            void run(() =>
              unmarkLeaving({ email: user.email, year: selectedYear }),
            )
          }
        />
      </View>
    </Card>
  );

  const accentBorderWidth = 4;
  const cardHorizontalPadding = spacing.lg + 2;
  const accentContainerStyle = { gap: spacing.md };
  const accentCardStyle = (accentColour: string) => ({
    borderLeftWidth: accentBorderWidth,
    borderLeftColor: accentColour,
    paddingLeft: cardHorizontalPadding - accentBorderWidth,
  });

  const renderProfileCard = (
    profile: NonNullable<typeof profiles>[number],
    accentColour?: string | null,
  ) => {
    const isEditingThis = editingUserEmail === profile.email;
    const lockedHeadAssignments = profile.assignments.filter(
      (a) => a.role === HEAD_OF_DEPARTMENT || a.role === HEAD_OF_DIVISION,
    );
    const lockedKeys = keysFor(lockedHeadAssignments.map(assignmentKey));
    const savedKeys = keysFor(profile.assignments.map(assignmentKey));
    const savedAssignments: AssignmentDraft[] = profile.assignments
      .filter(
        (a) => a.role !== HEAD_OF_DEPARTMENT && a.role !== HEAD_OF_DIVISION,
      )
      .map((a) => ({
        role: a.role,
        department: a.department ?? "",
        university: a.university ?? "",
      }));
    const assignmentsChanged = !sameAssignments(
      editingAssignments,
      savedAssignments,
    );
    const savedRoles = [
      ...new Set(profile.assignments.map((a) => a.role)),
    ];
    const canRemoveAssignment = (remaining: AssignmentDraft[]) =>
      lockedHeadAssignments.length > 0 ||
      !dropsARoleWithoutReplacing(
        savedRoles,
        remaining.map((a) => a.role),
      );
    return (
      <Card
        key={profile._id}
        style={accentColour ? accentCardStyle(accentColour) : undefined}
      >
        {isEditingThis ? (
          <>
            <Txt style={{ fontWeight: "600" }}>
              {profile.name ?? profile.email}
            </Txt>
            {profile.name ? <Muted>{profile.email}</Muted> : null}
            {lockedHeadAssignments.map((a, i) => (
              <LockedAssignmentRow
                key={lockedKeys[i]}
                a={a}
                index={i}
                totalCount={
                  lockedHeadAssignments.length + editingAssignments.length
                }
              />
            ))}
            <AssignmentEditor
              assignments={editingAssignments}
              onChange={setEditingAssignments}
              departments={(structure?.departments ?? []).map((d) => d.name)}
              universities={structure?.universities ?? []}
              roles={availableRoles}
              startIndex={lockedHeadAssignments.length}
              minCount={lockedHeadAssignments.length > 0 ? 0 : 1}
              canRemove={canRemoveAssignment}
            />
            <DirectorStandIns standIns={editStandIns} nameOf={nameOf} />
            <Row spread loading={savingEditUser}>
              <Btn
                title="Cancel"
                variant="ghost"
                onPress={() => setEditingUserEmail(null)}
              />
              <Btn
                title="Save"
                disabled={!assignmentsChanged || !editStandIns.ready}
                onPress={() => {
                  const isCurrentDirector = profile.assignments.some(
                    (a) => a.role === DIRECTOR,
                  );
                  if (
                    directorExists &&
                    !isCurrentDirector &&
                    editingAssignments.some((a) => a.role === DIRECTOR)
                  ) {
                    setError("A Director is already assigned for this year.");
                    return;
                  }
                  setSavingEditUser(true);
                  void saveProfile({
                    email: profile.email,
                    year: selectedYear,
                    assignments: [
                      ...lockedHeadAssignments,
                      ...editingAssignments.map((a) => ({
                        role: a.role,
                        department: a.department || undefined,
                        university: a.university || undefined,
                      })),
                    ],
                    standIns: editStandIns.standIns,
                  })
                    .then((ok) => {
                      if (ok) {
                        setEditingUserEmail(null);
                        setToast({ text: `Saved ${profile.email}` });
                      }
                    })
                    .finally(() => setSavingEditUser(false));
                }}
              />
            </Row>
          </>
        ) : (
          <Row>
            <View style={{ flexGrow: 1, flexShrink: 1 }}>
              <View style={styles.nameRow}>
                <Txt style={{ fontWeight: "600", flexShrink: 1 }}>
                  {profile.name ?? profile.email}
                </Txt>
                {profile.signedIn ? null : (
                  <View
                    accessibilityLabel="Hasn't signed in yet"
                    style={[
                      styles.notSignedInPill,
                      { backgroundColor: t.warningSoft },
                    ]}
                  >
                    <Text
                      style={[styles.notSignedInText, { color: t.warning }]}
                    >
                      Not signed in
                    </Text>
                  </View>
                )}
              </View>
              {profile.name ? <Muted>{profile.email}</Muted> : null}
              {activityLine(profile.email)}
              {profile.assignments.length > 0 ? (
                <View style={{ marginTop: 2 }}>
                  {profile.assignments.map((a, i) => (
                    <Muted key={savedKeys[i]}>
                      {formatAssignment(a, structure?.roleTitles)}
                    </Muted>
                  ))}
                </View>
              ) : (
                <Muted>—</Muted>
              )}
            </View>
            {/* One group, so the buttons wrap below the name together:
                one at a time left the delete button alone on a row. */}
            {me?.isAdmin || editable ? (
              <View style={styles.userActions}>
                {me?.isAdmin ? (
                  <IconButton
                    name="git-merge-outline"
                    size={40}
                    accessibilityLabel={`Connect an attendance record to ${profile.name ?? profile.email}`}
                    onPress={() =>
                      setConnecting({
                        email: profile.email,
                        name: profile.name ?? profile.email,
                        year: selectedYear,
                      })
                    }
                  />
                ) : null}
                {editable && (
                  <>
                    <IconButton
                      name="create-outline"
                      size={40}
                      accessibilityLabel={`Edit ${profile.name ?? profile.email}`}
                      onPress={() => startEditUser(profile.email)}
                    />
                    <IconButton
                      name="trash-outline"
                      size={40}
                      color={t.danger}
                      accessibilityLabel={`Delete ${profile.name ?? profile.email}`}
                      onPress={() => setRemoveProfileTarget(profile)}
                    />
                  </>
                )}
              </View>
            ) : null}
          </Row>
        )}
      </Card>
    );
  };

  const onSelectYear = (y: number) => {
    setYear(y);
    setError(null);
    setEditingUserEmail(null);
    setAssigningUserEmail(null);
    roleDraft.setEditingKey(null);
    divisionDraft.setEditingKey(null);
    universityDraft.setEditingKey(null);
    departmentDraft.setEditingKey(null);
  };

  const renderTabContent = (key: AdminTab) => (
    <>
      <ErrorBanner message={error} />
      <InfoBanner
        message={
          selectedYear === currentYear + 1
            ? `You're editing ${selectedYear}, the next staff year, which starts on 1 October ${currentYear}.`
            : null
        }
      />

      {key === "users" && (
        <>
          {(notSignedInCount > 0 || showingNotSignedIn) && (
            <View style={styles.signedInSummary}>
              <Pressable
                accessibilityRole="switch"
                {...spokenState({ checked: showingNotSignedIn })}
                accessibilityLabel={`Only staff who haven't signed in: ${notSignedInCount} of ${(profiles ?? []).length}`}
                onPress={() => setOnlyNotSignedIn((on) => !on)}
                style={styles.filterChipTarget}
              >
                {({ pressed }) => (
                  <View
                    style={[
                      styles.filterChip,
                      {
                        borderColor: showingNotSignedIn ? t.primary : t.border,
                        backgroundColor: showingNotSignedIn
                          ? t.primary
                          : "transparent",
                      },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <Ionicons
                      name={showingNotSignedIn ? "checkmark" : "log-in-outline"}
                      size={15}
                      color={showingNotSignedIn ? t.onPrimary : t.muted}
                    />
                    <Txt
                      style={[
                        styles.filterChipText,
                        { color: showingNotSignedIn ? t.onPrimary : t.text },
                      ]}
                    >
                      Not signed in
                    </Txt>
                    <Txt
                      style={[
                        styles.filterChipText,
                        { color: showingNotSignedIn ? t.onPrimary : t.muted },
                      ]}
                    >
                      {notSignedInCount}
                    </Txt>
                  </View>
                )}
              </Pressable>
            </View>
          )}

          {!showingNotSignedIn && editable && returningStaff.length > 0 && (
            <>
              <SectionTitle chip={returningStaff.length}>Previously staff</SectionTitle>
              <CardGrid maxVisible={VISIBLE_USERS}>
                {returningStaff.map((user) => renderUnassignedCard(user))}
              </CardGrid>
            </>
          )}

          {!showingNotSignedIn && editable && signedInNeverStaff.length > 0 && (
            <>
              <SectionTitle chip={signedInNeverStaff.length}>Signed in, no assignment</SectionTitle>
              <CardGrid maxVisible={VISIBLE_USERS}>
                {signedInNeverStaff.map((user) => renderUnassignedCard(user))}
              </CardGrid>
            </>
          )}

          {!showingNotSignedIn &&
            editable &&
            directoryNeverStaff.length > 0 && (
              <>
                <SectionTitle chip={directoryNeverStaff.length}>
                  In directory, no assignment
                </SectionTitle>
                <CardGrid maxVisible={VISIBLE_USERS}>
                  {directoryNeverStaff.map((user) =>
                    renderUnassignedCard(user),
                  )}
                </CardGrid>
              </>
            )}

          {!showingNotSignedIn && editable && (leavers ?? []).length > 0 && (
            <>
              <SectionTitle chip={(leavers ?? []).length}>Leaving</SectionTitle>
              <CardGrid maxVisible={VISIBLE_USERS}>
                {(leavers ?? []).map((user) => renderLeaverCard(user))}
              </CardGrid>
            </>
          )}

          {director ? (
            <>
              <SectionTitle chip={selectedYear}>Director</SectionTitle>
              <CardGrid>{renderProfileCard(director, t.primary)}</CardGrid>
            </>
          ) : null}

          {groupedProfiles.map((group) => {
            const hasAny =
              group.head ||
              group.departments.length > 0 ||
              group.divisionOnlyProfiles.length > 0;
            if (!hasAny) return null;
            return (
              <View key={group.division} style={{ gap: spacing.md }}>
                <SectionTitle chip={selectedYear}>{group.division}</SectionTitle>
                {group.head ? (
                  <CardGrid>
                    {renderProfileCard(group.head, t.primary)}
                  </CardGrid>
                ) : null}
                {group.departments.map((dept) => {
                  const deptAccent = dept.colour ?? t.primary;
                  return (
                    <View key={dept.name} style={accentContainerStyle}>
                      <Text
                        style={[
                          typography.label,
                          { color: t.muted, paddingTop: 4 },
                        ]}
                      >
                        {dept.name}
                      </Text>
                      <CardGrid>
                        {dept.head
                          ? renderProfileCard(dept.head, deptAccent)
                          : null}
                        {dept.profiles.map((profile) =>
                          renderProfileCard(profile, deptAccent),
                        )}
                      </CardGrid>
                    </View>
                  );
                })}
                {group.divisionOnlyProfiles.length > 0 && (
                  <CardGrid>
                    {group.divisionOnlyProfiles.map((profile) =>
                      renderProfileCard(profile, t.primary),
                    )}
                  </CardGrid>
                )}
              </View>
            );
          })}

          {campusByUniversity.map((group) => {
            const campusAccent =
              universityColour(group.university) ?? t.primary;
            return (
              <View key={group.university} style={accentContainerStyle}>
                <SectionTitle chip={selectedYear}>{group.university}</SectionTitle>
                <CardGrid>
                  {group.profiles.map((profile) =>
                    renderProfileCard(profile, campusAccent),
                  )}
                </CardGrid>
              </View>
            );
          })}

          {nonCampusOtherProfiles.length > 0 && (
            <>
              <SectionTitle chip={selectedYear}>Other</SectionTitle>
              <CardGrid>
                {nonCampusOtherProfiles.map((profile) =>
                  renderProfileCard(profile),
                )}
              </CardGrid>
            </>
          )}
        </>
      )}

      {key === "structure" && (
        <>
          <ReadableColumn>
            <Segmented
              segments={STRUCTURE_SUB_TABS}
              active={structureSubTab}
              onChange={(key) => setStructureSubTab(key as StructureSubTab)}
            />
          </ReadableColumn>

          {structureSubTab === "roles" && (
            <StructureEditor
              {...structureProps}
              title="Roles"
              state={roleDraft}
              items={(structure?.roles ?? []).map((name) => ({ name }))}
              emptyText="No roles yet."
              addLabel="New role"
              addTitle="Add role"
              renameLabel="Role name (rename cascades to staff and scheduled announcements)"
              systemLocked={isSystemRole}
              holders={(role) => holdersOf((a) => a.role === role.name)}
              add={(form) => upsertRole({ year: selectedYear, name: form.name })}
              update={(role, form) =>
                updateRole({ year: selectedYear, oldName: role.name, newName: form.name })
              }
              remove={(role) => removeRole({ year: selectedYear, name: role.name })}
            />
          )}

          {structureSubTab === "divisions" && (
            <StructureEditor
              {...structureProps}
              title="Divisions"
              state={divisionDraft}
              items={structure?.divisions ?? []}
              addLabel="New division name"
              addTitle="Add division"
              renameLabel="Division name (rename cascades to departments, staff and scheduled announcements)"
              lockedNameLabel="Division name"
              nameLocked={(name) => lockedDivisions.has(name)}
              head={{
                addLabel: "Head of Division (a person can head several divisions)",
                editLabel: "Head of Division",
                options: personOptions,
              }}
              holders={(division) => {
                const departments = departmentsOf(division.name);
                return holdersOf(
                  (a) => a.division === division.name || departments.has(a.department ?? ""),
                );
              }}
              details={(division, holderCount) => (
                <>
                  {division.headEmail ? (
                    <MetaItem icon="person-outline">
                      {nameByEmail.get(division.headEmail) ?? division.headEmail}
                    </MetaItem>
                  ) : (
                    <Muted>No head assigned</Muted>
                  )}
                  {holderCount}
                </>
              )}
              deleteMessage={(division) =>
                departmentsOf(division.name).size > 0
                  ? "Its departments are removed with it."
                  : undefined
              }
              add={(form) =>
                upsertDivision({
                  year: selectedYear,
                  name: form.name,
                  headEmail: form.head || undefined,
                })
              }
              update={(division, form) =>
                updateDivision({
                  year: selectedYear,
                  oldName: division.name,
                  newName: form.name,
                  headEmail: form.head || undefined,
                })
              }
              remove={(division) => removeDivision({ year: selectedYear, name: division.name })}
            />
          )}

          {structureSubTab === "universities" && (
            <StructureEditor
              {...structureProps}
              title="Universities"
              state={universityDraft}
              items={(structure?.universities ?? []).map((name) => ({ name }))}
              emptyText="No universities yet."
              addLabel="New university"
              addTitle="Add university"
              renameLabel="University name (rename cascades to staff and scheduled announcements)"
              holders={(university) => holdersOf((a) => a.university === university.name)}
              add={(form) => upsertUniversity({ year: selectedYear, name: form.name })}
              update={(university, form) =>
                updateUniversity({
                  year: selectedYear,
                  oldName: university.name,
                  newName: form.name,
                })
              }
              remove={(university) =>
                removeUniversity({ year: selectedYear, name: university.name })
              }
            />
          )}

          {structureSubTab === "departments" && (
            <StructureEditor
              {...structureProps}
              title="Departments"
              state={departmentDraft}
              items={structure?.departments ?? []}
              addLabel="New department name"
              addTitle="Add department"
              renameLabel="Department name (rename cascades to staff, all requests and scheduled announcements)"
              lockedNameLabel="Department name"
              nameLocked={(name) => lockedDepartments.has(name)}
              divisions={divisionNames}
              head={{
                addLabel: "Head of Department",
                editLabel: "Head of Department",
                options: personOptions,
              }}
              holders={(department) => holdersOf((a) => a.department === department.name)}
              jobs={(department) => jobsOf(department.name)}
              details={(department, holderCount) => {
                const departmentJobs = jobsOf(department.name);
                return (
                  <View style={styles.departmentMeta}>
                    <MetaItem icon="git-branch-outline" flush>
                      {department.division}
                    </MetaItem>
                    {department.headEmail && (
                      <MetaItem icon="person-outline" flush>
                        {nameByEmail.get(department.headEmail) ?? department.headEmail}
                      </MetaItem>
                    )}
                    {holderCount}
                    {departmentJobs.length > 0 ? (
                      <MetaItem icon="briefcase-outline">{departmentJobs.join(", ")}</MetaItem>
                    ) : null}
                  </View>
                );
              }}
              editLabel={(department) => `Edit ${department.name}`}
              add={(form) =>
                upsertDepartment({
                  year: selectedYear,
                  name: form.name,
                  division: form.division,
                  headEmail: form.head || undefined,
                })
              }
              update={(department, form) =>
                updateDepartment({
                  year: selectedYear,
                  oldName: department.name,
                  newName: form.name,
                  division: form.division,
                  headEmail: form.head || undefined,
                })
              }
              remove={(department) =>
                removeDepartment({ year: selectedYear, name: department.name })
              }
            />
          )}
        </>
      )}

      {key === "teams" && (
        <CardGrid>
          <AdminsCard />
          <TeamJobsCard key={selectedYear} year={selectedYear} />
        </CardGrid>
      )}

      {key === "system" && (
        <CardGrid>
          <AppErrorsCard />
          <View style={{ gap: spacing.md }}>
            <SectionTitle>Directory sync</SectionTitle>
            <Card>
              {syncState?.syncedAt ? (
                <Facts parts={[`Last synced ${sydneyDateTime(syncState.syncedAt)}`, syncState.status]} />
              ) : (
                <Muted>Never synced.</Muted>
              )}
              <Btn
                title={syncing ? "Syncing…" : "Sync directory now"}
                loading={syncing}
                onPress={() => setSyncConfirm(true)}
              />
            </Card>
          </View>
        </CardGrid>
      )}
    </>
  );

  const adminTabs: PagerTab[] = ADMIN_TABS.map((tabDef) => ({
    key: tabDef.key,
    label: tabDef.label,
    render: () => renderTabContent(tabDef.key as AdminTab),
  }));

  return (
    <>
      <PagerScreen
        fullWidth
        header={{ title: "Admin", icon: "settings-outline" }}
        tabs={adminTabs}
        activeKey={activeTab}
        onActiveKeyChange={(key) => {
          setTab(key as AdminTab);
          setError(null);
        }}
        floating={
          <FloatingYearPicker
            year={selectedYear}
            years={years ?? [currentYear, currentYear + 1]}
            onSelect={onSelectYear}
            formatLabel={(y) => yearLabel(y, currentYear)}
          />
        }
      />
      <ConfirmDialog
        visible={deleteConfirm !== null}
        title={`Delete "${deleteConfirm?.name}"?`}
        message={deleteConfirm?.message}
        requireText={deleteConfirm?.name}
        onConfirm={() => deleteConfirm?.onConfirm()}
        onClose={() => setDeleteConfirm(null)}
      />
      <ConfirmDialog
        visible={removeProfileTarget !== null}
        title={`Delete "${removeProfileTarget?.name ?? removeProfileTarget?.email}"?`}
        message={`Their ${selectedYear} roles and assignments will be deleted and they'll move to "Leaving".`}
        requireText={removeProfileTarget?.name ?? removeProfileTarget?.email}
        onConfirm={() => {
          if (removeProfileTarget) {
            void run(() =>
              removeStaffProfile({
                email: removeProfileTarget.email,
                year: selectedYear,
              }),
            );
          }
        }}
        onClose={() => setRemoveProfileTarget(null)}
      />
      <ConfirmDialog
        visible={syncConfirm}
        title="Sync directory now?"
        message="Pulls Google Workspace users and photos into the people picker. Also runs weekly."
        destructive={false}
        confirmLabel="Sync now"
        onConfirm={() => {
          setSyncing(true);
          void run(() => requestSync({})).finally(() => setSyncing(false));
        }}
        onClose={() => setSyncConfirm(false)}
      />
      <StandInsLeftOnHoldDialog left={standInsLeft} nameOf={nameOf} onClose={() => setStandInsLeft(null)} />
      <Toast toast={toast} />
      <ConnectStaffRecordSheet
        staff={connecting}
        currentYear={currentYear}
        onClose={() => setConnecting(null)}
        onConnected={(summary) => setToast({ text: summary })}
      />
    </>
  );
}

const styles = StyleSheet.create({
  cardRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  // 44pt to tap around the 36pt chip; the margins keep the layout where it was.
  filterChipTarget: { alignSelf: "flex-start", paddingVertical: 4, marginVertical: -4 },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  filterChipText: { fontSize: 13.5, fontWeight: "600" },
  userActions: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  notSignedInPill: {
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  notSignedInText: {
    fontSize: 11,
    fontWeight: "700",
  },
  departmentMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: 2,
    flexWrap: "wrap",
  },
  signedInSummary: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
});
