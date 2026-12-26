import { useMutation, useQuery } from "convex/react";
import { type MutableRefObject, useEffect, useState } from "react";
import { View } from "react-native";
import { spacing, useAppTheme } from "@/theme";
import {
  eventStaffYear,
  nextStepAfter,
  requestStaffYear,
  reviewedHeading,
  STEP_LABELS,
} from "../../shared/flow";
import { api } from "../../convex/_generated/api";
import { Doc } from "../../convex/_generated/dataModel";
import { RequestCard } from "@/components/RequestCard";
import { useRequestUnreadCounts } from "@/hooks/useRequestUnreadCounts";
import { useRequestStepActors } from "@/hooks/useRequestStepActors";
import { useWhileOpen } from "@/hooks/useWhileOpen";
import { EarlierYears, useEarlierYears } from "@/components/EarlierYears";
import { ReceiptFilesNote } from "@/components/ReceiptFilesNote";
import { ReceiptRecipientList } from "@/components/ReceiptRecipientList";
import { LabelledField } from "@/components/events/LabelledField";
import { SavingOffline } from "@/components/SavingOffline";
import {
  Btn,
  ConfirmDialog,
  currencyText,
  EmptyState,
  ErrorBanner,
  errorMessage,
  FadeInView,
  Field,
  formatAmount,
  IconButton,
  isUnsaved,
  LoadingState,
  Muted,
  SectionTitle,
  Sheet,
  SheetCloseBtn,
  stagger,
} from "@/components/ui";

type Step = "hod" | "budgetManager" | "director" | "financeHead";

const reviewedAtOf = (row: { reviewedAt: number }) => row.reviewedAt;

const DeclineSheet = ({
  target,
  onClose,
}: {
  target: { request: Doc<"requests">; step: Step } | null;
  onClose: () => void;
}) => {
  const decline = useMutation(api.requests.decline).withOptimisticUpdate(
    (localStore, { requestId, step }) => {
      const data = localStore.getQuery(api.requests.toReview, {});
      if (!data) return;
      localStore.setQuery(api.requests.toReview, {}, {
        ...data,
        [step]: data[step].filter((r) => r._id !== requestId),
      });
    }
  );
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const whileOpen = useWhileOpen(target);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset on target change
    setReason("");
    setError(null);
    setSubmitting(false);
  }, [target]);

  const handleDecline = async () => {
    if (!target || submitting || reason.trim() === "") return;
    setError(null);
    setSubmitting(true);
    const ifOpen = whileOpen();
    try {
      await decline({ requestId: target.request._id, step: target.step, reason });
      ifOpen(onClose)();
    } catch (e) {
      ifOpen(setError)(errorMessage(e));
    } finally {
      ifOpen(setSubmitting)(false);
    }
  };

  return (
    <Sheet
      visible={target !== null}
      onClose={onClose}
      title="Decline request"
      unsaved={!submitting && isUnsaved(reason, "")}
      footer={
        <View style={{ gap: spacing.sm }}>
          <SavingOffline saving={submitting} />
          <Btn
            title="Decline"
            variant="danger"
            loading={submitting}
            disabled={reason.trim() === ""}
            onPress={() => void handleDecline()}
          />
          <SheetCloseBtn title="Back" />
        </View>
      }
    >
      <Muted>The requester will be emailed your reason.</Muted>
      <LabelledField label="Reason" required value={reason} onChangeText={setReason} multiline />
      <ErrorBanner message={error} />
    </Sheet>
  );
};

const owedAmount = (request: Doc<"requests"> | null) =>
  request?.receipt ? Math.min(request.receipt.totalAmount, request.amount).toFixed(2) : "";

const PaySheet = ({
  request,
  onClose,
}: {
  request: Doc<"requests"> | null;
  onClose: () => void;
}) => {
  const pay = useMutation(api.requests.pay);
  const [paidAmount, setPaidAmount] = useState("");
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const whileOpen = useWhileOpen(request);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset on request change
    setPaidAmount(owedAmount(request));
    setComment("");
    setError(null);
    setPaying(false);
  }, [request]);

  const handlePay = async () => {
    if (!request || paying || !(Number(paidAmount) > 0)) return;
    setError(null);
    setPaying(true);
    const ifOpen = whileOpen();
    try {
      await pay({
        requestId: request._id,
        paidAmount: Number(paidAmount),
        comment: comment || undefined,
      });
      ifOpen(onClose)();
    } catch (e) {
      ifOpen(setError)(errorMessage(e));
    } finally {
      ifOpen(setPaying)(false);
    }
  };

  return (
    <Sheet
      visible={request !== null}
      onClose={onClose}
      title="Pay reimbursement"
      unsaved={!paying && isUnsaved({ paidAmount, comment }, { paidAmount: owedAmount(request), comment: "" })}
      footer={
        <View style={{ gap: spacing.sm }}>
          <SavingOffline saving={paying} />
          <Btn
            title="Mark as paid"
            variant="success"
            loading={paying}
            disabled={!(Number(paidAmount) > 0)}
            onPress={() => void handlePay()}
          />
          <SheetCloseBtn title="Back" />
        </View>
      }
    >
      <Muted>Only mark it paid after you have sent the money to the account.</Muted>
      {request ? <ReceiptRecipientList request={request} /> : null}
      <Field
        label="Paid amount ($)"
        value={paidAmount}
        onChangeText={(text) => setPaidAmount(currencyText(text))}
        keyboardType="decimal-pad"
      />
      <Field label="Comment (optional)" value={comment} onChangeText={setComment} />
      <ErrorBanner message={error} />
    </Sheet>
  );
};

