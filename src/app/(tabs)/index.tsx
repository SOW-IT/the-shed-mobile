import { useMutation, useQuery } from "convex/react";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import { Id } from "../../../convex/_generated/dataModel";
import {
  directorThresholdOr,
  HEAD_OF_DEPARTMENT,
  requestFullyApproved,
} from "../../../shared/flow";
import { threadDeepLinkKey } from "../../../shared/deepLinks";
import { countWaiting } from "@shared/actingAs";
import { isSowStaffAddress } from "../../../shared/rollcallImport";
import { staffOnlyMessage } from "@shared/staffOnly";
import { AllRequestsList } from "@/components/AllRequestsList";
import { BankTab } from "@/components/BankTab";
import { ChromeScreen } from "@/components/ChromeScreen";
import { ExportRequestsCard } from "@/components/ExportRequestsCard";
import { MyRequests, RequestGuideSheet } from "@/components/MyRequests";
import { FinanceSettingsButton } from "@/components/finance/FinanceSettings";
import { type RequestPrefill } from "@/components/MyRequests";
import { PagerScreen, type PagerTab } from "@/components/PagerScreen";
import { PastRequests } from "@/components/PastRequests";
import { ReviewList } from "@/components/ReviewList";
import { SignOutDialog } from "@/components/nav/SignOutDialog";
import { SignInPrompt } from "@/components/SignInPrompt";
import {
  Btn,
  Card,
  FadeInView,
  ReadableColumn,
  FooterAction,
  LoadingState,
  Muted,
  Row,
  Screen,
  Txt,
} from "@/components/ui";
import { useSignOut } from "@/hooks/usePushRegistration";
import { typography } from "@/theme";
import { HOME_LINKS } from "@shared/homeContent";

