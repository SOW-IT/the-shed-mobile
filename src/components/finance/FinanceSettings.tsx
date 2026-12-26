import { useQuery } from "convex/react";
import { useRef, useState } from "react";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { api } from "@convex/_generated/api";
import { DIRECTOR_APPROVAL_THRESHOLD } from "@shared/flow";
import { EVENT_DIRECTOR_APPROVAL_THRESHOLD } from "@shared/eventRequests";
import { StepTimingCard } from "@/components/admin/StepTimingCard";
import {
  Btn,
  Card,
  ConfirmDialog,
  currencyText,
  EmptyState,
  ErrorBanner,
  errorMessage,
  Field,
  IconButton,
  Muted,
  LoadingState,
  Row,
  SectionTitle,
  Segmented,
  Select,
  Txt,
} from "@/components/ui";
import { useAdminMutations } from "@/hooks/useAdminMutations";
import { spacing, useAppTheme } from "@/theme";

const useFinanceSettingsAccess = (year: number | undefined) =>
  useQuery(api.admin.financeSettingsRole, year === undefined ? "skip" : { year });

const useRun = () => {
  const [error, setError] = useState<string | null>(null);
  // Counts clears, so an action started before one can't bring its error back.
  const clears = useRef(0);
  const run = async (action: () => Promise<unknown>) => {
    const startedAt = clears.current;
    setError(null);
    try {
      await action();
      return true;
    } catch (e) {
      if (clears.current === startedAt) setError(errorMessage(e));
      return false;
    }
  };
  const clear = () => {
    clears.current += 1;
    setError(null);
  };
  return { error, run, clear };
};

const YearPicker = ({
  currentYear,
  year,
  onChange,
}: {
  currentYear: number;
  year: number;
  onChange: (year: number) => void;
}) => (
  <Segmented
    segments={[
      { key: String(currentYear), label: `${currentYear}` },
      { key: String(currentYear + 1), label: `${currentYear + 1}` },
    ]}
    active={String(year)}
    onChange={(key) => onChange(Number(key))}
  />
);

const ThresholdCard = ({
  title,
  year,
  explanation,
  configured,
  standard,
  editable,
  buttonTitle,
  onSave,
}: {
  title: string;
  year: number;
  explanation: string;
  configured: number | null;
  standard: number;
  editable: boolean;
  buttonTitle: string;
  onSave: (amount: number) => Promise<boolean>;
}) => {
  const [input, setInput] = useState<string | null>(null);
  const value = input ?? String(configured ?? standard);
  const amount = Number(value);
  const unchanged = amount === (configured ?? standard) || value.trim() === "";
  return (
    <View style={{ gap: spacing.md }}>
      <SectionTitle chip={year}>{title}</SectionTitle>
      <Card>
        <Muted>
          {explanation}
          {configured == null ? " This is the default." : ""}
        </Muted>
        {editable ? (
          <>
            <Field
              label="Threshold ($)"
              value={value}
              onChangeText={(text) => setInput(currencyText(text))}
              keyboardType="decimal-pad"
            />
            <Btn
              title={buttonTitle}
              disabled={!(amount > 0) || unchanged}
              onPress={() => void onSave(amount).then((ok) => ok && setInput(null))}
            />
          </>
        ) : (
          <Muted>Threshold: ${(configured ?? standard).toLocaleString("en-AU")}</Muted>
        )}
      </Card>
    </View>
  );
};

