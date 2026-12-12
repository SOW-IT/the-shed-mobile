import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "convex/react";
import React, { ReactNode, useEffect, useState } from "react";
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import type { ListStepActors } from "@/hooks/useRequestStepActors";
import {
  APPROVED,
  currentStep,
  DECLINED,
  eventStaffYear,
  requestDisplayStatus,
  STEP_FIELDS,
  STEP_LABELS,
  stepsForRequest,
  type ApprovalStatus,
  type ApprovalStep,
  type RequestDisplayStatus,
} from "../../shared/flow";
import { api } from "../../convex/_generated/api";
import { Doc, Id } from "../../convex/_generated/dataModel";
import { radius, spacing, typography, useAppTheme, fixedColours } from "../theme";
import {
  Card,
  formatAmount,
  IconButton,
  LoadingBar,
  LoadingState,
  Muted,
  Sheet,
  Txt,
  Facts,
} from "./ui";
import { CommentsSheet } from "./CommentsSheet";
import { daysSince, shortDate, timeAgo, waitingLabel } from "@shared/datetime";
import { splitEmail } from "@/lib/emailParts";
import { keyed } from "@/lib/listKeys";
import { sydneyDateTime } from "@/lib/sydneyTime";
import { useMinuteTick } from "@/hooks/useMinuteTick";
import { ReceiptRecipientList } from "./ReceiptRecipientList";
import { eventLabel, RequestTimeline } from "./RequestTimeline";
import { webStyle } from "@/lib/webOnly";

const WAITING_LONG_DAYS = 7;

/** One sweep of the active step's fill, the connector then the circle. */
const SWEEP_MS = 3000;
const WEB_SWEEP = Platform.OS === "web";

/**
 * A looping CSS animation for react-native-web, which turns
 * `animationKeyframes` into @keyframes. It works on a plain View only:
 * Animated.View flattens its style inline, where keyframes can't go. The
 * transforms are CSS strings, as react-native-web drops transform arrays
 * inside keyframes.
 * Native has no such style.
 */
const cssLoop = (frames: Record<string, { transform: string }>): ViewStyle =>
  WEB_SWEEP
    ? webStyle({
        animationKeyframes: frames,
        animationDuration: `${SWEEP_MS}ms`,
        animationTimingFunction: "linear",
        animationIterationCount: "infinite",
      })
    : {};

const stepStatus = (request: Doc<"requests">, step: ApprovalStep): ApprovalStatus | undefined =>
  request[STEP_FIELDS[step]];

const StepInfoModal = ({
  requestId,
  step,
  isActiveStep,
  onClose,
}: {
  requestId: Id<"requests">;
  step: ApprovalStep | null;
  isActiveStep: boolean;
  onClose: () => void;
}) => {
  const t = useAppTheme();
  const info = useQuery(
    api.requests.stepInfo,
    step ? { requestId, step } : "skip"
  );
  const title = step
    ? `${STEP_LABELS[step]}${info?.isDelegated ? "*" : ""}`
    : "";
  const officeholderLabel =
    info?.officeholderName ?? info?.officeholderEmail ?? "the usual approver";
  return (
    <Sheet
      visible={step !== null}
      onClose={onClose}
      scrollable={false}
      title={title}
    >
      {!info ? (
        <LoadingState />
      ) : (
        <>
          {info.autoApproved ? (
            <View style={{ gap: 2 }}>
              <Txt style={{ fontWeight: "700" }}>Auto-approved</Txt>
              <Muted>
                Approved automatically when {info.name ?? info.email ?? "the requester"} submitted
                the request.
              </Muted>
            </View>
          ) : (
            <View style={{ gap: 2 }}>
              {info.name ? (
                <Txt style={{ fontWeight: "700" }}>{info.name}</Txt>
              ) : null}
              {info.email ? (
                <Text selectable style={[typography.caption, { color: t.muted }]}>
                  {info.email}
                </Text>
              ) : (
                <Muted>No one assigned to this step yet.</Muted>
              )}
            </View>
          )}
          {info.isDelegated ? (
            <Muted>
              {info.name ?? "This person"} is covering for {officeholderLabel}
              {isActiveStep
                ? " and can approve in their place."
                : " and approved (or declined) in their place."}
              {info.otherDelegateNames.length > 0
                ? ` Also covering: ${info.otherDelegateNames.join(", ")}.`
                : ""}
            </Muted>
          ) : null}
          {info.events.length === 0 ? (
            isActiveStep ? <Muted>Awaiting action</Muted> : null
          ) : (
            keyed(info.events, (event) => `${event.at}|${event.action}`).map(({ item: event, key }) => (
              <View key={key} style={{ gap: 2 }}>
                <Text style={[typography.caption, { color: t.text, fontWeight: "600" }]}>
                  {eventLabel(event.action)}
                </Text>
                <Facts parts={[sydneyDateTime(event.at), event.detail]} />
              </View>
            ))
          )}
        </>
      )}
    </Sheet>
  );
};

