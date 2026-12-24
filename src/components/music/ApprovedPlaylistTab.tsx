import { MusicActionsMenu } from "@/components/music/MusicActionMenu";
import {
  PAGER_PAGE_CONTENT,
  usePagerFooterClearance,
  usePagerTopBarInset,
} from "@/components/PagerScreen";
import { EmptyState, LoadingState } from "@/components/ui";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { usePagedQuery } from "@/hooks/usePagedQuery";
import { spokenState } from "@/components/ui/spokenState";
import { radius, spacing, useAppTheme } from "@/theme";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useConvexAuth } from "convex/react";
import { memo, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { api } from "../../../convex/_generated/api";
import {
  type MusicRequest,
  type MusicRowActions,
  PAGE_SIZE,
  shareLink,
  SongArtwork,
  SongDetailsSheet,
} from "./MusicRequestParts";

type SortOption =
  | "title-asc"
  | "title-desc"
  | "artist-asc"
  | "artist-desc"
  | "approved-desc"
  | "release-desc";

const SORT_OPTIONS: { key: SortOption; label: string }[] = [
  { key: "title-asc", label: "Song name (A–Z)" },
  { key: "title-desc", label: "Song name (Z–A)" },
  { key: "artist-asc", label: "Artist (A–Z)" },
  { key: "artist-desc", label: "Artist (Z–A)" },
  { key: "approved-desc", label: "Recently approved" },
  { key: "release-desc", label: "Release date (newest)" },
];

// The next page loads when the end of the list is this many screens away.
const LOAD_AHEAD_SCREENS = 1;

const EMPTY_SONGS: MusicRequest[] = [];
const songKey = (song: MusicRequest) => song._id;

// Memoised with no props, so a row's divider isn't redrawn each time the list
// moves its window.
const SongDivider = memo(function SongDivider() {
  const t = useAppTheme();
  return <View style={[styles.musicDivider, { backgroundColor: t.inputBackground }]} />;
});

// One approved song. Memoised: the list redraws a row only when its song or
// what it can do changes, not on every keystroke in the search box or every
// page that loads below it.
const SongRow = memo(function SongRow({
  song,
  onOpen,
  onEdit,
  onDelete,
  actions,
}: {
  song: MusicRequest;
  onOpen: (song: MusicRequest) => void;
  onEdit?: (song: MusicRequest) => void;
  onDelete?: (song: MusicRequest) => void;
  actions: boolean;
}) {
  const t = useAppTheme();
  return (
    <View style={styles.songLine}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${song.title} by ${song.artist}, details`}
        onPress={() => onOpen(song)}
        onLongPress={() => song.link && shareLink(song.link)}
        style={({ pressed }) => [
          styles.musicSongRow,
          { flex: 1 },
          pressed && { opacity: 0.65 },
        ]}
      >
        <SongArtwork key={song.albumArtUrl ?? "no-artwork"} url={song.albumArtUrl} />

        <View style={styles.musicSongDetails}>
          <Text numberOfLines={2} style={[styles.musicSongTitle, { color: t.text }]}>
            {song.title}
          </Text>

          <Text numberOfLines={1} style={{ color: t.faint, fontSize: 13 }}>
            {song.artist}
          </Text>
        </View>

        <Ionicons name="chevron-forward" size={18} color={t.faint} />
      </Pressable>

      {actions && (
        <MusicActionsMenu onEdit={() => onEdit?.(song)} onDelete={() => onDelete?.(song)} />
      )}
    </View>
  );
});

export const ApprovedPlaylistTab = ({
  onEditRequest,
  onDeleteRequest,
}: MusicRowActions = {}) => {
  const t = useAppTheme();
  const topInset = usePagerTopBarInset();
  const footerClearance = usePagerFooterClearance();
  const { isAuthenticated, isLoading } = useConvexAuth();

  const [search, setSearch] = useState("");
  const searching = useDebouncedValue(search.trim(), 300);
  const [sortBy, setSortBy] = useState<SortOption>("title-asc");
  const [sortOpen, setSortOpen] = useState(false);
  const [details, setDetails] = useState<MusicRequest | null>(null);
  const ready = !isLoading && isAuthenticated;

  const songs = usePagedQuery(api.musicRequests.approvedPage, {
    args: (cursor) =>
      ready
        ? {
            paginationOpts: { numItems: PAGE_SIZE, cursor },
            sort: sortBy,
            ...(searching ? { search: searching } : {}),
          }
        : "skip",
    scopeKey: `${sortBy}|${searching}`,
    rowsOf: (result) => result.page,
    keyOf: (row) => row._id,
    keepRowsWhileLoading: true,
  });
  const hasActions = Boolean(onEditRequest || onDeleteRequest);
  const renderSong = ({ item }: { item: MusicRequest }) => (
    <SongRow
      song={item}
      onOpen={setDetails}
      onEdit={hasActions ? onEditRequest : undefined}
      onDelete={hasActions ? onDeleteRequest : undefined}
      actions={hasActions}
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      {/* FIXED SEARCH AND SORT */}
      <View
        style={[
          styles.column,
          {
            paddingTop: topInset + spacing.md,
            paddingHorizontal: spacing.lg,
            paddingBottom: spacing.sm,
            gap: spacing.sm,
          },
        ]}
      >
        <View style={styles.musicSearchRow}>
          <View
            style={[
              styles.search,
              styles.musicSearchField,
              { backgroundColor: t.inputBackground },
            ]}
          >
            <Ionicons name="search-outline" size={18} color={t.faint} />

            <TextInput
              style={[styles.searchInput, { color: t.text }]}
              value={search}
              onChangeText={setSearch}
              placeholder="Search songs or artists"
              placeholderTextColor={t.faint}
              accessibilityLabel="Search approved songs"
            />

            {!!search && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                onPress={() => setSearch("")}
              >
                <Ionicons name="close-circle" size={19} color={t.faint} />
              </Pressable>
            )}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sort approved songs"
            {...spokenState({ expanded: sortOpen })}
            onPress={() => setSortOpen((value) => !value)}
            style={[styles.sortButton, { backgroundColor: t.inputBackground }]}
          >
            <Ionicons name="options-outline" size={21} color={t.text} />
          </Pressable>
        </View>

        {sortOpen && (
          <View
            style={[styles.sortMenu, { backgroundColor: t.inputBackground }]}
          >
            <Text style={[styles.sortHeading, { color: t.text }]}>Sort by</Text>

            {SORT_OPTIONS.map((option) => (
              <Pressable
                key={option.key}
                accessibilityRole="radio"
                {...spokenState({
                  checked: sortBy === option.key,
                })}
                onPress={() => {
                  setSortBy(option.key);
                  setSortOpen(false);
                }}
                style={styles.sortOption}
              >
                <Text style={{ color: t.text, flex: 1 }}>{option.label}</Text>

                {sortBy === option.key && (
                  <Ionicons name="checkmark" size={18} color={t.success} />
                )}
              </Pressable>
            ))}
          </View>
        )}
      </View>

      {/* THE SONG LIST: it scrolls itself, so only the rows near the screen are drawn */}
      <FlatList
        style={styles.fill}
        contentContainerStyle={[
          styles.column,
          { paddingHorizontal: spacing.lg, paddingBottom: footerClearance },
        ]}
        data={songs.loadingFirstPage ? EMPTY_SONGS : songs.rows}
        keyExtractor={songKey}
        renderItem={renderSong}
        ItemSeparatorComponent={SongDivider}
        ListHeaderComponent={
          songs.loadingFirstPage || (songs.rows.length === 0 && !searching) ? undefined : (
            <View style={styles.musicMetaRow}>
              <Text style={{ color: t.faint, fontSize: 12 }}>
                {searching
                  ? "BEST MATCHES"
                  : SORT_OPTIONS.find((option) => option.key === sortBy)?.label.toUpperCase()}
              </Text>
            </View>
          )
        }
        ListEmptyComponent={
          songs.loadingFirstPage ? (
            <LoadingState />
          ) : searching ? (
            <Text style={{ color: t.faint }}>No matching songs.</Text>
          ) : (
            <EmptyState
              icon="musical-notes-outline"
              title="No songs approved yet"
              message="Songs show here once a Praise Manager approves them."
            />
          )
        }
        ListFooterComponent={songs.loadingMore ? <LoadingState /> : undefined}
        onEndReached={songs.loadMore}
        onEndReachedThreshold={LOAD_AHEAD_SCREENS}
        initialNumToRender={12}
        // Rows a few screens either side, not the default ten: fewer cells for
        // the list to update as it scrolls.
        windowSize={9}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      />
      <SongDetailsSheet request={details} onClose={() => setDetails(null)} />
    </View>
  );
};


const styles = StyleSheet.create({
  musicSearchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  musicSearchField: { flex: 1, marginTop: 0, marginBottom: 0 },
  sortButton: {
    height: 44,
    width: 44,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  sortMenu: { borderRadius: radius.md, padding: spacing.sm, gap: 2 },
  sortHeading: { fontWeight: "700", padding: spacing.sm },
  sortOption: {
    flexDirection: "row",
    alignItems: "center",
    padding: spacing.sm,
    minHeight: 42,
  },
  musicMetaRow: {
    marginBottom: spacing.md,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.sm,
  },
  songLine: { flexDirection: "row", alignItems: "center" },
  musicSongRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: 9,
  },
  musicSongDetails: { flex: 1, gap: 3 },
  musicSongTitle: { fontSize: 14, fontWeight: "600" },
  musicDivider: { height: StyleSheet.hairlineWidth },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    minHeight: 44,
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
  },
  // The bar's full height, so the whole bar takes the tap (the text alone was 18pt).
  searchInput: { flex: 1, alignSelf: "stretch", fontSize: 15 },
  fill: { flex: 1 },
  // The pager's other tabs sit in its readable column; this one scrolls
  // itself, so it takes the same width (PagerScreen, styles.page).
  column: {
    width: "100%",
    maxWidth: PAGER_PAGE_CONTENT.maxWidth,
    alignSelf: "center",
  },
});
