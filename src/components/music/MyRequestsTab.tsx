import { MusicActionsMenu } from "@/components/music/MusicActionMenu";
import { Btn, EmptyState, LoadingState } from "@/components/ui";
import { usePagedQuery } from "@/hooks/usePagedQuery";
import { radius, spacing, useAppTheme } from "@/theme";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useConvexAuth, useQuery } from "convex/react";
import type { MutableRefObject } from "react";
import { memo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { api } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import {
  FilterChips,
  type MusicRequest,
  type MusicRowActions,
  MyRequestCard,
  PAGE_SIZE,
  type RequestFilter,
  SongDetailsSheet,
} from "./MusicRequestParts";

function PraiseManagersLine({
  managers,
}: {
  managers: { email: string; name: string }[] | null | undefined;
}) {
  const t = useAppTheme();
  if (!managers) return null;
  return (
    <View style={[styles.managersBox, t.surfaceEdge, { backgroundColor: t.card }]}>
      <Ionicons name="people-outline" size={18} color={t.primary} />
      <View style={styles.textColumn}>
        <Text style={{ color: t.text, fontSize: 13, fontWeight: "700" }}>
          Praise Managers
        </Text>
        <Text style={{ color: t.muted, fontSize: 13 }}>
          {managers.length
            ? `${managers.map((manager) => manager.name).join(", ")} review your requests.`
            : "None this year yet. Requests wait until an admin picks one."}
        </Text>
      </View>
    </View>
  );
}

// One of your requests. Memoised, and the list is a plain map, so a page
// loading below redraws only its own rows, not every card above it.
const MineRow = memo(function MineRow({
  request,
  onOpen,
  onEditRequest,
  onDeleteRequest,
  onRequestAgain,
}: MusicRowActions & {
  request: MusicRequest;
  onOpen: (request: MusicRequest) => void;
  onRequestAgain?: (request: Doc<"musicRequests">) => void;
}) {
  return (
    <MyRequestCard
      request={request}
      onPress={() => onOpen(request)}
      actions={
        request.status === "PENDING" && (onEditRequest || onDeleteRequest) ? (
          <MusicActionsMenu
            onEdit={() => onEditRequest?.(request)}
            onDelete={() => onDeleteRequest?.(request)}
          />
        ) : undefined
      }
      footer={
        request.status === "DECLINED" && onRequestAgain ? (
          <View style={styles.startAligned}>
            <Btn
              title="Request again"
              icon="refresh-outline"
              variant="tonal"
              onPress={() => onRequestAgain(request)}
            />
          </View>
        ) : undefined
      }
    />
  );
});

export const MyRequestsTab = ({
  onEditRequest,
  onDeleteRequest,
  onRequestAgain,
  loadMoreRef,
}: MusicRowActions & {
  onRequestAgain?: (request: Doc<"musicRequests">) => void;
  loadMoreRef?: MutableRefObject<(() => void) | null>;
} = {}) => {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const ready = !isLoading && isAuthenticated;
  const [filter, setFilter] = useState<RequestFilter>("ALL");
  const [details, setDetails] = useState<MusicRequest | null>(null);
  const managers = useQuery(api.musicRequests.praiseManagers, ready ? {} : "skip");
  const mine = usePagedQuery(api.musicRequests.myRequestsPage, {
    args: (cursor) =>
      ready
        ? {
            paginationOpts: { numItems: PAGE_SIZE, cursor },
            ...(filter === "ALL" ? {} : { status: filter }),
          }
        : "skip",
    scopeKey: filter,
    rowsOf: (result) => result.page,
    keyOf: (row) => row._id,
    loadMoreRef,
    keepRowsWhileLoading: true,
  });
  return (
    <View style={styles.section}>
      <PraiseManagersLine managers={managers} />
      <FilterChips
        value={filter}
        onChange={setFilter}
        options={["ALL", "PENDING", "APPROVED", "DECLINED"]}
      />
      {mine.loadingFirstPage ? (
        <LoadingState />
      ) : mine.rows.length === 0 ? (
        filter === "ALL" ? (
          <EmptyState
            icon="musical-notes-outline"
            title="No song requests yet"
            message="The songs you request show here, with whether each one is approved."
          />
        ) : (
          <EmptyState
            icon="filter-outline"
            title={`No ${filter.toLowerCase()} song requests`}
            message="Pick All to see every song you've asked for."
          />
        )
      ) : (
        <View style={styles.list}>
          {mine.rows.map((item) => (
            <MineRow
              key={item._id}
              request={item}
              onOpen={setDetails}
              onEditRequest={onEditRequest}
              onDeleteRequest={onDeleteRequest}
              onRequestAgain={onRequestAgain}
            />
          ))}
        </View>
      )}
      {mine.loadingMore ? <LoadingState /> : null}
      <SongDetailsSheet request={details} onClose={() => setDetails(null)} />
    </View>
  );
};

const styles = StyleSheet.create({
  managersBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  section: { gap: 10 },
  textColumn: { flex: 1, gap: 2 },
  list: { gap: 12 },
  startAligned: { alignItems: "flex-start" },
});
