import { GOLF_TITLE } from "@/lib/games/leaderboardMenu";
import { useOffline } from "@/hooks/useOffline";
import { PagerCarousel } from "@/components/PagerCarousel";
import type { PagerTab } from "@/components/PagerScreen";
import { Card, EmptyState, LoadingState, LoadMoreFooter, Segmented, styles as shared } from "@/components/ui";
import { usePagedQuery } from "@/hooks/usePagedQuery";
import { useBests } from "@/lib/games/gameStorage";
import { coinsWaiting, logoScrollX, placeLine } from "@/lib/games/leaderboardHub";
import { ordinal } from "../../../shared/coins";
import { worldColours } from "@/worldColours";
import { leaderboardDate, leaderboardName, withRanks } from "@/lib/games/leaderboardRanks";
import { radius, spacing, typography, useAppTheme } from "@/theme";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useConvexAuth, useQuery } from "convex/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance, type ViewStyle } from "react-native";
import { api } from "../../../convex/_generated/api";
import { GAME_ICONS } from "./gameIcons";
import { Podium } from "./Podium";
import { showSong, useShownSong } from "@/lib/games/songBoard";
import {
  BEAT_SONG_IDS,
  bestOnGame,
  BOARD_VERSIONS,
  boardsOf,
  boardTitle,
  CURRENT_GAME_VERSION,
  GAME_IDS,
  GAME_INFO,
  songBoard,
  SONG_TITLES,
  versionLabel,
  type GameId,
  type GameVersion,
  type ScoreGameId,
} from "../../../shared/games";

const { hud } = worldColours;

/** Rows per page; "Load more" fetches the next page until every score is shown. */
const PAGE_SIZE = 25;

/** The last place the hub counts to (the server's HUB_RANK_LIMIT); past it a row says "100+". */
const HUB_RANK_LIMIT = 100;

const songSegments = BEAT_SONG_IDS.map((song) => ({ key: song, label: SONG_TITLES[song], accessibilityLabel: `${SONG_TITLES[song]} leaderboard` }));

const versionSegments = (game: ScoreGameId) =>
  BOARD_VERSIONS[game].map((version) => ({
    key: String(version),
    label: versionLabel(game, version),
    accessibilityLabel: `${boardTitle(game)} ${versionLabel(game, version)} leaderboard`,
  }));

const OfflineNote = ({ testID }: { testID: string }) => {
  const t = useAppTheme();
  return (
    <View style={[styles.device, { backgroundColor: t.ghost }]} testID={testID}>
      <Text style={[typography.caption, { color: t.text }]}>
        You&apos;re offline. Your scores are saved on this device until you&apos;re back online.
      </Text>
    </View>
  );
};