/** `openYear`: the year to start on, if it's one the picker has. */
export const FinanceSettingsPanel = ({ currentYear, openYear }: { currentYear: number; openYear?: number }) => {
  const t = useAppTheme();
  const [year, setYear] = useState(openYear === currentYear + 1 ? openYear : currentYear);
  const access = useFinanceSettingsAccess(year);
  const otherYear = useFinanceSettingsAccess(year === currentYear ? currentYear + 1 : currentYear);
  const canView = access?.canView === true;
  const editable = access?.canEdit === true;
  const adminsSetStandInFor = access?.adminsSetStandInFor;
  const structure = useQuery(api.directory.yearStructure, canView ? { year } : "skip");
  const financeMembers = useQuery(api.admin.financeMembers, canView ? { year } : "skip");
  const people = useQuery(api.admin.people, canView ? { year } : "skip");
  const delegations = useQuery(api.admin.listDelegations, canView ? { year } : "skip");
  const {
    setBudgetManager,
    setDirectorThreshold,
    setEventDirectorThreshold,
    addDelegation,
    removeDelegation,
  } = useAdminMutations();
  const { error, run } = useRun();
  // Its own, shown in its card: the one at the top is off screen from there.
  const { error: delegationError, run: runDelegation, clear: clearDelegationError } = useRun();
  const [budgetManagerEmail, setBudgetManagerEmail] = useState<string | null>(null);
  const [delegationFrom, setDelegationFrom] = useState("");
  const [delegationTo, setDelegationTo] = useState("");
  const [removing, setRemoving] = useState<NonNullable<typeof delegations>[number] | null>(null);
  const changeYear = (next: number) => {
    setYear(next);
    setBudgetManagerEmail(null);
    setDelegationFrom("");
    setDelegationTo("");
    clearDelegationError();
  };
  if (access === undefined) return <LoadingState />;
  const yearPicker = <YearPicker currentYear={currentYear} year={year} onChange={changeYear} />;
  if (!canView) {
    return (
      <View style={{ gap: spacing.lg }}>
        {otherYear?.canView ? yearPicker : null}
        <EmptyState
          icon="lock-closed-outline"
          title="Only the finance team and admins can see the finance settings"
        />
      </View>
    );
  }
  if (structure === undefined) {
    return (
      <View style={{ gap: spacing.lg }}>
        {yearPicker}
        <LoadingState />
      </View>
    );
  }
  const budgetManagerValue = budgetManagerEmail ?? structure?.budgetManagerEmail ?? "";
  const financeOptions = (financeMembers ?? []).map((person) => ({
    label: person.name ?? person.email,
    value: person.email,
  }));
  const personOptions = (people ?? []).map((person) => ({
    label: person.name ?? person.email,
    value: person.email,
  }));
  const nameByEmail = new Map((people ?? []).map((p) => [p.email, p.name]));
  const nameOf = (email: string) => nameByEmail.get(email) ?? email;
  return (
    <View style={{ gap: spacing.lg, paddingBottom: spacing.xl }}>
      {yearPicker}
      {editable ? null : <Muted>Only the Finance Head and admins can change these.</Muted>}
      <ErrorBanner message={error} />
      <View style={{ gap: spacing.md }}>
        <SectionTitle chip={year}>Budget Manager</SectionTitle>
        <Card>
          <Select
            label="Budget Manager"
            value={editable ? budgetManagerValue : structure?.budgetManagerEmail ?? ""}
            options={financeOptions}
            onSelect={editable ? setBudgetManagerEmail : () => {}}
            disabled={!editable}
            placeholder={editable ? "Choose a finance team member…" : "Not set"}
          />
          {editable ? (
            <Btn
              title="Set Budget Manager"
              disabled={
                !budgetManagerValue || budgetManagerValue === (structure?.budgetManagerEmail ?? "")
              }
              onPress={() =>
                void run(() => setBudgetManager({ year, email: budgetManagerValue })).then(
                  (ok) => ok && setBudgetManagerEmail(null)
                )
              }
            />
          ) : null}
        </Card>
      </View>
      <ThresholdCard
        key={`director-${year}`}
        title="Reimbursement Director threshold"
        year={year}
        explanation="Reimbursements at or above this also need the Director's approval. Applies to new requests only."
        configured={structure?.directorApprovalThreshold ?? null}
        standard={DIRECTOR_APPROVAL_THRESHOLD}
        editable={editable}
        buttonTitle="Set threshold"
        onSave={(amount) => run(() => setDirectorThreshold({ year, amount }))}
      />
      <ThresholdCard
        key={`event-${year}`}
        title="Event Director threshold"
        year={year}
        explanation="Finance forms with expenses over this also need the Director's approval, before the Finance Head's. Applies to new forms only."
        configured={structure?.eventDirectorApprovalThreshold ?? null}
        standard={EVENT_DIRECTOR_APPROVAL_THRESHOLD}
        editable={editable}
        buttonTitle="Set event threshold"
        onSave={(amount) => run(() => setEventDirectorThreshold({ year, amount }))}
      />
      <View style={{ gap: spacing.md }}>
        <SectionTitle chip={year}>Approver delegation</SectionTitle>
        <Card>
          <ErrorBanner message={delegationError} />
          <Muted>A delegate can approve, decline and pay for their approver this staff year.</Muted>
          {(delegations ?? []).length === 0 ? <Muted>No delegations set.</Muted> : null}
          {(delegations ?? []).map((d) => (
            <Row key={d.id}>
              <View style={{ flexGrow: 1, flexShrink: 1 }}>
                <Txt>{`${nameOf(d.fromEmail)}  →  ${nameOf(d.toEmail)}`}</Txt>
                {d.awaitingAdmin ? <Muted>On hold until an admin confirms it.</Muted> : null}
              </View>
              {d.awaitingAdmin && editable && d.fromEmail !== adminsSetStandInFor ? (
                <Btn
                  title="Confirm"
                  variant="tonal"
                  onPress={() =>
                    void runDelegation(() => addDelegation({ year, fromEmail: d.fromEmail, toEmail: d.toEmail, confirming: d.id }))
                  }
                />
              ) : null}
              {editable && d.fromEmail !== adminsSetStandInFor ? (
                <IconButton
                  name="close"
                  size={32}
                  color={t.danger}
                  accessibilityLabel="Remove delegation"
                  onPress={() => setRemoving(d)}
                />
              ) : null}
            </Row>
          ))}
          {editable ? (
            <>
              {adminsSetStandInFor ? <Muted>Only admins set the Director&apos;s stand-in.</Muted> : null}
              <Select
                label="Approver (being covered)"
                value={delegationFrom}
                options={personOptions.filter((person) => person.value !== adminsSetStandInFor)}
                onSelect={setDelegationFrom}
                placeholder="Choose the approver…"
              />
              <Select
                label="Delegate (acting on their behalf)"
                value={delegationTo}
                options={personOptions}
                onSelect={setDelegationTo}
                placeholder="Choose the stand-in…"
              />
              <Btn
                title="Add delegation"
                disabled={!delegationFrom || !delegationTo || delegationFrom === delegationTo}
                onPress={() =>
                  void runDelegation(() =>
                    addDelegation({ year, fromEmail: delegationFrom, toEmail: delegationTo })
                  ).then((ok) => {
                    if (ok) {
                      setDelegationFrom("");
                      setDelegationTo("");
                    }
                  })
                }
              />
            </>
          ) : null}
        </Card>
      </View>
      <StepTimingCard year={year} />
      <ConfirmDialog
        visible={removing !== null}
        title="Remove delegation?"
        message={
          removing
            ? `${nameOf(removing.fromEmail)} → ${nameOf(removing.toEmail)}: the delegate can no longer act for the approver in ${year}.`
            : undefined
        }
        confirmLabel="Remove delegation"
        onConfirm={() => {
          // The one that was shown: if it has changed since, the admin is told and decides again.
          if (removing) void runDelegation(() => removeDelegation({ id: removing.id }));
        }}
        onClose={() => setRemoving(null)}
      />
    </View>
  );
};

/** `nextYearOnly` is for a screen everyone opens: only someone who can see next year's and not this year's gets it. */
export const FinanceSettingsButton = ({ year, nextYearOnly = false }: { year: number; nextYearOnly?: boolean }) => {
  const router = useRouter();
  const access = useFinanceSettingsAccess(year);
  // Next year's Finance Head may only see next year's.
  const nextYear = useFinanceSettingsAccess(access?.canView === false ? year + 1 : undefined);
  if (!nextYear?.canView && (nextYearOnly || !access?.canView)) return null;
  return (
    <Row>
      <Btn
        title="Finance settings"
        variant="tonal"
        icon="settings-outline"
        onPress={() => router.push("/finance-settings")}
      />
    </Row>
  );
};
