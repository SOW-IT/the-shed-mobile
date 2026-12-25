import { useQuery } from "convex/react";
import { MutableRefObject, useCallback, useEffect, useRef, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import {
  requestCompleted,
  requestCreatedAt,
  requestDisplayStatus,
  requestStaffYear,
} from "../../shared/flow";
import { api } from "../../convex/_generated/api";
import { Doc } from "../../convex/_generated/dataModel";
import { spacing } from "@/theme";
import { RequestCard } from "@/components/RequestCard";
import { useRequestUnreadCounts } from "@/hooks/useRequestUnreadCounts";
import { useRequestStepActors } from "@/hooks/useRequestStepActors";
import { EarlierYears, useEarlierYears } from "@/components/EarlierYears";
import { ReceiptFilesNote } from "@/components/ReceiptFilesNote";
import {
  EmptyState,
  FadeInView,
  Grid,
  LoadingState,
  SectionTitle,
  Segmented,
  SowSpinner,
  stagger,
} from "@/components/ui";

const PAGE_SIZE = 20;

const STATUS_PRIORITY: Record<string, number> = {
  "AWAITING PAYMENT": 0,
  "AWAITING RECEIPT": 1,
  "AWAITING APPROVAL": 2,
  DECLINED: 3,
  PAID: 4,
};

const sortRequests = (
  list: Doc<"requests">[],
  unread: Record<string, number>
): Doc<"requests">[] =>
  [...list].sort((a, b) => {
    const ua = unread[a._id] ?? 0;
    const ub = unread[b._id] ?? 0;
    if (ua !== ub) return ub - ua;
    const pa = STATUS_PRIORITY[requestDisplayStatus(a)] ?? 9;
    const pb = STATUS_PRIORITY[requestDisplayStatus(b)] ?? 9;
    if (pa !== pb) return pa - pb;
    return b._creationTime - a._creationTime;
  });

export const AllRequestsList = ({
  loadMoreRef,
  focusId,
  focusThread = false,
  focusReopenKey,
  onFocusThreadOpened,
}: {
  focusId?: string;
  focusThread?: boolean;
  focusReopenKey?: string;
  onFocusThreadOpened?: () => void;
  loadMoreRef?: MutableRefObject<(() => void) | null>;
}) => {
  const requests = useQuery(api.requests.allRequests, {});
  const unread = useRequestUnreadCounts(requests?.map((r) => r._id));
  const [pickedFilter, setFilter] = useState<"ongoing" | "completed" | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- opening a link to another request clears the filter so that request shows
    setFilter(null);
  }, [focusId]);
  const focused = focusId ? requests?.find((request) => request._id === focusId) : undefined;
  const filter =
    pickedFilter ??
    (focused
      ? requestCompleted(focused)
        ? "completed"
        : "ongoing"
      : "ongoing");

  const isCompleted = filter === "completed";
  const filtered = sortRequests(
    (requests ?? []).filter((request) =>
      isCompleted ? requestCompleted(request) : !requestCompleted(request)
    ),
    unread
  );

  const [visible, setVisible] = useState(PAGE_SIZE);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset paging on filter change
    setVisible(PAGE_SIZE);
  }, [filter]);

  const focusIndex = focused ? filtered.findIndex((request) => request._id === focused._id) : -1;
  const shown = filtered.slice(0, Math.max(visible, focusIndex + 1));
  const hasMore = filtered.length > shown.length;
  const stepActorsOf = useRequestStepActors(isCompleted ? undefined : shown.map((r) => r._id));

  // From what's shown, not `visible`: a link to a request far down shows more than that.
  const count = shown.length;
  const loadMore = useCallback(() => setVisible(count + PAGE_SIZE), [count]);
  // On a wide screen a page can end above the bottom, with nothing to scroll for the next one.
  const { height: windowHeight } = useWindowDimensions();
  const page = `${filter} ${count}`;
  const [measured, setMeasured] = useState({ page: "", height: 0 });
  const shortOfScreen = measured.page === page && measured.height < windowHeight;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- how tall a page is, is only known once it's laid out
    if (shortOfScreen && hasMore) loadMore();
  }, [shortOfScreen, hasMore, loadMore]);
  const earlierLoadMoreRef = useRef<(() => void) | null>(null);
  const showEarlier = isCompleted && requests != null && !hasMore;
  const earlier = useEarlierYears(api.requests.earlierAll, {
    enabled: showEarlier,
    exclude: (requests ?? []).map((r) => r._id),
    keep: requestCompleted,
    yearOf: requestStaffYear,
    newestOf: requestCreatedAt,
    loadMoreRef: earlierLoadMoreRef,
  });
  useEffect(() => {
    if (!loadMoreRef) return;
    loadMoreRef.current = hasMore
      ? loadMore
      : showEarlier
        ? () => earlierLoadMoreRef.current?.()
        : null;
    return () => {
      loadMoreRef.current = null;
    };
  }, [loadMoreRef, hasMore, loadMore, showEarlier]);

  return (
    <>
      <Segmented
        segments={[
          { key: "ongoing", label: "Ongoing" },
          { key: "completed", label: "Completed" },
        ]}
        active={filter}
        onChange={(key) => setFilter(key as "ongoing" | "completed")}
      />
      <SectionTitle chip={filtered.length}>Requests</SectionTitle>
      {requests == null ? (
        <LoadingState />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="file-tray-outline"
          title={`No ${filter} requests`}
        />
      ) : (
        <View onLayout={(e) => setMeasured({ page, height: e.nativeEvent.layout.height })}>
          <Grid minColumnWidth={380}>
            {shown.map((request, index) => {
              const card = (
                <RequestCard
                  request={request}
                  showRequester
                  collapsible={isCompleted}
                  unread={unread[request._id] ?? 0}
                  stepActors={isCompleted ? undefined : stepActorsOf(request._id)}
                  autoExpand={request._id === focusId}
                  autoOpenThread={request._id === focusId && focusThread}
                  deepLinkOpenKey={request._id === focusId ? focusReopenKey : undefined}
                  onAutoOpenThread={request._id === focusId ? onFocusThreadOpened : undefined}
                />
              );
              return index < PAGE_SIZE ? (
                <FadeInView key={request._id} delay={stagger(index)}>
                  {card}
                </FadeInView>
              ) : (
                <View key={request._id}>{card}</View>
              );
            })}
          </Grid>
        </View>
      )}
      {hasMore && (
        <View style={{ alignItems: "center", paddingVertical: spacing.md }}>
          <SowSpinner size={36} />
        </View>
      )}
      {showEarlier ? (
        <EarlierYears
          groups={earlier.groups}
          hasMore={earlier.hasMore}
          loadingMore={earlier.loadingMore}
          onLoadMore={earlier.loadMore}
          note={(years) => <ReceiptFilesNote years={years} />}
          renderRows={(rows) => (
            <Grid minColumnWidth={380}>
              {rows.map((request) => (
                <RequestCard key={request._id} request={request} showRequester collapsible />
              ))}
            </Grid>
          )}
        />
      ) : null}
    </>
  );
};
