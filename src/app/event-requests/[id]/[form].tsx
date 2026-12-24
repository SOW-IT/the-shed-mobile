import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ReactNode, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { api } from "../../../../convex/_generated/api";
import {
  answersProblem,
  formatAnswer,
  isFieldShown,
  normalizeAnswers,
  sydneyToday,
  type FormAnswers,
  type FormField,
} from "@shared/forms";
import {
  eventSize,
  financeProblem,
  isSubFormKind,
  riskProblem,
  SUB_FORM_LABELS,
  type SubFormKind,
} from "@shared/eventRequests";
import {
  answersFromDraft,
  draftFromAnswers,
  FormQuestions,
  type FormDraft,
} from "@/components/forms/FormQuestions";
import { CommentsButton } from "@/components/CommentThreadSheet";
import { EventCommentsSheet } from "@/components/events/EventCommentsSheet";
import { SubFormStatusPill } from "@/components/events/EventPills";
import { EVENT_REQUEST_ICON } from "@/components/events/eventRequestIcon";
import {
  financeDataFrom,
  financeDraftFrom,
  FinanceFormEditor,
  FinanceView,
  type FinanceDraft,
} from "@/components/events/FinanceForm";
import {
  riskDataFrom,
  riskDraftFrom,
  RiskFormEditor,
  RiskStandardLinks,
  RiskView,
  type RiskDraft,
} from "@/components/events/RiskForm";
import { LabelledField } from "@/components/events/LabelledField";
import { SignInPrompt } from "@/components/SignInPrompt";
import { subFormCardLine } from "@/lib/eventRequestText";
import {
  Btn,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  FadeInView,
  FooterAction,
  LoadingState,
  Muted,
  ReadableColumn,
  Row,
  runBusy,
  Screen,
  Sheet,
  type ToastState,
} from "@/components/ui";
import { spacing, typography, useAppTheme } from "@/theme";
import { backOr } from "@/lib/goBack";
import { useMinuteTick } from "@/hooks/useMinuteTick";
import { useRestartHold } from "@/hooks/useRestartHold";
import { DAY_MS, timeAgo } from "@shared/datetime";
import { andList } from "@shared/grievances";

const remindedToday = (nudgedAt: number | undefined) =>
  nudgedAt !== undefined && Date.now() - nudgedAt < DAY_MS;

// Chases whoever is filling in the form, once a day; says who last did.
const RemindButton = ({
  nudgedAt,
  nudgedByName,
  onPress,
}: {
  nudgedAt: number | undefined;
  nudgedByName: string | null;
  onPress: () => void;
}) => {
  useMinuteTick();
  const recent = remindedToday(nudgedAt);
  return (
    <Btn
      title={recent ? `Reminded ${timeAgo(nudgedAt!)}${nudgedByName ? ` by ${nudgedByName}` : ""}` : "Send reminder"}
      variant="tonal"
      icon="notifications-outline"
      disabled={recent}
      onPress={onPress}
    />
  );
};

type Drafts = { marketing?: FormDraft; risk?: RiskDraft; finance?: FinanceDraft };

const MarketingAnswers = ({
  fields,
  answers,
}: {
  fields: readonly FormField[];
  answers: FormAnswers;
}) => {
  const t = useAppTheme();
  const shown = fields.filter((f) => isFieldShown(f, answers));
  return (
    <Card>
      {shown.map((field) => (
        <View key={field.key} style={{ gap: 4 }}>
          <Text style={[typography.label, { color: t.muted }]}>{field.shortLabel}</Text>
          <Text selectable style={[typography.body, { color: t.text }]}>
            {formatAnswer(field, answers) ?? "—"}
          </Text>
        </View>
      ))}
    </Card>
  );
};