const SECTIONS: { key: Exclude<Step, never>; title: string }[] = [
  { key: "hod", title: "HOD" },
  { key: "budgetManager", title: "Budget" },
  { key: "director", title: "Director" },
  { key: "financeHead", title: "Finance Head" },
];

const sectionTitle = (title: string, rows: { canAct: boolean }[]) =>
  `Awaiting ${rows.every((r) => r.canAct) ? "Your " : ""}${title} Approval`;

export const ReviewList = ({
  focusId,
  focusThread = false,
  focusReopenKey,
  onFocusThreadOpened,
  loadMoreRef,
}: {
  focusId?: string;
  focusThread?: boolean;
  focusReopenKey?: string;
  onFocusThreadOpened?: () => void;
  loadMoreRef?: MutableRefObject<(() => void) | null>;
} = {}) => {
  const t = useAppTheme();
  const data = useQuery(api.requests.toReview, {});
  const reviewed = useQuery(api.requests.reviewed, {});
  const shownIds = [
    ...(data
      ? [...data.hod, ...data.budgetManager, ...data.director, ...data.financeHead, ...data.readyToPay]
      : []),
    ...(reviewed ?? []),
  ].map((r) => r._id);
  const unread = useRequestUnreadCounts(data != null && reviewed != null ? shownIds : undefined);
  const stepActorsOf = useRequestStepActors(
    data
      ? [...data.hod, ...data.budgetManager, ...data.director, ...data.financeHead, ...data.readyToPay].map((r) => r._id)
      : undefined
  );
  const earlier = useEarlierYears(api.requests.reviewedHistory, {
    enabled: data != null && reviewed != null,
    exclude: shownIds,
    yearOf: requestStaffYear,
    newestOf: reviewedAtOf,
    loadMoreRef,
    pageSize: 60,
  });
  const approve = useMutation(api.requests.approve).withOptimisticUpdate(
    (localStore, { requestId, step }) => {
      const current = localStore.getQuery(api.requests.toReview, {});
      if (!current) return;
      localStore.setQuery(api.requests.toReview, {}, {
        ...current,
        [step]: current[step].filter((r) => r._id !== requestId),
      });
    }
  );
  const [declineTarget, setDeclineTarget] = useState<{
    request: Doc<"requests">;
    step: Step;
  } | null>(null);
  const [approveTarget, setApproveTarget] = useState<{
    request: Doc<"requests">;
    step: Step;
  } | null>(null);
  const [payTarget, setPayTarget] = useState<Doc<"requests"> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const approveRequesterName = useQuery(
    api.directory.nameForEmail,
    approveTarget
      ? {
          email: approveTarget.request.requesterEmail,
          year: eventStaffYear(approveTarget.request._creationTime),
        }
      : "skip"
  );
  const approveRequester = approveRequesterName ?? approveTarget?.request.requesterEmail;
  const approveActors = useQuery(
    api.requests.stepActors,
    approveTarget ? { requestId: approveTarget.request._id } : "skip"
  );
  const approveNext = approveTarget
    ? nextStepAfter(approveTarget.request, approveTarget.step)
    : null;
  const approveNextName = approveNext ? approveActors?.[approveNext]?.name : null;

  const handleApprove = async (request: Doc<"requests">, step: Step) => {
    setError(null);
    try {
      await approve({ requestId: request._id, step });
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const hasAnything =
    data &&
    (data.hod.length > 0 ||
      data.budgetManager.length > 0 ||
      data.director.length > 0 ||
      data.financeHead.length > 0 ||
      data.readyToPay.length > 0);
  const hasReviewed = reviewed != null && reviewed.length > 0;

  return (
    <>
      <ErrorBanner message={error} />
      {data == null || reviewed === undefined ? (
        <LoadingState />
      ) : !hasAnything && !hasReviewed ? (
        <EmptyState
          icon="checkmark-done-outline"
          title="All caught up"
        />
      ) : (
        <>
          {!hasAnything ? (
            <Muted>You&rsquo;re all caught up.</Muted>
          ) : (
            <>
              {SECTIONS.map(({ key, title }) =>
                data[key].length === 0 ? null : (
                  <View key={key} style={{ gap: spacing.md }}>
                    <SectionTitle chip={data[key].length}>
                      {sectionTitle(title, data[key])}
                    </SectionTitle>
                    {data[key].map((request, index) => (
                      <FadeInView key={request._id} delay={stagger(index)}>
                        <RequestCard
                          request={request}
                          showRequester
                          unread={unread[request._id] ?? 0}
                          stepActors={stepActorsOf(request._id)}
                          actionRequired={request.canAct}
                          waitingSince={request.waitingSince}
                          autoExpand={request._id === focusId}
                          autoOpenThread={request._id === focusId && focusThread}
                          deepLinkOpenKey={request._id === focusId ? focusReopenKey : undefined}
                          onAutoOpenThread={request._id === focusId ? onFocusThreadOpened : undefined}
                        >
                          {request.canAct ? (
                            <>
                              <IconButton
                                name="checkmark"
                                size={40}
                                bg={t.successSoft}
                                color={t.success}
                                accessibilityLabel="Approve"
                                onPress={() => setApproveTarget({ request, step: key })}
                              />
                              <IconButton
                                name="close"
                                size={40}
                                bg={t.dangerSoft}
                                color={t.danger}
                                accessibilityLabel="Decline"
                                onPress={() => setDeclineTarget({ request, step: key })}
                              />
                            </>
                          ) : undefined}
                        </RequestCard>
                      </FadeInView>
                    ))}
                  </View>
                )
              )}
              {data.readyToPay.length > 0 && (
                <View testID="review-ready-to-pay" style={{ gap: spacing.md }}>
                  <SectionTitle chip={data.readyToPay.length}>Ready to Pay</SectionTitle>
                  {data.readyToPay.map((request, index) => (
                    <FadeInView key={request._id} delay={stagger(index)}>
                      <RequestCard
                        request={request}
                        showRequester
                        unread={unread[request._id] ?? 0}
                        stepActors={stepActorsOf(request._id)}
                        actionRequired={request.canAct}
                        waitingSince={request.waitingSince}
                        autoExpand={request._id === focusId}
                        autoOpenThread={request._id === focusId && focusThread}
                        deepLinkOpenKey={request._id === focusId ? focusReopenKey : undefined}
                        onAutoOpenThread={request._id === focusId ? onFocusThreadOpened : undefined}
                      >
                        {request.canAct ? (
                          <IconButton
                            name="cash-outline"
                            size={40}
                            label="Mark paid"
                            bg={t.successSoft}
                            color={t.success}
                            accessibilityLabel="Mark as paid"
                            onPress={() => setPayTarget(request)}
                          />
                        ) : undefined}
                      </RequestCard>
                    </FadeInView>
                  ))}
                </View>
              )}
            </>
          )}
          {reviewed && reviewed.length > 0 ? (
            <View style={{ gap: spacing.md }}>
              <SectionTitle>{reviewedHeading(reviewed.length)}</SectionTitle>
              {reviewed.map((request, index) => (
                <FadeInView key={request._id} delay={stagger(index)}>
                  <RequestCard
                    request={request}
                    showRequester
                    collapsible
                    unread={unread[request._id] ?? 0}
                    autoExpand={request._id === focusId}
                    autoOpenThread={request._id === focusId && focusThread}
                    deepLinkOpenKey={request._id === focusId ? focusReopenKey : undefined}
                    onAutoOpenThread={request._id === focusId ? onFocusThreadOpened : undefined}
                  />
                </FadeInView>
              ))}
            </View>
          ) : null}
        </>
      )}
      <EarlierYears
        groups={earlier.groups}
        hasMore={earlier.hasMore}
        loadingMore={earlier.loadingMore}
        onLoadMore={earlier.loadMore}
        note={(years) => <ReceiptFilesNote years={years} />}
        renderRows={(rows) =>
          rows.map((request) => (
            <RequestCard key={request._id} request={request} showRequester collapsible />
          ))
        }
      />
      <ConfirmDialog
        visible={approveTarget !== null}
        title="Approve request?"
        message={
          approveTarget
            ? `$${formatAmount(approveTarget.request.amount)} from ${approveRequester}. ${
                approveNext
                  ? `Next: ${approveNextName ? `${approveNextName}, ` : ""}${STEP_LABELS[approveNext]}.`
                  : `This is the last approval. ${approveRequester} is then asked for the receipt.`
              }`
            : undefined
        }
        confirmLabel="Approve request"
        destructive={false}
        onConfirm={() => {
          if (approveTarget) void handleApprove(approveTarget.request, approveTarget.step);
        }}
        onClose={() => setApproveTarget(null)}
      />
      <DeclineSheet target={declineTarget} onClose={() => setDeclineTarget(null)} />
      <PaySheet request={payTarget} onClose={() => setPayTarget(null)} />
    </>
  );
};