const StepLine = ({ request, listActors }: { request: Doc<"requests">; listActors?: ListStepActors }) => {
  const t = useAppTheme();
  const [selectedStep, setSelectedStep] = useState<ApprovalStep | null>(null);
  const active = currentStep(request);
  const steps = stepsForRequest(request);
  const ownActors = useQuery(api.requests.stepActors, listActors ? "skip" : { requestId: request._id });
  const actors = listActors ? listActors.actors : ownActors;

  const [fill] = useState(() => new Animated.Value(0));
  // On web the sweep is a CSS animation (styles below), so it runs without
  // waking JavaScript every frame for each card on screen.
  const needsAnimation = active !== null && !WEB_SWEEP;
  useEffect(() => {
    if (!needsAnimation) return;
    const loop = Animated.loop(
      Animated.timing(fill, { toValue: 1, duration: SWEEP_MS, useNativeDriver: true, easing: Easing.linear })
    );
    loop.start();
    return () => loop.stop();
  }, [fill, needsAnimation]);
  const connectorFillX = fill.interpolate({ inputRange: [0, 2 / 3, 1], outputRange: [-10, 10, 10] });
  const circleFillX = fill.interpolate({ inputRange: [0, 1 / 3, 1], outputRange: [-22, -22, 22] });
  const dotColor = t.dark ? t.background : fixedColours.onColour;

  return (
    <>
      <View style={styles.stepsRow}>
        {steps.map((step, index) => {
          const status = stepStatus(request, step);
          const isActive = step === active;
          const isApproved = status === APPROVED;
          const isDeclined = status === DECLINED;
          const isPending = !isApproved && !isDeclined;

          const connectorColor = isApproved
            ? t.success
            : isDeclined
              ? t.separator
              : isActive
                ? t.warning
                : t.separator;
          const circleStyle = isApproved
            ? { backgroundColor: t.success }
            : isDeclined
              ? { backgroundColor: t.danger }
              : isActive
                ? { backgroundColor: t.warning }
                : // The same colour as the step's label: the separator colour
                  // nearly vanished against the card, in dark most of all.
                  { backgroundColor: t.card, borderWidth: 1.5, borderColor: t.faint };
          const labelColor = isApproved ? t.success : isDeclined ? t.danger : isActive ? t.warning : t.faint;

          const actor = actors?.[step];
          const displayName = actor?.autoApproved
            ? "Auto-approved"
            : actor?.name ?? (actor?.email ? actor.email : null);
          const emailParts = displayName && !actor?.autoApproved && !actor?.name ? splitEmail(displayName) : null;

          return (
            <React.Fragment key={step}>
              {index > 0 && (
                isActive && isPending ? (
                  <View style={[styles.stepConnector, { backgroundColor: t.warningSoft, overflow: "hidden" }]}>
                    {WEB_SWEEP ? (
                      <View style={[styles.connectorFill, styles.connectorSweep, { backgroundColor: t.warning }]} />
                    ) : (
                      <Animated.View
                        style={[
                          styles.connectorFill,
                          { backgroundColor: t.warning, transform: [{ translateX: connectorFillX }] },
                        ]}
                      />
                    )}
                  </View>
                ) : (
                  <View style={[styles.stepConnector, { backgroundColor: connectorColor }]} />
                )
              )}
              <Pressable
                onPress={() => setSelectedStep(step)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={[
                  STEP_LABELS[step],
                  isApproved ? "approved" : isDeclined ? "declined" : isActive ? "waiting" : "to come",
                  displayName,
                ]
                  .filter(Boolean)
                  .join(", ")}
                style={styles.stepItem}
              >
                {isActive && isPending ? (
                  <View style={[styles.stepCircle, { backgroundColor: t.warningSoft, overflow: "hidden" }]}>
                    {WEB_SWEEP ? (
                      <View style={[styles.circleFill, styles.circleSweep, { backgroundColor: t.warning }]} />
                    ) : (
                      <Animated.View
                        style={[
                          styles.circleFill,
                          { backgroundColor: t.warning, transform: [{ translateX: circleFillX }] },
                        ]}
                      />
                    )}
                    <View style={[styles.stepActiveDot, { backgroundColor: dotColor }]} />
                  </View>
                ) : (
                  <View style={[styles.stepCircle, circleStyle]}>
                    {isApproved ? (
                      <Ionicons name="checkmark" size={12} color={dotColor} />
                    ) : isDeclined ? (
                      <Ionicons name="close" size={12} color={dotColor} />
                    ) : null}
                  </View>
                )}
                <Text
                  style={[
                    styles.stepLabel,
                    { color: labelColor },
                    isActive && { fontWeight: "700" },
                  ]}
                >
                  {STEP_LABELS[step]}
                  {actor?.isDelegated ? "*" : ""}
                </Text>
                {actors === undefined ? (
                  isApproved || isDeclined ? (
                    <>
                      <LoadingBar width={40} height={14} />
                      <LoadingBar width={26} height={13} />
                    </>
                  ) : null
                ) : (
                  <>
                    {displayName && emailParts ? (
                      // An approver with no name shows their email. It was
                      // broken mid-word to fit the column ("so / w.org.au"),
                      // so it breaks at the @, each part cut with an ellipsis
                      // if it's still too long. Tapping the step shows it whole.
                      <View accessible accessibilityLabel={displayName} style={styles.stepEmail}>
                        <Text numberOfLines={1} style={[styles.stepName, { color: t.muted }]}>
                          {emailParts.local}
                        </Text>
                        <Text numberOfLines={1} style={[styles.stepName, { color: t.muted }]}>
                          {emailParts.domain}
                        </Text>
                      </View>
                    ) : displayName ? (
                      <Text numberOfLines={2} style={[styles.stepName, { color: t.muted }]}>
                        {displayName}
                      </Text>
                    ) : null}
                    {actor?.actedAt ? (
                      <Text style={[styles.stepTime, { color: t.faint }]}>
                        {timeAgo(actor.actedAt)}
                      </Text>
                    ) : null}
                  </>
                )}
              </Pressable>
            </React.Fragment>
          );
        })}
      </View>
      <StepInfoModal
        requestId={request._id}
        step={selectedStep}
        isActiveStep={selectedStep === active}
        onClose={() => setSelectedStep(null)}
      />
    </>
  );
};

const statusChip = (
  status: RequestDisplayStatus,
  t: ReturnType<typeof useAppTheme>
): { bg: string; fg: string } => {
  if (status === "PAID") return t.chip.PAID;
  if (status === "DECLINED") return t.chip.DECLINED;
  return t.chip.default;
};

const cardBorderStyle = (
  status: RequestDisplayStatus,
  actionRequired: boolean | undefined,
  t: ReturnType<typeof useAppTheme>
): { borderWidth?: number; borderColor?: string } => {
  if (status === "PAID") return { borderWidth: 1.5, borderColor: t.success };
  if (status === "DECLINED") return { borderWidth: 1.5, borderColor: t.danger };
  if (actionRequired) return { borderWidth: 1.5, borderColor: t.chip.default.fg };
  return {};
};

export const RequestCard = ({
  request,
  showRequester,
  onCancel,
  actionRequired,
  collapsible = false,
  autoExpand = false,
  autoOpenThread = false,
  deepLinkOpenKey,
  onAutoOpenThread,
  waitingSince,
  unread,
  stepActors,
  children,
}: {
  request: Doc<"requests">;
  showRequester?: boolean;
  onCancel?: () => void;
  actionRequired?: boolean;
  autoExpand?: boolean;
  autoOpenThread?: boolean;
  deepLinkOpenKey?: string;
  onAutoOpenThread?: () => void;
  waitingSince?: number;
  /**
   * The card's unread comment count, when its list fetched every card's count
   * in one query. Without it the card asks for its own.
   */
  unread?: number;
  /**
   * The step line's approvers, when the list fetched every card's in one
   * query. Without it the card asks for its own.
   */
  stepActors?: ListStepActors;
  collapsible?: boolean;
  children?: ReactNode;
}) => {
  const t = useAppTheme();
  useMinuteTick();
  const [showHistory, setShowHistory] = useState(false);
  const [showComments, setShowComments] = useState(autoOpenThread);
  const [expanded, setExpanded] = useState(autoExpand && collapsible);
  const requesterName = useQuery(
    api.directory.nameForEmail,
    showRequester
      ? { email: request.requesterEmail, year: eventStaffYear(request._creationTime) }
      : "skip"
  );
  const ownUnread = useQuery(
    api.comments.unreadCount,
    unread === undefined ? { requestId: request._id } : "skip"
  );
  const unreadComments = unread ?? ownUnread;
  const status = requestDisplayStatus(request);
  const chip = statusChip(status, t);

  const [bodyMounted, setBodyMounted] = useState(autoExpand && collapsible);
  const [bodyHeight, setBodyHeight] = useState(0);
  const [heightAnim] = useState(() => new Animated.Value(0));
  const expand = () => {
    setBodyMounted(true);
    setExpanded(true);
  };

  useEffect(() => {
    if (autoExpand && collapsible) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- external deep-link focus sync
      setBodyMounted(true);
      setExpanded(true);
    }
  }, [autoExpand, collapsible, deepLinkOpenKey]);
  useEffect(() => {
    if (!autoOpenThread) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- external deep-link focus sync
    setShowComments(true);
    onAutoOpenThread?.();
  }, [autoOpenThread, deepLinkOpenKey, onAutoOpenThread]);

  const collapse = () => {
    setExpanded(false);
    Animated.timing(heightAnim, {
      toValue: 0,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished) setBodyMounted(false);
    });
  };
  const toggleExpanded = () => (expanded ? collapse() : expand());
  useEffect(() => {
    if (expanded && bodyHeight > 0) {
      Animated.timing(heightAnim, {
        toValue: bodyHeight,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
    }
  }, [expanded, bodyHeight, heightAnim]);

  const header = (
    <>
      <View style={styles.topRow}>
        <View style={styles.topSide}>
          <Text style={[typography.amount, { color: t.text }]}>${formatAmount(request.amount)}</Text>
        </View>
        {collapsible && !expanded && (unreadComments ?? 0) > 0 ? (
          <View
            accessibilityLabel={`${unreadComments} new ${unreadComments === 1 ? "comment" : "comments"}`}
            style={[styles.unreadChip, { backgroundColor: t.primarySoft }]}
          >
            <Ionicons name="chatbubble-ellipses" size={12} color={t.primary} />
            <Text style={[styles.statusPillText, { color: t.primary }]}>{unreadComments}</Text>
          </View>
        ) : null}
        <View style={[styles.statusPill, { backgroundColor: chip.bg }]}>
          <Text numberOfLines={1} style={[styles.statusPillText, { color: chip.fg }]}>
            {status}
          </Text>
        </View>
      </View>
      <View style={{ marginTop: -6 }}>
        <Facts
          style={{ color: t.faint }}
          parts={[
            request.department,
            showRequester ? requesterName ?? request.requesterEmail : null,
            shortDate(request._creationTime),
            timeAgo(request._creationTime),
          ]}
        />
      </View>
      {waitingSince !== undefined ? (
        <Text
          style={[
            typography.caption,
            {
              color: daysSince(waitingSince) >= WAITING_LONG_DAYS ? t.accent : t.muted,
              fontWeight: "700",
              marginTop: -4,
            },
          ]}
        >
          {waitingLabel(waitingSince)}
        </Text>
      ) : null}
    </>
  );

  const body = (
    <>
      <Txt>{request.description}</Txt>
      <StepLine request={request} listActors={stepActors} />
      {request.declineReason ? (
        <View style={[styles.declineBox, { backgroundColor: t.dangerSoft }]}>
          <Ionicons name="close-circle" size={15} color={t.danger} />
          <Text style={[typography.caption, { color: t.danger, flex: 1 }]}>
            {request.declineReason}
          </Text>
        </View>
      ) : null}
      {request.receipt ? <ReceiptRecipientList request={request} /> : null}
      {request.paid && request.paidAmount !== undefined ? (
        <View style={[styles.paidBox, { backgroundColor: t.successSoft }]}>
          <Ionicons name="checkmark-circle" size={15} color={t.success} />
          <View style={{ flex: 1 }}>
            <Facts
              style={{ color: t.success, fontWeight: "600" }}
              parts={[`Paid $${formatAmount(request.paidAmount)}`, request.payComment]}
            />
          </View>
        </View>
      ) : null}
      {showHistory ? <RequestTimeline request={request} /> : null}
      <View style={[styles.actionsDivider, { backgroundColor: t.separator }]} />
      <View style={styles.actionsRow}>
        <View style={styles.actionsLeft}>
          {children}
          {collapsible && (
            <IconButton
              name="chevron-up"
              size={40}
              accessibilityLabel="Show less"
              onPress={collapse}
            />
          )}
        </View>
        <View style={styles.actionsRight}>
          <IconButton
            name="time-outline"
            size={40}
            accessibilityLabel={showHistory ? "Hide timeline" : "Show timeline"}
            color={showHistory ? t.primary : t.ghostText}
            bg={showHistory ? t.primarySoft : undefined}
            onPress={() => setShowHistory((previous) => !previous)}
          />
          <IconButton
            name="chatbubble-ellipses-outline"
            size={40}
            accessibilityLabel="Comments"
            badge={unreadComments ?? 0}
            badgeColor={fixedColours.messageBadge.bg}
            badgeTextColor={fixedColours.messageBadge.text}
            onPress={() => setShowComments(true)}
          />
          {onCancel ? (
            <IconButton
              name="trash-outline"
              size={40}
              color={t.danger}
              accessibilityLabel="Delete or cancel request"
              onPress={onCancel}
            />
          ) : null}
        </View>
      </View>
      <CommentsSheet
        request={request}
        visible={showComments}
        onClose={() => setShowComments(false)}
      />
    </>
  );

  return (
    <Card style={cardBorderStyle(status, actionRequired, t)}>
      {collapsible ? (
        <Pressable
          onPress={toggleExpanded}
          accessibilityRole="button"
          accessibilityLabel={expanded ? "Show less" : "View more details"}
          style={({ pressed }) => [styles.headerWrap, pressed && { opacity: 0.6 }]}
        >
          {header}
        </Pressable>
      ) : (
        header
      )}
      {collapsible ? (
        bodyMounted ? (
          <Animated.View
            style={{
              height: heightAnim,
              overflow: "hidden",
              marginTop: -(spacing.sm + 2),
            }}
          >
            <View
              style={styles.bodyMeasure}
              onLayout={(e) => setBodyHeight(e.nativeEvent.layout.height)}
            >
              {body}
            </View>
          </Animated.View>
        ) : null
      ) : (
        body
      )}
    </Card>
  );
};

const styles = StyleSheet.create({
  headerWrap: { gap: spacing.sm + 2 },
  bodyMeasure: { gap: spacing.sm + 2, paddingTop: spacing.sm + 2 },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  topSide: { flex: 1 },
  statusPill: {
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
    maxWidth: "60%",
  },
  unreadChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginRight: spacing.xs,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  stepsRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginVertical: spacing.xs,
  },
  stepConnector: {
    width: 10,
    height: 2,
    borderRadius: 1,
    marginTop: 10,
    flexShrink: 0,
  },
  stepItem: { flex: 1, alignItems: "center", gap: 3 },
  stepCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  stepActiveDot: { width: 8, height: 8, borderRadius: 4 },
  connectorFill: { position: "absolute", width: 10, height: 2 },
  circleFill: { position: "absolute", width: 22, height: 22 },
  // The same sweep as the native interpolations: the connector fills in the
  // first two thirds, then the circle fills from a third to the end.
  connectorSweep: cssLoop({
    "0%": { transform: "translateX(-10px)" },
    "66.667%": { transform: "translateX(10px)" },
    "100%": { transform: "translateX(10px)" },
  }),
  circleSweep: cssLoop({
    "0%": { transform: "translateX(-22px)" },
    "33.333%": { transform: "translateX(-22px)" },
    "100%": { transform: "translateX(22px)" },
  }),
  stepLabel: { fontSize: 10.5, letterSpacing: -0.1, textAlign: "center" },
  stepName: { fontSize: 10.5, lineHeight: 14, letterSpacing: -0.05, textAlign: "center" },
  stepEmail: { alignSelf: "stretch", alignItems: "center" },
  stepTime: { fontSize: 10, lineHeight: 13, textAlign: "center" },
  declineBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  paidBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  actionsDivider: { height: StyleSheet.hairlineWidth, marginVertical: 2 },
  actionsRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  actionsLeft: {
    flex: 1,
    flexDirection: "row",
    gap: spacing.sm,
    flexWrap: "wrap",
    alignItems: "center",
  },
  actionsRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
});