const Board = ({ game, version }: { game: ScoreGameId; version: GameVersion }) => {
  const t = useAppTheme();
  const { isAuthenticated } = useConvexAuth();
  const offline = useOffline();
  const bests = useBests();
  const me = useQuery(api.gameScores.myLeaderboardPlace, { game, version });
  // Asked for along with the rows, so the podium doesn't push them down once they're showing.
  const podium = useQuery(api.gameScores.podium, { game, version });
  const { rows, hasMore, loadMore, loadingFirstPage, loadingMore } = usePagedQuery(api.gameScores.leaderboardPage, {
    scopeKey: `leaderboard:${game}:v${version}:${isAuthenticated ? "signed-in" : "signed-out"}`,
    args: (cursor) => ({ game, version, paginationOpts: { numItems: PAGE_SIZE, cursor } }),
    rowsOf: (result) => result.page,
    keyOf: (row) => row.id,
  });
  const ranked = useMemo(() => withRanks(rows), [rows]);
  if (loadingFirstPage || podium === undefined || me === undefined) {
    if (!offline) return <LoadingState />;
    return (
      <EmptyState
        icon="cloud-offline-outline"
        title="You're offline"
        message={
          bests[game] > 0
            ? `Your best on this device is ${bests[game].toLocaleString()}. The board shows when you're back online.`
            : "Your scores are saved on this device until you're back online."
        }
      />
    );
  }
  return (
    <View style={styles.boardTight}>
      {offline ? <OfflineNote testID="leaderboard-offline" /> : null}
      <Podium game={game} version={version} />
      {me ? (
        // One slim row: the label, your best, and your place as "2nd", so the list starts sooner.
        <Card style={styles.mine}>
          <View style={styles.mineRow} testID="leaderboard-mine">
            <Text style={[typography.label, styles.mineLabel, { color: t.muted }]}>Your best</Text>
            <Text style={[typography.headline, styles.figure, { color: t.text }]} testID="leaderboard-mine-score">
              {me.score.toLocaleString()}
            </Text>
            <View style={[styles.place, { backgroundColor: t.primarySoft }]}>
              <Text style={[typography.label, { color: t.text }]} testID="leaderboard-mine-place">
                {me.rank === null ? "Outside the top 500" : ordinal(me.rank)}
              </Text>
            </View>
          </View>
        </Card>
      ) : null}
      {ranked.length === 0 ? (
        version === CURRENT_GAME_VERSION[game] ? (
          <EmptyState icon="trophy-outline" title="No scores yet" message="Play a run to be first on the board." />
        ) : (
          // An older version's board takes no more runs.
          <EmptyState icon="trophy-outline" title="No scores" message="Nobody scored on this version of the game." />
        )
      ) : (
        <Card style={styles.list}>
          {ranked.map((row, index) => {
            const date = leaderboardDate(row.playedAt);
            return (
              <View
                key={row.id}
                style={[
                  styles.row,
                  index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.separator },
                ]}
                testID="leaderboard-row"
              >
                <View style={[styles.rank, { backgroundColor: row.rank <= 3 ? t.accentSoft : t.ghost }]}>
                  <Text style={[typography.label, { color: row.rank <= 3 ? t.accent : t.muted }]}>{row.rank}</Text>
                </View>
                <View style={styles.who}>
                  <Text style={[typography.body, { color: t.text }, row.isMe && styles.me]} numberOfLines={1}>
                    {leaderboardName(row)}
                  </Text>
                  {date ? (
                    <Text style={[typography.caption, { color: t.muted }]} testID="leaderboard-date">
                      {date}
                    </Text>
                  ) : null}
                </View>
                <Text style={[typography.headline, { color: t.text }]}>{row.score.toLocaleString()}</Text>
              </View>
            );
          })}
        </Card>
      )}
      <LoadMoreFooter
        loadingMore={loadingMore}
        hasMore={hasMore}
        onLoadMore={loadMore}
        label="Load more"
        end={
          ranked.length > PAGE_SIZE ? (
            <Text style={[typography.caption, styles.end, { color: t.faint }]}>That&apos;s everyone.</Text>
          ) : null
        }
      />
    </View>
  );
};

const GamePage = ({ game }: { game: GameId }) => {
  const t = useAppTheme();
  const song = useShownSong();
  const board = game === "beat" ? songBoard(song) : game;
  const [version, setVersion] = useState<GameVersion>(CURRENT_GAME_VERSION[board]);
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      style={{ backgroundColor: t.background }}
      contentContainerStyle={[shared.scroll, styles.page, styles.gamePage]}
      testID={`leaderboard-page-${game}`}
    >
      {game === "beat" ? (
        <View testID="leaderboard-songs">
          <Segmented
            pill
            segments={songSegments}
            active={song}
            onChange={(key) => {
              const picked = BEAT_SONG_IDS.find((id) => id === key);
              if (picked) showSong(picked);
            }}
          />
        </View>
      ) : null}
      {BOARD_VERSIONS[board].length > 1 ? (
        <Segmented
          pill
          segments={versionSegments(board)}
          active={String(version)}
          onChange={(key) => {
            const picked = BOARD_VERSIONS[board].find((v) => String(v) === key);
            setVersion(picked ?? CURRENT_GAME_VERSION[board]);
          }}
        />
      ) : null}
      <Board key={`${board}:${version}`} game={board} version={version} />
    </ScrollView>
  );
};

