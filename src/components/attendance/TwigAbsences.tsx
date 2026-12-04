import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "../../../convex/_generated/api";
import {
  MAX_DECISION_NOTE,
  TWIG_ABSENCE_STATUS_LABELS,
  type TwigAbsenceStatus,
} from "@shared/twigAbsence";
import { GroupedList, type StatusGroup } from "@/components/GroupedList";
import {
  Btn,
  Card,
  ConfirmDialog,
  ErrorBanner,
  errorMessage,
  Field,
  Muted,
  Segmented,
  Sheet,
  Txt,
} from "@/components/ui";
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
        <Facts parts={[forHr ? row.dayLabel : null, twigLine(row)]} numberOfLines={1} />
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
    <>
      <Sheet visible={row !== null} onClose={close} title="TWIG absence">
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
          {row.decidedByName ? (
            <View style={{ gap: 4 }}>
              <Muted>{`${TWIG_ABSENCE_STATUS_LABELS[row.status]} by ${row.decidedByName}`}</Muted>
              {row.note ? <Txt>{row.note}</Txt> : null}
            </View>
          ) : null}
          {forHr ? (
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
                {row.status !== "DECLINED" ? (
                  <Btn
                    title="Decline"
                    variant="danger"
                    icon="close-outline"
                    disabled={busy}
                    onPress={() => void run(() => decide({ id: row._id, approve: false, note }))}
                  />
                ) : null}
                {row.status !== "APPROVED" ? (
                  <Btn
                    title="Approve"
                    variant="success"
                    icon="checkmark-outline"
                    disabled={busy}
                    onPress={() => void run(() => decide({ id: row._id, approve: true, note }))}
                  />
                ) : null}
              </View>
            </>
          ) : row.status === "PENDING" ? (
            <>
              <ErrorBanner message={error} />
              <Btn title="Withdraw request" variant="ghost" icon="trash-outline" onPress={() => setConfirmWithdraw(true)} />
            </>
          ) : null}
        </View>
      </Sheet>
      <ConfirmDialog
        visible={confirmWithdraw}
        title="Withdraw this request?"
        message="HR won't see it any more."
        confirmLabel="Withdraw"
        onConfirm={() => void run(() => withdraw({ id: row._id }))}
        onClose={() => setConfirmWithdraw(false)}
      />
    </>
  );
};

const About = ({ forHr }: { forHr: boolean }) => (
  <Card>
    <Txt style={typography.headline}>{forHr ? "TWIG absence requests" : "Can't make a TWIG?"}</Txt>
    <Muted>
      {forHr
        ? "Campus leaders ask here when they can't come to a TWIG. Approve or decline each one; they're told your decision. From 2027, a leader who misses a TWIG without approved leave is flagged in Insights → Attendance → TWIG."
        : "Ask the Human Resources division to excuse you, before the TWIG or after it if you were sick on the day. Only you and HR see the reason. From 2027, missing a TWIG without approved leave is flagged."}
    </Muted>
  </Card>
);

// A leader's own requests, and for HR the requests to decide.
export const TwigAbsencesPanel = ({ initialView }: { initialView?: string }) => {
  const viewer = useQuery(api.twigAbsences.viewer);
  const canRequest = !!viewer?.canRequest;
  const isHr = !!viewer?.isHr;
  const [picked, setPicked] = useState<string | null>(initialView ?? null);
  const view = isHr && (picked === "review" || !canRequest) ? "review" : "mine";
  const mine = useQuery(api.twigAbsences.mine, viewer && view === "mine" ? {} : "skip");
  const [staffYear, setStaffYear] = useState<number | null>(null);
  const review = useQuery(
    api.twigAbsences.toReview,
    isHr && view === "review" ? (staffYear === null ? {} : { staffYear }) : "skip"
  );
  const [open, setOpen] = useState<AbsenceRow | null>(null);
  const forHr = view === "review";
  const rows = forHr ? review?.rows : mine;
  const live = open ? (rows ?? []).find((r) => r._id === open._id) ?? null : null;
  return (
    <>
      <GroupedList
        rows={viewer === undefined ? undefined : viewer === null ? null : rows}
        groups={forHr ? REVIEW_GROUPS : MINE_GROUPS}
        icon="calendar-clear-outline"
        empty={
          forHr
            ? { title: "No requests", message: `Nothing to decide, and nothing decided in staff year ${review?.year ?? ""}.` }
            : { title: "No requests", message: "When you can't make a TWIG, ask below." }
        }
        header={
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
            <About forHr={forHr} />
            {forHr && review ? (
              <Segmented
                segments={review.years.map((y) => ({ key: String(y), label: `Decided ${y}` }))}
                active={String(review.year)}
                onChange={(key) => setStaffYear(Number(key))}
              />
            ) : null}
          </View>
        }
        renderRow={(row) => <AbsenceListRow row={row} forHr={forHr} onPress={() => setOpen(row)} />}
      />
      <AbsenceSheet
        key={live?._id ?? "none"}
        row={live}
        forHr={forHr}
        onClose={(id) => setOpen((shown) => (shown?._id === id ? null : shown))}
      />
    </>
  );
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
});
