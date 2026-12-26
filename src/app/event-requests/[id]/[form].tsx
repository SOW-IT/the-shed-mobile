import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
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
  normalizeFinance,
  normalizeRisk,
  riskProblem,
  SUB_FORM_LABELS,
  type FinanceData,
  type RiskData,
  type SubFormKind,
} from "@shared/eventRequests";
import { answersFromDraft, draftFromAnswers, type FormDraft } from "@/components/forms/formDraft";
import { FormQuestions } from "@/components/forms/FormQuestions";
import { CommentsButton } from "@/components/CommentThreadSheet";
import { EventCommentsSheet } from "@/components/events/EventCommentsSheet";
import { SubFormStatusPill } from "@/components/events/EventPills";
import { EVENT_REQUEST_ICON } from "@/components/events/eventRequestIcon";
import {
  financeDataFrom,
  financeDraftFrom,
  riskDataFrom,
  riskDraftFrom,
  type FinanceDraft,
  type RiskDraft,
} from "@/components/events/eventFormDrafts";
import { FinanceFormEditor, FinanceView } from "@/components/events/FinanceForm";
import { RiskFormEditor, RiskStandardLinks, RiskView } from "@/components/events/RiskForm";
import {
  mergeFinance,
  mergeMarketing,
  mergeRisk,
  receiveSaved,
  type Clash,
  type OpenForm,
} from "@/components/events/keepFormEdits";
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
  isUnsaved,
  LoadingState,
  Muted,
  ReadableColumn,
  Row,
  runBusy,
  Screen,
  Sheet,
  SheetCloseBtn,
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

type OpenForms = {
  marketing?: OpenForm<FormDraft, FormAnswers>;
  risk?: OpenForm<RiskDraft, RiskData>;
  finance?: OpenForm<FinanceDraft, FinanceData>;
};

const NO_RISK_FORM: RiskData = { noRisks: false, risks: [] };
const NO_FINANCE_FORM: FinanceData = { income: [], expenses: [] };