/**
 * The hub: every game on one list, each with who leads it and your place.
 * The rows only, so the screen and the World's arcade panel each scroll them
 * their own way. Built from GAME_IDS, so a new game is a new row.
 */
const GOLF_BOARDS = "Today's Hole, 9 Holes, 18 Holes";

export const LeaderboardHub = ({ onGame }: { onGame: (game: GameId | "golf") => void }) => {
  const t = useAppTheme();
  const { isAuthenticated } = useConvexAuth();
  const offline = useOffline();
  // Offline these keep the last answer they had, if the hub was open before.
  const hub = useQuery(api.gameScores.hub, {});
  const places = useQuery(api.gameScores.myPlaces, isAuthenticated ? {} : "skip");
  const bests = useBests();
  return (
    <View style={styles.boardGap} testID="leaderboard-hub">
      {offline ? <OfflineNote testID="leaderboard-hub-offline" /> : null}
      <Card style={styles.list}>
        {GAME_IDS.map((game, index) => {
          const boards = boardsOf(game);
          const row = boards.length === 1 ? hub?.find((entry) => entry.game === boards[0]) : undefined;
          const deviceBest = bestOnGame(bests, game);
          // Named as on the board's own rows: in full, whatever the World's Names setting (leaderboardName). Only the podium's figures follow that setting.
          const leaderName = row?.leader ? leaderboardName({ name: row.leader.name, isMe: false }) : null;
          const leaderScore = row?.leader ? row.leader.score.toLocaleString() : null;
          const leader = boards.length > 1
            ? boards.map(boardTitle).join(", ")
            : leaderName
            ? `${leaderName}, ${leaderScore}`
            : row
              ? "No scores yet"
              : !offline
                ? "…"
                : deviceBest > 0
                  ? `Your best on this device: ${deviceBest.toLocaleString()}`
                  : "Scores show when you're back online";
          const waiting = row ? coinsWaiting(row.entries, row.needed) : null;
          const mine = isAuthenticated ? placeLine(places, game, HUB_RANK_LIMIT) : null;
          const said = [GAME_INFO[game].title, row?.leader ? `Leader: ${leader}` : leader, mine, waiting && `${waiting} for coins`];
          return (
            <Pressable
              key={game}
              onPress={() => onGame(game)}
              accessibilityRole="button"
              accessibilityLabel={said.filter(Boolean).join(". ")}
              testID={`leaderboard-hub-${game}`}
              style={({ pressed }) => [
                styles.hubRow,
                index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.separator },
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.hubIcon, { backgroundColor: t.accentSoft }]}>
                <Ionicons name={GAME_ICONS[game]} size={19} color={t.accent} />
              </View>
              <View style={styles.who}>
                <View style={styles.hubTitle}>
                  <Text style={[typography.headline, styles.hubLineText, { color: t.text }]} numberOfLines={1}>
                    {GAME_INFO[game].title}
                  </Text>
                  {mine ? (
                    <View style={[styles.place, { backgroundColor: mine.startsWith("You") ? t.primarySoft : t.ghost }]}>
                      <Text style={[typography.label, { color: t.text }]} testID={`leaderboard-hub-place-${game}`}>
                        {mine}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <View style={styles.hubLine}>
                  {row?.leader ? <Ionicons name="trophy" size={12} color={t.accent} /> : null}
                  <Text style={[typography.caption, styles.hubLineText, { color: t.muted }]} numberOfLines={1} testID={`leaderboard-hub-leader-${game}`}>
                    {leaderName ?? leader}
                  </Text>
                  {leaderScore ? (
                    <Text style={[typography.caption, styles.hubScore, { color: t.text }]} testID={`leaderboard-hub-leader-score-${game}`}>
                      {leaderScore}
                    </Text>
                  ) : null}
                </View>
                {waiting ? (
                  <View style={styles.hubLine}>
                    <Ionicons name="hourglass-outline" size={12} color={t.faint} />
                    <Text style={[typography.caption, styles.hubLineText, { color: t.faint }]} numberOfLines={1} testID={`leaderboard-hub-waiting-${game}`}>
                      {waiting} for coins
                    </Text>
                  </View>
                ) : null}
              </View>
              <Ionicons name="chevron-forward" size={18} color={t.faint} />
            </Pressable>
          );
        })}
        <Pressable
          onPress={() => onGame("golf")}
          accessibilityRole="button"
          accessibilityLabel={`${GOLF_TITLE}. ${GOLF_BOARDS}`}
          testID="leaderboard-hub-golf"
          style={({ pressed }) => [styles.hubRow, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.separator }, pressed && styles.pressed]}
        >
          <View style={[styles.hubIcon, { backgroundColor: t.accentSoft }]}>
            <Ionicons name="golf" size={19} color={t.accent} />
          </View>
          <View style={styles.who}>
            <View style={styles.hubTitle}>
              <Text style={[typography.headline, styles.hubLineText, { color: t.text }]} numberOfLines={1}>
                {GOLF_TITLE}
              </Text>
            </View>
            <View style={styles.hubLine}>
              <Text style={[typography.caption, styles.hubLineText, { color: t.muted }]} numberOfLines={1}>
                {GOLF_BOARDS}
              </Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={t.faint} />
        </Pressable>
      </Card>
    </View>
  );
};

