import { useSydneyToday } from "@/hooks/useMinuteTick";
import { useOffline } from "@/hooks/useOffline";
import { useSignedOut } from "@/hooks/useSignedOut";
import { onlineNow, useWorldOnline } from "@/hooks/useWorldOnline";
import { useBests, useScoreQueue } from "@/lib/games/gameStorage";
import { bestFigures } from "@/lib/games/leaderboardHub";
import { cardPlayingLines, fittingLine } from "@/lib/games/playingCard";
import { GOLF_TITLE, menuBack, type LeaderboardView } from "@/lib/games/leaderboardMenu";
import { fonts } from "@/theme";
import { worldColours } from "@/worldColours";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useConvexAuth, useQuery } from "convex/react";
import { useState, type ReactNode } from "react";
import { Animated, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../../../convex/_generated/api";
import { bestOnGame, GAME_IDS, GAME_INFO, PLAYING_SHOWN, playingLine, type GameId } from "../../../shared/games";
import { ordinal } from "../../../shared/coins";
import { shortName } from "../../../shared/names";
import { useSavedNames } from "./useSavedNames";
import { CoinCounter } from "./CoinCounter";
import { GoldCoin } from "./GoldCoin";
import { useAvatarArt, usePreloadAvatarArt } from "./GameCharacter";
import { FocusedStatusBar } from "./FocusedStatusBar";
import { LeaderboardScreen } from "./LeaderboardMenu";
import { OnlineBanner } from "./OnlineBanner";
import { GuestSignIn } from "./GuestSignIn";
import { GAME_ICONS } from "./gameIcons";
import { useNowPlaying, type NowPlaying } from "./usePlayingNow";
import { webStyle } from "@/lib/webOnly";

const { hud, glass, gold } = worldColours;

/** The World's panels let the garden show through, blurred, on the web. */
const blurBehind = webStyle(Platform.OS === "web" ? { backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" } : {});

/**
 * Your coin balance for the Games list: undefined while it loads, and null
 * when there's none to show (signed out, or offline, where it can't update).
 */
const useCoinBalance = (): number | undefined | null => {
  const { isAuthenticated } = useConvexAuth();
  const offline = useOffline();
  const show = isAuthenticated && !offline;
  const wallet = useQuery(api.coins.mine, show ? {} : "skip");
  if (!show || wallet === null) return null;
  return wallet?.balance;
};

const LeaderboardButton = ({ onPress, glassy }: { onPress: () => void; glassy: boolean }) => (
  <Pressable
    onPress={onPress}
    hitSlop={8}
    accessibilityRole="button"
    accessibilityLabel="Leaderboard"
    testID="games-open-leaderboard"
    style={glassy ? styles.glassTarget : styles.chipTarget}
  >
    {({ pressed }) => (
      <View style={[glassy ? styles.glassRound : [styles.chip, styles.chipWide], pressed && styles.pressed]}>
        <Ionicons name="trophy" size={glassy ? 16 : 17} color={glassy ? gold.light : hud.accent} />
        {glassy ? null : <Text style={styles.chipText}>Leaderboard</Text>}
      </View>
    )}
  </Pressable>
);

/** Your coins inside a World panel: a glass pill, like the panel's other buttons. */
const GlassCoins = ({ balance }: { balance: number | undefined }) => (
  <View
    style={styles.glassCoins}
    accessible
    accessibilityLabel={balance === undefined ? "Coins loading" : `${balance} coins`}
    testID="games-coins"
  >
    <GoldCoin size={18} />
    <Text style={styles.glassCoinsText}>{balance === undefined ? "…" : balance.toLocaleString()}</Text>
  </View>
);

/** Your coins, then the leaderboard: the top right of the Games list. */
export const GamesActions = ({
  onLeaderboard,
  glassy = false,
  coins: showCoins = true,
}: {
  onLeaderboard: () => void;
  /** Inside a World panel: glass buttons, like its close button. */
  glassy?: boolean;
  /** False where your coins are already on screen beside it. */
  coins?: boolean;
}) => {
  const coins = useCoinBalance();
  return (
    <View style={styles.actions}>
      {coins === null || !showCoins ? null : glassy ? <GlassCoins balance={coins} /> : <CoinCounter balance={coins} testID="games-coins" />}
      <LeaderboardButton onPress={onLeaderboard} glassy={glassy} />
    </View>
  );
};

/** The top of a games panel: its name, with whatever goes on the right. */
export const GamesPanelHeader = ({
  title,
  children,
  style,
  icon = "game-controller",
  onBack,
  backLabel = "Go back",
  titleTestID,
  backTestID = "games-panel-back",
}: {
  title: string;
  children?: ReactNode;
  style?: object | null;
  icon?: keyof typeof Ionicons.glyphMap;
  /** A back arrow in place of the badge, for a panel showing a page under its first. */
  onBack?: () => void;
  backLabel?: string;
  titleTestID?: string;
  backTestID?: string;
}) => (
  <Animated.View style={[styles.header, style]}>
    {onBack ? (
      <Pressable
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel={backLabel}
        testID={backTestID}
        style={({ pressed }) => [styles.panelBack, pressed && styles.pressed]}
      >
        <View style={styles.glassRound}>
          <Ionicons name="chevron-back" size={18} color={glass.text} />
        </View>
      </Pressable>
    ) : (
      <View style={styles.badge}>
        <Ionicons name={icon} size={18} color={hud.onAccent} />
      </View>
    )}
    <Text style={styles.title} accessibilityRole="header" numberOfLines={1} testID={titleTestID}>
      {title}
    </Text>
    <View style={styles.grow} />
    {children}
  </Animated.View>
);

const FACE = 26;
/** A card's logo badge, and how far it hangs out past the card's corner. */
const BADGE = 28;
const BADGE_OUT = 8;

/** About how wide a character of the playing line is, to choose the sentence that fits. */
const PLAYING_CHAR = 7;

const FIGURES_HEIGHT = 40;
const PLAYING_LINE_HEIGHT = 16;

const usePlayingHeight = () => Math.max(FACE, PLAYING_LINE_HEIGHT * useWindowDimensions().fontScale);

const PlayingRoom = () => <View style={{ height: usePlayingHeight() }} />;

/**
 * Who's in a game right now: up to three World faces overlapping, the newest
 * in front, then who in words ("Sam and 3 others are playing"), on one line.
 * The card says the whole sentence aloud, in its label.
 */
const PlayingNow = ({ entry, nameOf, testID }: { entry: NowPlaying; nameOf: (name: string) => string; testID: string }) => {
  const art = useAvatarArt(entry.players.some((p) => p.look !== null));
  const height = usePlayingHeight();
  const [room, setRoom] = useState(0);
  const lines = cardPlayingLines(entry.players.map((p) => nameOf(p.name)), entry.count, entry.more);
  const shown = entry.players.slice(0, PLAYING_SHOWN);
  return (
    <View style={[styles.playing, { height }]} testID={testID} importantForAccessibility="no-hide-descendants">
      <View style={styles.faces}>
        {shown.map((p, i) => (
          <View key={p.id} style={[styles.face, i > 0 && styles.faceOver, { zIndex: shown.length - i }]}>
            {art && p.look ? (
              <art.CharacterHead look={p.look} size={FACE - 4} />
            ) : (
              <Text style={styles.faceInitial}>{Array.from(nameOf(p.name))[0]}</Text>
            )}
          </View>
        ))}
      </View>
      {lines.length > 0 ? (
        <Text
          style={styles.playingText}
          numberOfLines={1}
          onLayout={(e) => setRoom(e.nativeEvent.layout.width)}
          testID={`${testID}-line`}
        >
          {room > 0 ? fittingLine(lines, room, PLAYING_CHAR) : lines.at(-1)}
        </Text>
      ) : null}
    </View>
  );
};

/** One row of a games panel. The arcade's games, and the mahjong lobby's seats. */
export const MenuRow = ({
  icon,
  face,
  trailing,
  label,
  title,
  detail,
  status,
  statusLive = false,
  keepsStatusRoom = false,
  onPress,
  testID,
  style,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  /** In place of the icon: a face, say. */
  face?: ReactNode;
  /** In place of the chevron: a button or a chip. */
  trailing?: ReactNode;
  title: string;
  /** Under the title; a list puts each value on a line of its own. */
  detail: string | readonly string[];
  /** A line under the detail, such as who's online, with a green dot when it's anyone. */
  status?: string;
  statusLive?: boolean;
  keepsStatusRoom?: boolean;
  /** Left out for a row that's only a line of information. */
  onPress?: () => void;
  /** What VoiceOver says, when the title and figures aren't the whole of it. */
  label?: string;
  testID: string;
  style?: object | null;
}) => {
  const said = label ?? [title, status].filter(Boolean).join(", ");
  return (
    <Animated.View style={style}>
      <Pressable
        onPress={onPress}
        // A row with nothing to press stays enabled, so buttons inside it (Add bot) aren't read as disabled on the web.
        accessibilityRole={onPress ? "button" : undefined}
        accessible={onPress !== undefined}
        accessibilityLabel={onPress ? said : undefined}
        testID={testID}
        style={({ pressed }) => [styles.row, pressed && onPress && styles.rowPressed]}
      >
        {face ?? (
          <View style={styles.icon}>
            <Ionicons name={icon ?? "ellipse"} size={19} color={glass.text} />
          </View>
        )}
        <View style={styles.text} accessible={onPress === undefined} accessibilityLabel={onPress ? undefined : said}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {title}
          </Text>
          {(typeof detail === "string" ? [detail] : detail).map((line) => (
            <Text key={line} style={styles.rowNote}>
              {line}
            </Text>
          ))}
          {status ? (
            <View style={styles.status}>
              <View style={[styles.dot, !statusLive && styles.dotOff]} />
              <Text style={styles.statusText}>{status}</Text>
            </View>
          ) : keepsStatusRoom ? (
            <View style={[styles.status, styles.unseen]} aria-hidden>
              <Text style={styles.statusText}> </Text>
            </View>
          ) : null}
        </View>
        {trailing ??
          (onPress ? (
            <View style={styles.chevron}>
              <Ionicons name="chevron-forward" size={18} color={glass.muted} />
            </View>
          ) : null)}
      </Pressable>
    </Animated.View>
  );
};

type Card = {
  key: string;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  figures?: { best: string; place: string | null } | null;
  playing?: ReactNode;
  playingLabel?: string;
  onPress: () => void;
  testID: string;
};

/**
 * One game in the grid. Its logo hangs off the card's top left corner, like
 * a badge. Then its name, with your best on the same line at the right and
 * your place on its board under that, and under the name who's playing now.
 * The whole card is the button.
 */
const GameCard = ({ card, style }: { card: Card; style?: object | null }) => {
  const { figures } = card;
  const { fontScale } = useWindowDimensions();
  const said = [card.title, figures ? `best ${figures.best}` : null, figures?.place ? `${figures.place} place` : null, card.playingLabel]
    .filter(Boolean)
    .join(", ");
  return (
    <Animated.View style={[styles.cardSlot, style]}>
      <Pressable
        onPress={card.onPress}
        accessibilityRole="button"
        accessibilityLabel={said}
        testID={card.testID}
        style={({ pressed }) => [styles.card, pressed && styles.rowPressed]}
      >
        <View style={[styles.cardTop, { minHeight: FIGURES_HEIGHT * fontScale }]}>
          {/* A long name wraps to a second line before anything shrinks; the score keeps its width. */}
          <Text style={styles.cardTitle} numberOfLines={2} testID={`${card.testID}-title`}>
            {card.title}
          </Text>
          {figures ? (
            <View style={styles.figures}>
              <Text style={styles.cardBest} numberOfLines={1} testID={`${card.testID}-best`}>
                {figures.best}
              </Text>
              {figures.place ? (
                <Text style={styles.cardPlace} numberOfLines={1} testID={`${card.testID}-place`}>
                  {figures.place}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>
        {card.playing ?? null}
        <View style={styles.cardBadge} pointerEvents="none" testID={`${card.testID}-badge`}>
          <Ionicons name={card.icon} size={15} color={hud.onAccent} />
        </View>
      </Pressable>
    </Animated.View>
  );
};

/**
 * The party games, in the order they're listed: played by a room around one
 * phone, offline. Each has its own screen at /games/<id>. A new one listed
 * here shows in the Games list and the World's arcade alike.
 */
export const PARTY_GAMES = [
  {
    id: "guess",
    icon: "chatbubbles",
    title: "Guess!",
    detail: "Hold the phone to your forehead while everyone gives clues. For a room, offline.",
  },
  {
    id: "spot-on",
    icon: "locate",
    title: "Spot On",
    detail: "One player hides a secret spot on a scale and gives a clue. Everyone else finds it. For a room, offline.",
  },
] as const satisfies readonly { id: string; icon: keyof typeof Ionicons.glyphMap; title: string; detail: string }[];

export type PartyGame = (typeof PARTY_GAMES)[number]["id"];

/** Pairs, for a grid of two a row; an odd last card keeps a gap beside it rather than stretching. */
const pairs = <T,>(items: readonly T[]): T[][] =>
  items.reduce<T[][]>((rows, item, i) => (i % 2 === 0 ? [...rows, [item]] : [...rows.slice(0, -1), [...rows[rows.length - 1], item]]), []);

/**
 * The games as a grid of cards, two a row, each with your best and your place
 * on its board. The World row leads when there's one (outside the World, online).
 */
export const GameRows = ({
  onOpen,
  onGarden,
  onCafe,
  onGolf,
  onParty,
  online,
  nameOf = shortName,
  rowStyle,
}: {
  onOpen: (game: GameId) => void;
  onGarden?: () => void;
  /** Opens Café Games (two players on one phone); left out over the World, whose Café has its own tables. */
  onCafe?: () => void;
  onGolf?: () => void;
  /** Opens a party game (Guess!, Spot On): in the Games list and the World's arcade, not where it's left out. */
  onParty?: (game: PartyGame) => void;
  online?: number;
  /** How players' names show: the World's Names setting. */
  nameOf?: (name: string) => string;
  /** Each row's entrance, for a panel that staggers them in. */
  rowStyle?: (index: number) => object | null;
}) => {
  usePreloadAvatarArt();
  const bests = useBests();
  const { isAuthenticated } = useConvexAuth();
  const signedOut = useSignedOut();
  // Your place on each board, under your best. One query for every game.
  const places = useQuery(api.gameScores.myPlaces, isAuthenticated ? {} : "skip");
  const waiting = useScoreQueue().length;
  const nowPlaying = useNowPlaying();
  const lead = onGarden ? 1 : 0;
  const cards: Card[] = GAME_IDS.map((game) => {
    const now = nowPlaying[game];
    return {
      key: game,
      icon: GAME_ICONS[game],
      title: GAME_INFO[game].title,
      figures: bestFigures(bestOnGame(bests, game), places, game),
      playing: now ? <PlayingNow entry={now} nameOf={nameOf} testID={`games-playing-${game}`} /> : <PlayingRoom />,
      playingLabel: now ? playingLine(now.players.map((p) => nameOf(p.name)), now.count, now.more) : undefined,
      onPress: () => onOpen(game),
      testID: `games-open-${game}`,
    };
  });
  const today = useSydneyToday();
  const golfRound = useQuery(api.golf.myRound, isAuthenticated ? { course: today } : "skip");
  if (onGolf) {
    cards.push({
      key: "golf",
      icon: "golf",
      title: GOLF_TITLE,
      figures: golfRound ? { best: String(golfRound.hits), place: golfRound.rank ? ordinal(golfRound.rank) : null } : null,
      onPress: onGolf,
      testID: "games-open-golf",
    });
  }
  if (onCafe) cards.push({ key: "cafe", icon: "grid", title: "Café Games", onPress: onCafe, testID: "games-open-cafe" });
  const grid = pairs(cards);
  return (
    <View style={styles.rows}>
      {onGarden ? (
        <MenuRow
          icon="leaf"
          title="World"
          detail="Walk around and chat with whoever's online."
          status={onlineNow(online)}
          statusLive={(online ?? 0) > 0}
          keepsStatusRoom
          onPress={onGarden}
          testID="games-open-garden"
          style={rowStyle?.(0)}
        />
      ) : null}
      {grid.map((row, r) => (
        <View key={row[0].key} style={styles.gridRow}>
          {row.map((card, c) => (
            <GameCard key={card.key} card={card} style={rowStyle?.(lead + r * 2 + c)} />
          ))}
          {row.length === 1 ? <View style={styles.cardSlot} /> : null}
        </View>
      ))}
      {onParty ? (
        // Party games get their own section: played by a room around one phone, offline, with no leaderboard.
        <Animated.View style={[styles.section, rowStyle?.(lead + cards.length)]}>
          <Text style={styles.sectionTitle} accessibilityRole="header" testID="games-party-header">
            Party games
          </Text>
          {PARTY_GAMES.map((party) => (
            <MenuRow
              key={party.id}
              icon={party.icon}
              title={party.title}
              detail={party.detail}
              onPress={() => onParty(party.id)}
              testID={`games-open-${party.id}`}
            />
          ))}
        </Animated.View>
      ) : null}
      {waiting > 0 && !signedOut ? (
        <Animated.View style={rowStyle?.(lead + cards.length + (onParty ? 1 : 0))}>
          <Text style={styles.waiting}>
            {waiting === 1 ? "A score is" : `${waiting} scores are`} saved on this device, waiting to go on the leaderboard
            when you&apos;re online and signed in.
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );
};

/** A line above the games in the Games list, such as "You're offline." */
export const GamesNotice = ({ children, testID }: { children: ReactNode; testID?: string }) => (
  <View style={styles.notice} testID={testID}>
    <Text style={styles.noticeText}>{children}</Text>
  </View>
);

/**
 * The Games list on its own screen, dressed like the World: its chips along
 * the top (back, your coins, the leaderboard) and the games in a glass panel
 * over the garden's sky. The leaderboard turns the screen over to the same
 * menu as the World's arcade, and it stays there under a game played from it.
 */
export const GamesMenu = ({
  onOpen,
  onBack,
  intro,
  onGarden,
  board: heldBoard,
  onBoard,
}: {
  onOpen: (target: GameId | "cafe" | "golf" | PartyGame) => void;
  onBack?: () => void;
  intro?: ReactNode;
  /** Opens the World; left out where it can't open (offline). */
  onGarden?: () => void;
  /**
   * The leaderboard page showing, for a host that unmounts the menu while a
   * game is open (the offline games), so back from the game finds it again.
   */
  board?: LeaderboardView | null;
  onBoard?: (board: LeaderboardView | null) => void;
}) => {
  const insets = useSafeAreaInsets();
  const offline = useOffline();
  const signedOut = useSignedOut();
  const garden = onGarden && !offline && !signedOut ? onGarden : undefined;
  const online = useWorldOnline(!!garden);
  const nameOf = useSavedNames();
  const [ownBoard, setOwnBoard] = useState<LeaderboardView | null>(null);
  const board = onBoard ? (heldBoard ?? null) : ownBoard;
  const setBoard = onBoard ?? setOwnBoard;
  if (board !== null) {
    return (
      <LeaderboardScreen
        view={board}
        onView={setBoard}
        onBack={() => {
          const back = menuBack(board);
          setBoard(back === "out" ? null : back);
        }}
        backLabel={board === "hub" ? "Back to the Games list" : "Back to the leaderboard"}
        onPlay={onOpen}
        onPlayGolf={() => onOpen("golf")}
      />
    );
  }
  return (
    <View style={styles.screen} testID="games-menu">
      {/* The page is daylight in both themes, like the World. */}
      <FocusedStatusBar style="dark" />
      <View style={styles.lawn} pointerEvents="none">
        <View style={styles.stripe} />
      </View>
      <ScrollView
        style={styles.fill}
        contentContainerStyle={[styles.page, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.bar}>
          {onBack ? (
            <Pressable
              onPress={onBack}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              testID="games-back"
              style={({ pressed }) => [styles.chip, styles.chipRound, styles.back, pressed && styles.pressed]}
            >
              <Ionicons name="chevron-back" size={22} color={hud.forest} />
            </Pressable>
          ) : null}
          <View style={styles.grow} />
          {signedOut ? null : <GamesActions onLeaderboard={() => setBoard("hub")} />}
        </View>
        {intro}
        {signedOut ? <GuestSignIn /> : null}
        <View style={[styles.panel, blurBehind]}>
          <GamesPanelHeader title="Games" />
          <GameRows onOpen={onOpen} onGarden={garden} onCafe={() => onOpen("cafe")} onGolf={() => onOpen("golf")} onParty={onOpen} online={online} nameOf={nameOf} />
        </View>
      </ScrollView>
      <OnlineBanner />
    </View>
  );
};

const ink = { borderWidth: 2.5, borderColor: hud.forest };
const pop = { shadowColor: hud.forest, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 1, shadowRadius: 0 };

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: worldColours.sky },
  fill: { flex: 1 },
  lawn: { position: "absolute", left: 0, right: 0, bottom: 0, height: "32%", backgroundColor: worldColours.lawn, borderTopWidth: 3, borderTopColor: worldColours.stripe },
  stripe: { marginTop: 22, height: 14, backgroundColor: worldColours.stripe },
  page: { width: "100%", maxWidth: 640, alignSelf: "center", paddingHorizontal: 14, gap: 14 },
  bar: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 },
  grow: { flex: 1 },
  actions: { flexDirection: "row", alignItems: "center", gap: 8 },
  chip: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: hud.card, ...ink, ...pop },
  chipRound: { width: 36, height: 36, borderRadius: 18 },
  glassRound: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: glass.row },
  glassCoins: { flexDirection: "row", alignItems: "center", gap: 5, height: 30, paddingLeft: 6, paddingRight: 10, borderRadius: 15, backgroundColor: glass.row },
  glassCoinsText: { fontFamily: fonts.display, fontSize: 14, color: glass.text, fontVariant: ["tabular-nums"] },
  chipWide: { height: 36, paddingHorizontal: 12, borderRadius: 18 },
  // react-native-web ignores hitSlop, so the Leaderboard button's 36pt chip (30pt glass in the World's arcade)
  // sits in a 44pt-tall box, pulled in by its margin so the bar keeps its height.
  chipTarget: { minHeight: 44, marginVertical: -4, justifyContent: "center" },
  glassTarget: { minWidth: 44, minHeight: 44, margin: -7, alignItems: "center", justifyContent: "center" },
  back: { width: 44, height: 44, borderRadius: 22 },
  chipText: { fontFamily: fonts.display, fontSize: 15, color: hud.forest },
  pressed: { opacity: 0.75 },
  panel: { borderRadius: 24, backgroundColor: glass.panel, borderWidth: 1.5, borderColor: glass.edge, paddingTop: 12, paddingBottom: 10, overflow: "hidden" },
  header: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingBottom: 10 },
  // A 44pt target around the 30pt glass button, pulled in so the header keeps its height and the arrow its place.
  panelBack: { width: 44, height: 44, margin: -5, alignItems: "center", justifyContent: "center" },
  badge: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: hud.accent },
  title: { flexShrink: 1, fontFamily: fonts.display, fontSize: 19, color: glass.text },
  rows: { gap: 6, paddingHorizontal: 8 },
  section: { gap: 6, paddingTop: 10 },
  sectionTitle: { fontFamily: fonts.display, fontSize: 15, color: glass.muted, paddingHorizontal: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 60, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 16, backgroundColor: glass.row },
  rowPressed: { backgroundColor: glass.rowPressed },
  icon: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: glass.row },
  text: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: fonts.display, fontSize: 16, color: glass.text },
  rowNote: { fontSize: 12.5, color: glass.muted, fontWeight: "600" },
  status: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  chevron: { width: 18 },
  unseen: { opacity: 0 },
  playing: { flexDirection: "row", alignItems: "center", gap: 6 },
  playingText: { flex: 1, fontSize: 12, color: glass.text, fontWeight: "700" },
  faces: { flexDirection: "row" },
  face: {
    width: FACE,
    height: FACE,
    borderRadius: FACE / 2,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: hud.primarySoft,
    borderWidth: 1.5,
    borderColor: glass.text,
  },
  faceOver: { marginLeft: -8 },
  faceInitial: { fontFamily: fonts.display, fontSize: 12, color: hud.forest },
  dot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: worldColours.lawn },
  dotOff: { backgroundColor: glass.muted },
  statusText: { fontSize: 12, color: glass.text, fontWeight: "800" },
  // Room above each row for its cards' badges, which hang off their corners.
  gridRow: { flexDirection: "row", gap: 6, paddingTop: BADGE_OUT },
  cardSlot: { flex: 1, flexBasis: 0 },
  card: { flex: 1, minHeight: 64, gap: 8, padding: 10, borderRadius: 16, backgroundColor: glass.row },
  cardBadge: {
    position: "absolute",
    top: -BADGE_OUT,
    left: -BADGE_OUT,
    width: BADGE,
    height: BADGE,
    borderRadius: BADGE / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: hud.accent,
    borderWidth: 2,
    borderColor: glass.panelSolid,
  },
  // The name starts clear of the badge.
  cardTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 6, paddingLeft: BADGE - BADGE_OUT },
  figures: { flexShrink: 0, alignItems: "flex-end" },
  cardBest: { fontFamily: fonts.display, fontSize: 16, color: glass.text, fontVariant: ["tabular-nums"] },
  cardPlace: { fontSize: 12.5, color: glass.muted, fontWeight: "800" },
  cardTitle: { flexShrink: 1, fontFamily: fonts.display, fontSize: 16, color: glass.text },
  waiting: { fontSize: 12.5, lineHeight: 17, color: glass.muted, fontWeight: "600", paddingHorizontal: 6, paddingTop: 4 },
  notice: { alignSelf: "flex-start", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: hud.card, ...ink },
  noticeText: { fontFamily: fonts.display, fontSize: 14, color: hud.forest },
});