const ClashCard = ({ clashes }: { clashes: Clash[] }) => {
  const t = useAppTheme();
  return (
    <Card style={{ backgroundColor: t.warningSoft }}>
      <Text style={[typography.headline, { color: t.text }]}>Someone else changed these too</Text>
      {clashes.map(({ label, note }) => (
        <View key={label} style={{ gap: 4 }}>
          <Text style={[typography.label, { color: t.text }]}>{label}</Text>
          <Text selectable style={[typography.body, { color: t.text }]}>
            {note}
          </Text>
        </View>
      ))}
    </Card>
  );
};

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

  const [open, setOpen] = useState<OpenForms>({});
  useRestartHold(Object.keys(open).length > 0);
  // The save on its way, so its arrival isn't taken for someone else's.
  const sent = useRef<unknown>(undefined);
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
  // Before the screen shows, so nothing typed can go into the form as it was and put their answers back.
  useLayoutEffect(() => {
    if (!kind || !current || !canFill || !forms) return;
    const savedAt = current.updatedAt ?? null;
    if (open[kind]?.savedAt === savedAt) return;
    const mine = sent.current;
    sent.current = undefined;
    setOpen((o) =>
      kind === "marketing"
        ? {
            ...o,
            marketing: receiveSaved(
              o.marketing,
              current.answers ?? {},
              savedAt,
              mine,
              (saved) => draftFromAnswers(forms.marketing, saved),
              (draft, saved, latest) => mergeMarketing(forms.marketing, draft, saved, latest)
            ),
          }
        : kind === "risk"
          ? { ...o, risk: receiveSaved(o.risk, current.risk ?? NO_RISK_FORM, savedAt, mine, riskDraftFrom, mergeRisk) }
          : {
              ...o,
              finance: receiveSaved(
                o.finance,
                current.finance ?? NO_FINANCE_FORM,
                savedAt,
                mine,
                financeDraftFrom,
                mergeFinance
              ),
            }
    );
  }, [kind, current, canFill, open, forms]);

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
  // An error stays where it happened: opening or closing a sheet clears it.
  const showAskingChanges = (open: boolean) => {
    setError(null);
    setAskingChanges(open);
  };

  const clashes = open[kind]?.clashes ?? [];
  // A server from before `editedFrom` refuses it, and answers null to every save.
  const checked = data.checksEditedFrom;
  const write = (submit: boolean, data: unknown, action: () => Promise<number | null>) =>
    void run(async () => {
      sent.current = data;
      const savedAt = await action().catch((e: unknown) => {
        sent.current = undefined;
        throw e;
      });
      if (checked && savedAt === null) {
        sent.current = undefined;
        return setError("Someone else saved this form just now. Their changes are in it with yours: check it, then save again.");
      }
      if (submit) goBack();
      else setToast({ text: "Draft saved" });
    });

  const save = (submit: boolean, replace = false) => {
    const ask = !replace && clashes.length > 0;
    if (kind === "marketing" && open.marketing) {
      const { draft, savedAt: editedFrom } = open.marketing;
      const answers = normalizeAnswers(forms.marketing, answersFromDraft(forms.marketing, draft));
      const problem = submit ? answersProblem(forms.marketing, answers, sydneyToday(), current.answers) : null;
      if (problem) return setError(problem);
      if (ask) return setReplacing({ submit });
      return write(submit, answers, () => saveMarketing({ id: event._id, answers, submit, ...(checked ? { editedFrom } : {}) }));
    }
    if (kind === "risk" && open.risk) {
      const { draft, savedAt: editedFrom } = open.risk;
      const risk = riskDataFrom(draft);
      const problem = submit ? riskProblem(risk) : null;
      if (problem) return setError(problem);
      if (ask) return setReplacing({ submit });
      return write(submit, normalizeRisk(risk), () => saveRisk({ id: event._id, risk, submit, ...(checked ? { editedFrom } : {}) }));
    }
    if (kind === "finance" && open.finance) {
      const { draft, savedAt: editedFrom } = open.finance;
      const finance = financeDataFrom(draft);
      const problem = submit ? financeProblem(finance) : null;
      if (problem) return setError(problem);
      if (ask) return setReplacing({ submit });
      return write(submit, normalizeFinance(finance), () => saveFinance({ id: event._id, finance, submit, ...(checked ? { editedFrom } : {}) }));
    }
  };

  const typed = <Form extends { draft: unknown }>(form: Form | undefined, draft: Form["draft"]) =>
    form && { ...form, draft };
  const change = (next: (forms: OpenForms) => OpenForms) => {
    setOpen(next);
    if (error) setError(null);
  };

  let body: ReactNode;
  if (canFill) {
    body =
      kind === "marketing" && open.marketing ? (
        <FormQuestions
          fields={forms.marketing}
          draft={open.marketing.draft}
          onChange={(draft) => change((o) => ({ ...o, marketing: typed(o.marketing, draft) }))}
          departments={[]}
          minDate={sydneyToday()}
          size={eventSize(event.answers.registrationGoal as number | undefined)}
        />
      ) : kind === "risk" && open.risk ? (
        <RiskFormEditor draft={open.risk.draft} onChange={(draft) => change((o) => ({ ...o, risk: typed(o.risk, draft) }))} />
      ) : kind === "finance" && open.finance ? (
        <FinanceFormEditor
          draft={open.finance.draft}
          onChange={(draft) => change((o) => ({ ...o, finance: typed(o.finance, draft) }))}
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
                {canFill ? null : <ErrorBanner message={askingChanges ? null : error} />}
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
                          showAskingChanges(true);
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
            {canFill && clashes.length > 0 ? <ClashCard clashes={clashes} /> : null}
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
        onClose={() => showAskingChanges(false)}
        title="Request changes"
        unsaved={!busy && isUnsaved(reason, "")}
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
                  () => showAskingChanges(false)
                )
              }
            />
            <SheetCloseBtn title="Back" />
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
        title="Save your version?"
        message={`Someone else also changed ${andList(clashes.map((clash) => clash.label))} while you had this open. Saving keeps what your form shows now.`}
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