/**
 * On the web a sideways drag across the boards is the pager's, not a gesture
 * of the browser's own; up and down still scroll the board.
 */
const sidewaysIsOurs = (Platform.OS === "web" ? { touchAction: "pan-y" } : null) as ViewStyle | null;

/** A logo's tap target: never smaller than 44pt, whatever the number of games. */
const LOGO = 44;
const LOGO_GAP = spacing.xs;
const LOGO_PAD = spacing.sm;

/**
 * Every game's logo in a row, the board's own lit and the rest dimmed; a tap
 * opens that game's board. Built from GAME_IDS, so a new game is a new logo.
 * When they don't all fit the row scrolls sideways, keeping this board's in view.
 */
const GameLogos = ({ game, onGame }: { game: GameId; onGame: (game: GameId) => void }) => {
  const t = useAppTheme();
  const row = useRef<ScrollViewInstance>(null);
  const width = useRef(0);
  const centre = useCallback(
    (animated: boolean) => {
      if (width.current > 0) row.current?.scrollTo({ x: logoScrollX(game, width.current, LOGO, LOGO_GAP, LOGO_PAD), animated });
    },
    [game]
  );
  useEffect(() => centre(true), [centre]);
  return (
    <ScrollView
      ref={row}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.logos}
      contentContainerStyle={styles.logoRow}
      onLayout={(e) => {
        width.current = e.nativeEvent.layout.width;
        centre(false);
      }}
      // On a phone the row's content can be measured after its own size; scrolling before then goes nowhere.
      onContentSizeChange={() => centre(false)}
      testID="leaderboard-logos"
    >
      {GAME_IDS.map((id) => {
        const on = id === game;
        return (
          <Pressable
            key={id}
            onPress={() => onGame(id)}
            accessibilityRole="tab"
            accessibilityLabel={`${GAME_INFO[id].title} leaderboard`}
            aria-selected={on}
            testID={`leaderboard-logo-${id}`}
            style={({ pressed }) => [styles.logo, !on && styles.logoOff, pressed && styles.pressed]}
          >
            <View style={[on ? styles.logoOnCircle : styles.logoCircle, { backgroundColor: on ? t.accentSoft : t.ghost }]}>
              <Ionicons name={GAME_ICONS[id]} size={on ? 20 : 17} color={on ? t.accent : t.muted} />
            </View>
            <View style={[styles.logoMark, { backgroundColor: on ? t.accent : "transparent" }]} />
          </Pressable>
        );
      })}
    </ScrollView>
  );
};

/**
 * Play, for the title bar over a game's board: there, it takes no room from
 * the board itself. A 44pt target around a smaller pill, pulled in so the
 * title bar keeps its height. `glassy` is the World's dark glass panel.
 */