export default function EventSubFormScreen() {
  const t = useAppTheme();
  const router = useRouter();
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth();
  const { id, form: formParam, thread, reopen: reopenToken } = useLocalSearchParams<{
    id: string;
    form: string;
    thread?: string;
    reopen?: string;
  }>();
  const kind: SubFormKind | null = formParam && isSubFormKind(formParam) ? formParam : null;
  const data = useQuery(api.eventRequests.get, id && kind ? { id } : "skip");
  const forms = useQuery(api.eventRequestForm.fields, {});
  const eventId = data?.event._id;
  const unread =
    useQuery(api.eventRequestComments.unreadCounts, eventId ? { ids: [eventId] } : "skip") ?? {};
  const saveMarketing = useMutation(api.eventSubForms.saveMarketing);
  const saveRisk = useMutation(api.eventSubForms.saveRisk);
  const saveFinance = useMutation(api.eventSubForms.saveFinance);
  const approve = useMutation(api.eventSubForms.approve);
  const requestChanges = useMutation(api.eventSubForms.requestChanges);
  const reopen = useMutation(api.eventSubForms.reopen);
  const remind = useMutation(api.eventSubForms.remind);
  const markNotificationsRead = useMutation(api.notifications.markReadForEventRequest);

  const [drafts, setDrafts] = useState<Drafts>({});
  useRestartHold(Object.keys(drafts).length > 0);
  // When the version being edited was saved: a later one is someone else's.
  const editingFrom = useRef<number | undefined>(undefined);
  const [replacing, setReplacing] = useState<{ submit: boolean } | null>(null);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [openedThreadLink, setOpenedThreadLink] = useState<string | null>(null);
  const [askingChanges, setAskingChanges] = useState(false);
  const [confirmReopen, setConfirmReopen] = useState(false);
  const [confirmRemind, setConfirmRemind] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (eventId) void markNotificationsRead({ eventRequestId: eventId }).catch(() => {});
  }, [eventId, markNotificationsRead]);

  const threadLink = thread === "1" && eventId ? `${eventId}|${reopenToken ?? ""}` : null;
  useEffect(() => {
    if (threadLink && threadLink !== openedThreadLink) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- open from a deep link
      setCommentsOpen(true);
      setOpenedThreadLink(threadLink);
    }
  }, [threadLink, openedThreadLink]);

  const current = kind && data ? data.forms[kind] : null;
  const canFill = !!current?.can.fill;
  useEffect(() => {
    if (!kind || !current || !canFill || drafts[kind] || !forms) return;
    const seeded: Drafts =
      kind === "marketing"
        ? { marketing: draftFromAnswers(forms.marketing, current.answers ?? {}) }
        : kind === "risk"
          ? { risk: riskDraftFrom(current.risk) }
          : { finance: financeDraftFrom(current.finance) };
    editingFrom.current = current.updatedAt;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- seed the form once loaded
    setDrafts((d) => ({ ...d, ...seeded }));
  }, [kind, current, canFill, drafts, forms]);

  const goBack = () => backOr(router, id ? `/event-requests/${id}` : "/event-requests");

  if (!authLoading && !isAuthenticated) {
    return (
      <Screen title="Event form" onBack={goBack}>
        <SignInPrompt what="event form" />
      </Screen>
    );
  }
  if (!kind || data === null) {
    return (
      <Screen title="Event form" onBack={goBack}>
        <EmptyState
          icon={EVENT_REQUEST_ICON.outline}
          title="Form not found"
          message="It may have been removed, or it isn't one you can see."
        />
      </Screen>
    );
  }
  if (data === undefined || !forms || !current) {
    return (
      <Screen title={`${SUB_FORM_LABELS[kind]} form`} onBack={goBack}>
        <LoadingState />
      </Screen>
    );
  }

  const { event } = data;
  const label = SUB_FORM_LABELS[kind];
  const run = (action: () => Promise<unknown>, after?: () => void) =>
    runBusy(busy, setBusy, setError, action, after);

  const write = (
    submit: boolean,
    replace: boolean,
    action: (editedFrom: number | null | undefined) => Promise<number | null>
  ) =>
    void run(async () => {
      const savedAt = await action(replace ? undefined : (editingFrom.current ?? null));
      if (savedAt === null) return setReplacing({ submit });
      editingFrom.current = savedAt;
      if (submit) goBack();
      else setToast({ text: "Draft saved" });
    });

  const save = (submit: boolean, replace = false) => {
    if (kind === "marketing" && drafts.marketing) {
      const answers = normalizeAnswers(forms.marketing, answersFromDraft(forms.marketing, drafts.marketing));
      const problem = submit ? answersProblem(forms.marketing, answers, sydneyToday(), current.answers) : null;
      if (problem) return setError(problem);
      return write(submit, replace, (editedFrom) => saveMarketing({ id: event._id, answers, submit, editedFrom }));
    }
    if (kind === "risk" && drafts.risk) {
      const risk = riskDataFrom(drafts.risk);
      const problem = submit ? riskProblem(risk) : null;
      if (problem) return setError(problem);
      return write(submit, replace, (editedFrom) => saveRisk({ id: event._id, risk, submit, editedFrom }));
    }
    if (kind === "finance" && drafts.finance) {
      const finance = financeDataFrom(drafts.finance);
      const problem = submit ? financeProblem(finance) : null;
      if (problem) return setError(problem);
      return write(submit, replace, (editedFrom) => saveFinance({ id: event._id, finance, submit, editedFrom }));
    }
  };

  const change = (next: Drafts) => {
    setDrafts((d) => ({ ...d, ...next }));
    if (error) setError(null);
  };

  let body: ReactNode;
  if (canFill) {
    body =
      kind === "marketing" && drafts.marketing ? (
        <FormQuestions
          fields={forms.marketing}
          draft={drafts.marketing}
          onChange={(marketing) => change({ marketing })}
          departments={[]}
          minDate={sydneyToday()}
          size={eventSize(event.answers.registrationGoal as number | undefined)}
        />
      ) : kind === "risk" && drafts.risk ? (
        <RiskFormEditor draft={drafts.risk} onChange={(risk) => change({ risk })} />
      ) : kind === "finance" && drafts.finance ? (
        <FinanceFormEditor
          draft={drafts.finance}
          onChange={(finance) => change({ finance })}
          directorThreshold={data.directorThreshold}
        />
      ) : (
        <LoadingState />
      );
  } else {
    body =
      kind === "marketing" ? (
        <MarketingAnswers fields={forms.marketing} answers={current.answers ?? {}} />
      ) : kind === "risk" ? (
        <View style={{ gap: spacing.md }}>
          <RiskView data={current.risk ?? { noRisks: false, risks: [] }} imported={!!event.legacyKey} />
          <RiskStandardLinks />
        </View>
      ) : (
        <FinanceView data={current.finance ?? { income: [], expenses: [] }} />
      );
  }

  const unreadCount = unread[event._id]?.[kind] ?? 0;
  const statusLine = subFormCardLine(kind, current, {
    imported: !!event.legacyKey,
    canFill,
    canDecide: current.can.decide,
  });

  return (
    <>
      <Screen
        title={`${label} form`}
        subtitle={event.name}
        onBack={goBack}
        toast={toast}
        footer={
          canFill ? (
            <FooterAction
              title={busy ? "Saving…" : "Submit for Approval"}
              disabled={busy}
              note={error}
              onPress={() => save(true)}
              cancel={{ title: "Save draft", onPress: () => save(false), disabled: busy }}
              avoidKeyboard={false}
            />
          ) : undefined
        }
      >
        <ReadableColumn>
          <View style={{ gap: spacing.md }}>
            <FadeInView>
              <Card>
                <SubFormStatusPill status={current.status} />
                {current.status === "CHANGES_REQUESTED" ? (
                  <Text selectable style={[typography.body, { color: t.danger }]}>
                    {statusLine}
                  </Text>
                ) : statusLine ? (
                  <Muted>{statusLine}</Muted>
                ) : null}
                {canFill ? null : <ErrorBanner message={error} />}
                <Row>
                  {current.can.decide ? (
                    <>
                      <Btn
                        title="Approve"
                        variant="success"
                        icon="checkmark"
                        loading={busy}
                        onPress={() => void run(() => approve({ id: event._id, form: kind }))}
                      />
                      <Btn
                        title="Request changes"
                        variant="danger"
                        onPress={() => {
                          setReason("");
                          setAskingChanges(true);
                        }}
                      />
                    </>
                  ) : null}
                  <CommentsButton unread={unreadCount} onPress={() => setCommentsOpen(true)} />
                  {current.can.reopen ? (
                    <Btn title="Reopen to change" variant="ghost" onPress={() => setConfirmReopen(true)} />
                  ) : null}
                  {current.can.remind ? (
                    <RemindButton
                      nudgedAt={current.nudgedAt}
                      nudgedByName={current.nudgedByName}
                      onPress={() => setConfirmRemind(true)}
                    />
                  ) : null}
                </Row>
              </Card>
            </FadeInView>
            {body}
          </View>
        </ReadableColumn>
      </Screen>

      <EventCommentsSheet
        id={event._id}
        form={kind}
        canPost={current.can.comment}
        visible={commentsOpen}
        onClose={() => setCommentsOpen(false)}
      />

      <Sheet
        visible={askingChanges}
        onClose={() => setAskingChanges(false)}
        title="Request changes"
        footer={
          <View style={{ gap: spacing.sm }}>
            <Btn
              title="Request changes"
              variant="danger"
              loading={busy}
              disabled={reason.trim() === ""}
              onPress={() =>
                void run(
                  () => requestChanges({ id: event._id, form: kind, reason }),
                  () => setAskingChanges(false)
                )
              }
            />
            <Btn title="Back" variant="ghost" onPress={() => setAskingChanges(false)} />
          </View>
        }
      >
        <Muted>The requester will be told what to change, and can submit the form again.</Muted>
        <LabelledField
          label="What needs to change?"
          required
          value={reason}
          onChangeText={setReason}
          multiline
        />
        <ErrorBanner message={error} />
      </Sheet>

      <ConfirmDialog
        visible={replacing !== null}
        title="Replace their changes?"
        message="Someone else saved this form while you had it open. Saving yours replaces what they wrote."
        confirmLabel="Save mine"
        cancelLabel="Keep editing"
        onConfirm={() => save(replacing?.submit ?? false, true)}
        onClose={() => setReplacing(null)}
      />

      <ConfirmDialog
        visible={confirmReopen}
        title={`Reopen the ${label} form?`}
        message="It goes back to being filled in, and will need approving again. The event won't count as approved until it is."
        confirmLabel="Reopen form"
        cancelLabel="Keep it"
        onConfirm={() => void run(() => reopen({ id: event._id, form: kind }))}
        onClose={() => setConfirmReopen(false)}
      />

      <ConfirmDialog
        visible={confirmRemind}
        title="Send a reminder?"
        message={`${andList(current.nudgeNames)} ${current.nudgeNames.length === 1 ? "gets" : "get"} a push and an email asking them to ${
          current.status === "CHANGES_REQUESTED" ? "make the changes and resubmit" : "fill in and submit"
        } the ${label} form. Once a day.`}
        confirmLabel="Send reminder"
        destructive={false}
        onConfirm={() =>
          void run(
            () => remind({ id: event._id, form: kind }),
            () => setToast({ text: "Reminder sent" })
          )
        }
        onClose={() => setConfirmRemind(false)}
      />
    </>
  );
}
