import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "../../../convex/_generated/api";
import { sydneyToday } from "@shared/forms";
import {
  ABSENCE_PAST_DAYS,
  addDays,
  MAX_DECISION_NOTE,
  TWIG_ABSENCE_STATUS_LABELS,
  type TwigAbsenceStatus,
} from "@shared/twigAbsence";
import { GroupedList, type StatusGroup } from "@/components/GroupedList";
import { RequestAbsenceSheet } from "@/components/attendance/RequestAbsenceSheet";
import {
  Btn,
  ConfirmDialog,
  ErrorBanner,
  errorMessage,
  Field,
  IconButton,
  isUnsaved,
  Muted,
  Segmented,
  Sheet,
  Txt,
} from "@/components/ui";
import { GuideSheet } from "@/components/ui/GuideSheet";
import { StatusPill, type Tone } from "@/components/ui/StatusPill";
import { Facts } from "@/components/ui/primitives";
import { radius, spacing, typography, useAppTheme } from "@/theme";

type AbsenceRow = NonNullable<FunctionReturnType<typeof api.twigAbsences.mine>>[number];

const TONES: Record<TwigAbsenceStatus, Tone> = { PENDING: "waiting", APPROVED: "done", DECLINED: "problem" };

const MINE_GROUPS: StatusGroup<TwigAbsenceStatus>[] = [
  { title: "Waiting for HR", statuses: ["PENDING"] },
  { title: "Approved", statuses: ["APPROVED"] },
  { title: "Declined", statuses: ["DECLINED"] },
];

const REVIEW_GROUPS: StatusGroup<TwigAbsenceStatus>[] = [
  { title: "To decide", statuses: ["PENDING"] },
  { title: "Approved", statuses: ["APPROVED"] },
  { title: "Declined", statuses: ["DECLINED"] },
];

const AbsenceStatusPill = ({ status }: { status: TwigAbsenceStatus }) => (
  <StatusPill label={TWIG_ABSENCE_STATUS_LABELS[status]} tone={TONES[status]} />
);

const twigLine = (row: AbsenceRow) => row.twigName ?? "No TWIG event on the calendar yet";

// What a leader reads under a decided request of their own: only a declined
// request that is still the newest for its day, within the form's 60 days,
// can be asked about again (the server's rule, convex/twigAbsences.ts submit).
const leaderDecidedLine = (row: AbsenceRow) => {
  if (row.replaced) return "You asked again for this day. The newer request is the one that counts.";
  if (row.status === "DECLINED" && row.day >= addDays(sydneyToday(), -ABSENCE_PAST_DAYS)) {
    return "HR's decision is final. Not happy with it? Request absence again for this day with a different reason.";
  }
  return "HR's decision is final.";
};

// The request a repeat replaced, so HR decides with what came before in view.
const EarlierRequest = ({ earlier }: { earlier: NonNullable<AbsenceRow["earlier"]> }) => {
  const t = useAppTheme();
  const decided = TWIG_ABSENCE_STATUS_LABELS[earlier.status];
  return (
    <View style={[styles.earlier, { borderColor: t.faint }]}>
      <Muted>{earlier.decidedByName ? `Asked before: ${decided} by ${earlier.decidedByName}` : `Asked before: ${decided}`}</Muted>
      <Txt>{earlier.reason}</Txt>
      {earlier.note ? <Muted>{`Note: ${earlier.note}`}</Muted> : null}
    </View>
  );
};