export const PlayButton = ({ title, onPlay, glassy = false }: { title: string; onPlay: () => void; glassy?: boolean }) => {
  const t = useAppTheme();
  // On the World's glass, the arcade's own orange; on the screen, the theme's primary button.
  const fill = glassy ? hud.accent : t.primary;
  const ink = glassy ? hud.onAccent : t.onPrimary;
  return (
    <Pressable
      onPress={onPlay}
      accessibilityRole="button"
      accessibilityLabel={`Play ${title}`}
      testID="leaderboard-play"
      style={({ pressed }) => [styles.playTarget, pressed && styles.pressed]}
    >
      <View style={[styles.play, { backgroundColor: fill }]}>
        <Ionicons name="play" size={15} color={ink} />
        <Text style={[typography.label, styles.playText, { color: ink }]}>Play</Text>
      </View>
    </Pressable>
  );
};

/**
 * One game's full board, with the others a swipe (or a tap on their logo) away.
 * The leaderboard's menu (LeaderboardMenu) shows this under its title bar.
 */
export const LeaderboardBoards = ({ game, onGame }: { game: GameId; onGame: (game: GameId) => void }) => {
  const tabs: PagerTab[] = useMemo(
    () =>
      GAME_IDS.map((id) => ({
        key: id,
        label: GAME_INFO[id].title,
        // Its own page per game, so a version chosen on one isn't carried to the next.
        render: () => <GamePage key={id} game={id} />,
      })),
    []
  );
  const choose = (key: string) => {
    const next = GAME_IDS.find((id) => id === key);
    if (next) onGame(next);
  };
  return (
    <View style={[styles.fill, sidewaysIsOurs]}>
      <GameLogos game={game} onGame={onGame} />
      <PagerCarousel tabs={tabs} activeKey={game} onActiveKeyChange={choose} renderPage={(tab) => tab.render()} />
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pressed: { opacity: 0.6 },
  page: { maxWidth: 640, paddingTop: spacing.md },
  boardGap: { gap: spacing.md },
  // A game's board packs its parts close, so more of the list fits.
  boardTight: { gap: spacing.sm },
  gamePage: { paddingTop: spacing.sm, gap: spacing.sm },
  mine: { paddingVertical: spacing.sm },
  mineRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  mineLabel: { flex: 1 },
  figure: { fontVariant: ["tabular-nums"] },
  playTarget: { minWidth: 44, height: 44, marginVertical: -5, alignItems: "center", justifyContent: "center" },
  play: { flexDirection: "row", alignItems: "center", gap: 5, height: 34, paddingLeft: 12, paddingRight: 14, borderRadius: radius.full },
  playText: { fontWeight: "800" },
  list: { paddingVertical: spacing.xs, gap: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
  rank: { width: 30, height: 30, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  who: { flex: 1, gap: 1 },
  me: { fontWeight: "700" },
  end: { textAlign: "center", paddingVertical: spacing.sm },
  device: { borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  hubRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm + 2, minHeight: 64, paddingVertical: spacing.sm + 2 },
  hubIcon: { width: 38, height: 38, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  hubTitle: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", columnGap: spacing.sm, rowGap: 2 },
  hubLine: { flexDirection: "row", alignItems: "center", gap: 4 },
  hubLineText: { flexShrink: 1 },
  hubScore: { marginLeft: 4, fontWeight: "700", fontVariant: ["tabular-nums"] },
  place: { paddingHorizontal: spacing.sm, height: 24, borderRadius: radius.full, justifyContent: "center" },
  logos: { flexGrow: 0 },
  logoRow: { flexGrow: 1, justifyContent: "center", gap: LOGO_GAP, paddingHorizontal: LOGO_PAD },
  logo: { width: LOGO, height: LOGO + 4, alignItems: "center", justifyContent: "center", gap: 3 },
  logoOff: { opacity: 0.55 },
  logoCircle: { width: 32, height: 32, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  logoOnCircle: { width: 38, height: 38, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  logoMark: { width: 16, height: 3, borderRadius: 2 },
});