export default function RequestsScreen() {
  const signOut = useSignOut();
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const me = useQuery(api.directory.me);
  const structure = useQuery(
    api.directory.yearStructure,
    me?.profile ? { year: me.year } : "skip"
  );
  const myRequests = useQuery(api.requests.myRequests, me?.profile ? {} : "skip");
  const requestYears = useQuery(
    api.requests.requestYears,
    me?.profile ? {} : "skip"
  );
  const review = useQuery(
    api.requests.toReview,
    me?.profile && me.isApprover ? {} : "skip"
  );
  const myUnreadComments =
    useQuery(api.comments.myUnreadTotal, me?.profile ? {} : "skip") ?? 0;
  const reviewedForBadge = useQuery(
    api.requests.reviewed,
    me?.profile && me.isApprover ? {} : "skip"
  );
  const reviewRequestIds = [
    ...(review?.hod.map((r) => r._id) ?? []),
    ...(review?.budgetManager.map((r) => r._id) ?? []),
    ...(review?.director.map((r) => r._id) ?? []),
    ...(review?.financeHead.map((r) => r._id) ?? []),
    ...(review?.readyToPay.map((r) => r._id) ?? []),
    ...(reviewedForBadge?.map((r) => r._id) ?? []),
  ];
  const reviewUnreadComments =
    useQuery(
      api.comments.unreadTotalForRequests,
      me?.profile && me.isApprover && review && reviewedForBadge
        ? { requestIds: reviewRequestIds }
        : "skip"
    ) ?? 0;
  const allUnreadComments =
    useQuery(api.comments.allRequestsUnreadTotal, me?.isFinance ? {} : "skip") ?? 0;
  const reviewCount = review
    ? countWaiting(
        review.hod,
        review.budgetManager,
        review.director,
        review.financeHead,
        review.readyToPay
      )
    : 0;

  const mineCount = (myRequests ?? []).filter(
    (r) => requestFullyApproved(r) && !r.receipt
  ).length;

  const { tab, focus, thread, reopen } = useLocalSearchParams<{
    tab?: string;
    focus?: string;
    thread?: string;
    reopen?: string;
  }>();
  const focusReopenKey = typeof reopen === "string" ? reopen : undefined;
  const focusId = typeof focus === "string" && focus ? focus : undefined;
  const focusRequest = useQuery(
    api.requests.get,
    me?.profile && focusId ? { requestId: focusId } : "skip"
  );
  const focusResolving =
    me?.profile != null &&
    focusId !== undefined &&
    (focusRequest === undefined || myRequests === undefined);
  const focusInPast =
    focusRequest != null &&
    myRequests != null &&
    focusRequest.requesterEmail === me?.email &&
    !myRequests.some((r) => r._id === focusRequest._id);
  const pastRequest = focusInPast ? focusRequest : null;
  const linkedTab =
    focusInPast && (tab === undefined || tab === "mine")
      ? "past"
      : typeof tab === "string"
        ? tab
        : undefined;

  const segments = [
    {
      key: "mine",
      label: "Mine",
      badge: mineCount > 0 ? mineCount : undefined,
      messageBadge: myUnreadComments > 0 ? myUnreadComments : undefined,
    },
    ...(requestYears?.hasPast || focusInPast ? [{ key: "past", label: "Past" }] : []),
    ...(me?.isApprover || requestYears?.reviewedBefore
      ? [
          {
            key: "review",
            label: "Review",
            badge: reviewCount > 0 ? reviewCount : undefined,
            messageBadge: reviewUnreadComments > 0 ? reviewUnreadComments : undefined,
          },
        ]
      : []),
    ...(me?.isFinance
      ? [
          {
            key: "all",
            label: "All",
            messageBadge: allUnreadComments > 0 ? allUnreadComments : undefined,
          },
        ]
      : []),
    { key: "bank", label: "Bank" },
  ];

  const threadLinkKey = threadDeepLinkKey(focusId, thread, focusReopenKey);
  const [openedThreadLink, setOpenedThreadLink] = useState<string | null>(null);
  const focusThread = threadLinkKey !== null && threadLinkKey !== openedThreadLink;
  const onFocusThreadOpened = useCallback(
    () => setOpenedThreadLink(threadLinkKey),
    [threadLinkKey]
  );
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- external param sync
    if (linkedTab !== undefined && !focusResolving) setActive(linkedTab);
  }, [linkedTab, reopen, focusResolving]);
  const markReadForRequest = useMutation(api.notifications.markReadForRequest);
  useEffect(() => {
    if (focusId) {
      void markReadForRequest({ requestId: focusId as Id<"requests"> }).catch(() => {});
    }
  }, [focusId, markReadForRequest]);
  const landingKnown =
    myRequests !== undefined && (!me?.isApprover || review !== undefined);
  const landing = landingKnown
    ? reviewCount > 0 && mineCount === 0
      ? "review"
      : "mine"
    : null;
  useEffect(() => {
    if (active !== null || landing === null || linkedTab !== undefined || focusResolving) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- picks the landing segment once, when the counts arrive; after that the user's choice stands
    setActive(landing);
  }, [active, landing, linkedTab, focusResolving]);
  const wanted = active ?? (focusResolving ? null : linkedTab ?? landing);
  const activeSegment =
    wanted !== null && segments.some((s) => s.key === wanted) ? wanted : "mine";

  const departmentNames = (structure?.departments ?? []).map((d) => d.name);
  const myAssignments = me?.profile?.assignments ?? [];
  const defaultDepartment =
    myAssignments.find((a) => a.role === HEAD_OF_DEPARTMENT && a.department)
      ?.department ??
    myAssignments.find((a) => a.department)?.department ??
    (structure?.departments ?? []).find((d) =>
      (me?.profile?.divisions ?? []).includes(d.division)
    )?.name ??
    "";

  const directorThreshold = directorThresholdOr(structure?.directorApprovalThreshold);

  const [newRequestOpen, setNewRequestOpen] = useState(false);
  const [requestPrefill, setRequestPrefill] = useState<RequestPrefill | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const openNewRequest = () => { setRequestPrefill(null); setNewRequestOpen(true); };

  const showMakeRequest = me?.profile != null;

  const loadMoreRef = useRef<(() => void) | null>(null);
  const pastLoadMoreRef = useRef<(() => void) | null>(null);
  const reviewLoadMoreRef = useRef<(() => void) | null>(null);

  if (me === undefined) return <Screen><LoadingState /></Screen>;

  if (me?.isCampusLeader) return <Redirect href="/attendance" />;

  if (me === null) {
    if (!focusId && typeof tab !== "string") return <Redirect href={HOME_LINKS.signedOut} />;
    return (
      <ChromeScreen>
        <SignInPrompt what={focusId ? "reimbursement request" : "page"} />
      </ChromeScreen>
    );
  }

  if (me.profile === null) {
    if (!focusId && typeof tab !== "string") return <Redirect href="/org" />;
    return (
      <ChromeScreen>
        <FadeInView>
          <Card>
            <Txt style={typography.section}>
              Welcome{me?.name ? `, ${me.name}` : ""}
            </Txt>
            <Muted>
              {isSowStaffAddress(me.email)
                ? `No role or department is assigned to ${me.email} for ${me.year} yet. Ask an admin (Data and IT or Human Resources) to set you up.`
                : staffOnlyMessage("Reimbursement", me)}
            </Muted>
            <FinanceSettingsButton year={me.year} />
            <Row>
              <Btn title="Sign out" variant="ghost" onPress={() => setConfirmingSignOut(true)} />
            </Row>
            <SignOutDialog
              visible={confirmingSignOut}
              onSignOut={() => {
                setConfirmingSignOut(false);
                void signOut();
              }}
              onClose={() => setConfirmingSignOut(false)}
            />
          </Card>
        </FadeInView>
      </ChromeScreen>
    );
  }

  if (wanted === null || requestYears === undefined) return <Screen><LoadingState /></Screen>;

  const renderAll = () => (
    <>
      <FinanceSettingsButton year={me.year} />
      <ExportRequestsCard currentYear={me.year} />
      <AllRequestsList
        loadMoreRef={loadMoreRef}
        focusId={focusId}
        focusThread={focusThread}
        focusReopenKey={focusReopenKey}
        onFocusThreadOpened={onFocusThreadOpened}
      />
    </>
  );

  const renderTab = (key: string) => {
    switch (key) {
      case "review":
        return (
          <ReadableColumn>
            {me.isFinance ? null : <FinanceSettingsButton year={me.year} />}
            <ReviewList
              focusId={focusId}
              focusThread={focusThread}
              focusReopenKey={focusReopenKey}
              onFocusThreadOpened={onFocusThreadOpened}
              loadMoreRef={reviewLoadMoreRef}
            />
          </ReadableColumn>
        );
      case "past":
        return (
          <PastRequests
            account={me.email}
            loadMoreRef={pastLoadMoreRef}
            linked={pastRequest}
            focusThread={focusThread}
            focusReopenKey={focusReopenKey}
            onFocusThreadOpened={onFocusThreadOpened}
            onResubmit={(p) => {
              setRequestPrefill(p);
              setNewRequestOpen(true);
              setActive("mine");
            }}
          />
        );
      case "all":
        return renderAll();
      case "bank":
        return (
          <ReadableColumn>
            <BankTab />
          </ReadableColumn>
        );
      default:
        return (
          <>
            <MyRequests
              departments={departmentNames}
              defaultDepartment={defaultDepartment}
              newOpen={newRequestOpen}
              prefill={requestPrefill}
              onResubmit={(p) => { setRequestPrefill(p); setNewRequestOpen(true); }}
              onNewClose={() => setNewRequestOpen(false)}
              directorThreshold={directorThreshold}
              focusId={focusId}
              focusThread={focusThread}
              focusReopenKey={focusReopenKey}
              onFocusThreadOpened={onFocusThreadOpened}
              onShowPast={requestYears?.hasPast ? () => setActive("past") : undefined}
            />
          </>
        );
    }
  };

  const tabs: PagerTab[] = segments.map((segment) => ({
    ...segment,
    render: () => renderTab(segment.key),
  }));

  return (
    <>
      <PagerScreen
        tabs={tabs}
        activeKey={activeSegment}
        onActiveKeyChange={setActive}
        fullWidth
        onEndReached={(key) => {
          if (key === "all") loadMoreRef.current?.();
          if (key === "past") pastLoadMoreRef.current?.();
          if (key === "review") reviewLoadMoreRef.current?.();
        }}
        header={{ title: "Reimbursements", icon: "receipt-outline" }}
        footer={
          showMakeRequest ? (
            <FooterAction
              title="+ Make request"
              onPress={openNewRequest}
              onInfo={() => setGuideOpen(true)}
            />
          ) : undefined
        }
        footerTabKey="mine"
      />
      <RequestGuideSheet
        visible={guideOpen}
        onClose={() => setGuideOpen(false)}
        directorThreshold={directorThreshold}
      />
    </>
  );
}