const AbsenceListRow = ({ row, forHr, onPress }: { row: AbsenceRow; forHr: boolean; onPress: () => void }) => {
  const t = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${forHr ? `${row.requesterName}, ` : ""}TWIG on ${row.dayLabel}, ${TWIG_ABSENCE_STATUS_LABELS[row.status]}`}
      style={({ pressed }) => [styles.row, t.surfaceEdge, { backgroundColor: t.card }, pressed && { opacity: 0.7 }]}
    >
      <View style={{ flex: 1, gap: 4 }}>
        <Text numberOfLines={1} style={[typography.headline, { color: t.text }]}>
          {forHr ? row.requesterName : row.dayLabel}
        </Text>
        <Facts parts={[forHr ? row.dayLabel : null, twigLine(row), row.replaced ? "Asked again" : null]} numberOfLines={1} />
        <Text numberOfLines={2} style={[typography.body, { color: t.muted }]}>
          {row.reason}
        </Text>
        <View style={styles.footer}>
          <AbsenceStatusPill status={row.status} />
        </View>
      </View>
      <Ionicons name="chevron-forward" size={18} color={t.faint} />
    </Pressable>
  );
};

// Keyed by its request in the list below, so a sheet's note, error and busy
// state belong to that request alone. onClose names the request, so a
// decision that finishes after HR moved on to another request leaves that
// one's sheet open.
const AbsenceSheet = ({
  row,
  forHr,
  onClose,
}: {
  row: AbsenceRow | null;
  forHr: boolean;
  onClose: (id: AbsenceRow["_id"] | undefined) => void;
}) => {
  const decide = useMutation(api.twigAbsences.decide);
  const withdraw = useMutation(api.twigAbsences.withdraw);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const close = () => {
    setNote("");
    setError(null);
    onClose(row?._id);
  };
  const run = async (action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      close();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  if (!row) return null;
  return (
    <Sheet visible={row !== null} onClose={close} title="TWIG absence" unsaved={!busy && isUnsaved(note, "")}>
      <View style={{ gap: spacing.md }}>
        <View style={{ gap: 4 }}>
          <Txt style={typography.headline}>{row.dayLabel}</Txt>
          <Facts parts={[twigLine(row), forHr ? row.requesterName : null]} />
          <View style={styles.footer}>
            <AbsenceStatusPill status={row.status} />
          </View>
        </View>
        <View style={{ gap: 4 }}>
          <Muted>Reason (only you and HR see it)</Muted>
          <Txt>{row.reason}</Txt>
        </View>
        {row.earlier ? <EarlierRequest earlier={row.earlier} /> : null}
        {row.decidedByName ? (
          <View style={{ gap: 4 }}>
            <Muted>{`${TWIG_ABSENCE_STATUS_LABELS[row.status]} by ${row.decidedByName}`}</Muted>
            {row.note ? <Txt>{row.note}</Txt> : null}
          </View>
        ) : null}
        {forHr && row.status === "PENDING" ? (
          <>
            <Field
              label="Note to them (optional)"
              value={note}
              onChangeText={setNote}
              autoCapitalize="sentences"
              multiline
              maxLength={MAX_DECISION_NOTE}
            />
            <ErrorBanner message={error} />
            <View style={styles.buttons}>
              <Btn
                title="Decline"
                variant="danger"
                icon="close-outline"
                disabled={busy}
                onPress={() => void run(() => decide({ id: row._id, approve: false, note }))}
              />
              <Btn
                title="Approve"
                variant="success"
                icon="checkmark-outline"
                disabled={busy}
                onPress={() => void run(() => decide({ id: row._id, approve: true, note }))}
              />
            </View>
          </>
        ) : forHr ? (
          <Muted>
            {row.replaced
              ? "They asked again for this day. Decide the newer request."
              : "This decision is final. If they ask again after a decline, the new request comes here to be decided."}
          </Muted>
        ) : row.status === "PENDING" ? (
          <>
            <ErrorBanner message={error} />
            <Btn title="Withdraw request" variant="ghost" icon="trash-outline" onPress={() => setConfirmWithdraw(true)} />
          </>
        ) : (
          <Muted>{leaderDecidedLine(row)}</Muted>
        )}
      </View>
      {/* Inside the sheet, so iOS can present it over the sheet. */}
      <ConfirmDialog
        visible={confirmWithdraw}
        title="Withdraw this request?"
        message="HR won't see it any more."
        confirmLabel="Withdraw"
        onConfirm={() => void run(() => withdraw({ id: row._id }))}
        onClose={() => setConfirmWithdraw(false)}
      />
    </Sheet>
  );
};

// What happens to a request, behind the info icon next to Request absence.
// The rules: shared/twigAbsence.ts (isFlaggedTwigDay, twigAttendance).
const PROCESS_STEPS = [
  {
    icon: "send-outline" as const,
    title: "1. You send a request",
    detail: `Pick the TWIG or the day, and say why. Ask before it, or up to ${ABSENCE_PAST_DAYS} days after if you were sick on the day. Only you and HR see the reason, and you can withdraw it until it's decided.`,
  },
  {
    icon: "people-outline" as const,
    title: "2. HR approves or declines it",
    detail:
      "The Human Resources division decides, and its decision is final. You get a notification and an email either way. If it's declined, you can ask again with a different reason, and HR decides the new request.",
  },
  {
    icon: "flag-outline" as const,
    title: "3. Missing a TWIG without approval",
    detail:
      "From 1 January 2027, a TWIG you miss without an approved request is flagged in Insights. A declined request, or one still waiting when the TWIG ends, counts as no request.",
  },
];

// What the pop-up opens on: a leader's own requests, or for an HR member who
// isn't a campus leader (or arrived from a notification) the ones to decide.
export type AbsencesStart = "mine" | "review" | "new";

// TWIG absences in a pop-up over Attendance: your requests, Request absence
// (the form, in a second pop-up) and the process behind the info icon. HR
// members decide requests here too. Keyed per opening, so it starts afresh,
// and it reads nothing while closed.
const AbsencesSheetBody = ({
  visible,
  start,
  onClose,
}: {
  visible: boolean;
  start: AbsencesStart;
  onClose: () => void;
}) => {
  const viewer = useQuery(api.twigAbsences.viewer, visible ? {} : "skip");
  const canRequest = !!viewer?.canRequest;
  const isHr = !!viewer?.isHr;
  const [picked, setPicked] = useState<string>(start === "review" ? "review" : "mine");
  const view = isHr && (picked === "review" || !canRequest) ? "review" : "mine";
  // Which opening of the form is showing (null: none), and how many there
  // have been.
  const [formOpening, setFormOpening] = useState<number | null>(null);
  const [formOpenings, setFormOpenings] = useState(0);
  const openForm = () => {
    setFormOpenings(formOpenings + 1);
    setFormOpening(formOpenings + 1);
  };
  // The old form link (start "new") opens the form once this pop-up is
  // presented: iOS drops a modal asked for while the one under it is still
  // presenting.
  const onShow = () => {
    if (start === "new" && formOpenings === 0) openForm();
  };
  const formOpeningRef = useRef(formOpening);
  useEffect(() => {
    formOpeningRef.current = formOpening;
  }, [formOpening]);
  const [processOpen, setProcessOpen] = useState(false);
  const mine = useQuery(api.twigAbsences.mine, visible && viewer && view === "mine" ? {} : "skip");
  const [staffYear, setStaffYear] = useState<number | null>(null);
  const review = useQuery(
    api.twigAbsences.toReview,
    visible && isHr && view === "review" ? (staffYear === null ? {} : { staffYear }) : "skip"
  );
  const [open, setOpen] = useState<AbsenceRow | null>(null);
  const forHr = view === "review";
  const rows = forHr ? review?.rows : mine;
  const live = open ? (rows ?? []).find((r) => r._id === open._id) ?? null : null;
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      onShow={onShow}
      title="TWIG absences"
      footer={
        <View style={styles.sheetFooter}>
          {canRequest ? (
            <View style={{ flex: 1 }}>
              <Btn title="Request absence" icon="add" onPress={openForm} />
            </View>
          ) : (
            <View style={{ flex: 1 }} />
          )}
          <IconButton
            name="information-circle-outline"
            size={44}
            onPress={() => setProcessOpen(true)}
            accessibilityLabel="How absence requests work"
          />
        </View>
      }
    >
      <View style={{ gap: spacing.sm }}>
        {isHr && canRequest ? (
          <Segmented
            segments={[
              { key: "mine", label: "Mine" },
              { key: "review", label: "To review", badge: viewer?.waiting || undefined },
            ]}
            active={view}
            onChange={setPicked}
          />
        ) : null}
        <GroupedList
          rows={viewer === undefined ? undefined : viewer === null ? null : rows}
          groups={forHr ? REVIEW_GROUPS : MINE_GROUPS}
          icon="calendar-clear-outline"
          empty={
            forHr
              ? { title: "No absence requests yet", message: `Nothing to decide, and nothing decided in staff year ${review?.year ?? ""}.` }
              : {
                  title: "No absence requests yet",
                  message: canRequest ? "Can't make a TWIG? Tap Request absence to ask HR to excuse you." : undefined,
                }
          }
          header={
            forHr && review ? (
              <View style={{ gap: spacing.xs }}>
                <Muted>Decided, by staff year</Muted>
                <Segmented
                  segments={review.years.map((y) => ({ key: String(y), label: String(y) }))}
                  active={String(review.year)}
                  onChange={(key) => setStaffYear(Number(key))}
                />
              </View>
            ) : null
          }
          renderRow={(row) => <AbsenceListRow row={row} forHr={forHr} onPress={() => setOpen(row)} />}
        />
      </View>
      {/* The pop-ups over this one are inside it: iOS presents a modal
          only from the one on top, and drops a sibling's. */}
      <RequestAbsenceSheet
        opening={formOpening}
        onClose={() => setFormOpening(null)}
        onSent={(sent) => {
          // A send from an opening that has since closed changes nothing.
          if (sent !== formOpeningRef.current) return;
          setFormOpening(null);
          setPicked("mine");
        }}
      />
      <GuideSheet
        visible={processOpen}
        onClose={() => setProcessOpen(false)}
        title="How absence requests work"
        steps={PROCESS_STEPS}
      />
      <AbsenceSheet
        key={live?._id ?? "none"}
        row={live}
        forHr={forHr}
        onClose={(id) => setOpen((shown) => (shown?._id === id ? null : shown))}
      />
    </Sheet>
  );
};

export const TwigAbsencesSheet = ({
  start,
  onClose,
}: {
  // Closed when null.
  start: AbsencesStart | null;
  onClose: () => void;
}) => {
  // The last start and a count of openings, kept so the closing pop-up
  // fades out as it was and the next opening starts afresh.
  const [last, setLast] = useState<AbsencesStart | null>(start);
  const [opened, setOpened] = useState(0);
  if (start !== last) {
    setLast(start);
    if (start) setOpened(opened + 1);
  }
  const [kept, setKept] = useState<AbsencesStart>(start ?? "mine");
  if (start && start !== kept) setKept(start);
  return <AbsencesSheetBody key={opened} visible={start !== null} start={kept} onClose={onClose} />;
};

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  footer: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: 2 },
  buttons: { flexDirection: "row", gap: spacing.sm, justifyContent: "flex-end" },
  earlier: { gap: 4, borderLeftWidth: 3, paddingLeft: spacing.sm },
  sheetFooter: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
});
