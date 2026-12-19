import { fonts } from "@/theme";
import * as Haptics from "expo-haptics";
import Ionicons from "@expo/vector-icons/Ionicons";
import { isMahjongTable, MAHJONG_TABLE_NAMES } from "@shared/mahjong/table";
import { BUBBLE_MS, EMOTE_MS, EMOTES, isEmote, type Look } from "@shared/world";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ViewInstance } from "react-native";
import type { Move } from "@shared/mahjong/play";
import type { HandView, MeldView, SeatView as HandSeat } from "@shared/mahjong/view";
import { gradientStyle } from "@/components/ui/gradient";
import { FocusedStatusBar } from "@/components/games/FocusedStatusBar";
import { useHideAppChrome } from "@/components/nav/useHideAppChrome";
import { useEscape } from "../useEscape";
import { glass, hud, mahjong as m } from "../palette";
import { blurBehind, itemStyle, popStyle, scrimStyle, useOverlayClock } from "../Overlays";
import { Row, Toggle } from "../SettingsPanel";
import { SeatFace } from "./Faces";
import { claimChoices, claimUses, coinsWords, dealtCount, firstClaim, handRows, INTRO, introElapsed, faanLine, leaveQuestion, resultTitle, roundWords, tileLabel, windBadge, windWords, zoomShown } from "./tableWords";
import { Tile, TILE_RATIO, TileLabels } from "./Tile";
import { pointsOnly } from "@shared/mahjong/coins";
import { Arrive, Glow, Punch, useBeat } from "./Motion";
import type { SharedValue } from "react-native-reanimated";
import { Intro } from "./Intro";
import { handInTwoRows, useBatterySaver, useWorldSetting } from "../settings";
import type { MahjongSeatView } from "./useMahjong";
import { ACROSS_PLATE, ACROSS_SEAT_HEIGHT, acrossHeightOf, acrossRows, acrossRowsOf, type AcrossRows, CENTRE, DRAWN_GAP, HAND_GAP, isSideways, MELD_GAP, meldHalves, meldLength, meldOrder, meldRun, meldSize, meldSizeSideways, PAD, pileCap, pileSizes, RIVER_GAP, ROW_GAP, ROW_PLATE, rowFit, SIDE_COLUMN, sideSpot, TABLE_GAP, tableLayout, type PileCounts, type SideFacing } from "./layout";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { slideAction, slideSoFar, startsScrub, startsSlide, tapPick, tileUnder, turnBox, turnMove, turnPoint, type TileRect, type Turn } from "./tap";
import { drawnTurned, turnedInsets } from "./turned";
import { TableWall } from "./TableWall";
import { TurnRing } from "./TurnRing";
import { backTaken, dealtSoFar, frontSpot, frontTaken, stackOffset, WALL_TILES } from "./wall";
import { domNode } from "@/lib/webOnly";

type Person = { memberId: string; look: Look; say?: { text: string; at: number }; act?: { emote: string; at: number } };
type Settled = { deltas: number[]; fromBank: number[] } | null;

type TableProps = {
  table: string;
  seats: readonly MahjongSeatView[];
  hand: HandView;
  settled: Settled;
  handNo: number;
  /** Your seat, or null when watching. */
  mySeat: number | null;
  people: readonly Person[];
  muted: ReadonlySet<string>;
  now: number;
  /** The server's time, for the turn timer's own clock. */
  serverNow: () => number;
  nameOf: (name: string) => string;
  top: number;
  /** Room kept at the bottom for the World's chat bar. */
  bottom: number;
  busy: boolean;
  forCoins: boolean;
  minFaan: number;
  turnSeconds: number;
  claimSeconds: number;
  giveUpCost: number;
  chatLog: ReactNode;
  /** Sideways the World's chat bar hides: this opens it, and the chat log shows over the table while it's open. */
  onChat: () => void;
  chatOpen: boolean;
  onCloseChat: () => void;
  onMove: (move: Move) => void;
  onAgain: () => void;
  onLeave: () => void;
};

const seatName = (seat: MahjongSeatView, nameOf: (n: string) => string) => (seat.isMe ? "You" : seat.kind === "empty" ? "Empty" : nameOf(seat.name));

/** The name on a seat at the table: while someone's away it's the bot playing for them. */
const plateName = (seat: MahjongSeatView, nameOf: (n: string) => string) => (!seat.isMe && seat.away && seat.standIn ? nameOf(seat.standIn) : seatName(seat, nameOf));

const faceKind = (seat: MahjongSeatView) => (seat.kind === "human" && seat.away ? "bot" : seat.kind);

/** A seat's chat line and emote, over their face. On the right-hand seat it grows leftward, so it stays on screen. */
const Bubble = ({ text, emote, inward = "right", below = false }: { text: string | null; emote: string | null; inward?: "left" | "right"; below?: boolean }) => (
  <>
    {emote ? (
      <Text style={[styles.emote, inward === "left" && styles.emoteLeft]} accessibilityLabel={`Emote ${emote}`}>
        {emote}
      </Text>
    ) : null}
    {text ? (
      <View style={[styles.bubble, inward === "left" ? styles.bubbleLeft : styles.bubbleRight, below && styles.bubbleBelow]} testID="mahjong-bubble">
        <Text style={styles.bubbleText} numberOfLines={3}>
          {text}
        </Text>
      </View>
    ) : null}
  </>
);

const keyedMelds = (melds: readonly MeldView[]) => melds.map((meld, i) => ({ meld, key: `${i}:${meld.tiles.map(String).join("-")}${meld.type}` }));

/** Whether the table is drawn turned (see MahjongTable), for the hand's gestures to turn touches back. */
const TurnContext = createContext<Turn>({ turned: false, width: 0 });

const keyedTiles = (tiles: readonly number[]) => tiles.map((tile, i) => ({ tile, key: tile >= 0 ? `t${tile}` : `h${i}`, end: i === 0 || i === tiles.length - 1 }));


/** A tile turned to face a side seat: `turn` 90 for the seat on your left, -90 for the one on your right. */
const Turned = ({ tile, width, turn, back, lit, testID }: { tile: number; width: number; turn: number; back?: boolean; lit?: boolean; testID?: string }) =>
  turn === 0 ? (
    <Tile tile={tile} width={width} back={back} lit={lit} testID={testID} />
  ) : (
    <View style={{ width: Math.round(width * TILE_RATIO), height: width, alignItems: "center", justifyContent: "center" }}>
      <View style={{ transform: [{ rotate: `${turn}deg` }] }}>
        <Tile tile={tile} width={width} back={back} lit={lit} testID={testID} />
      </View>
    </View>
  );

type MeldSeat = { owner: number; viewer: number; names: readonly string[] };

const meldWords = (meld: MeldView, names: readonly string[]) =>
  `${meld.concealed ? "Concealed " : ""}${meld.type}${meld.from !== null && !meld.concealed ? ` from ${names[meld.from]}` : ""}: ${meld.tiles.map(tileLabel).join(", ")}`;

/** Which way a meld's tiles sit against the meld's line, so a sideways tile lines up with its owner's edge: yours and B's along a row, A's and C's down a column. */
const MELD_EDGE = ["flex-end", "flex-end", "flex-start", "flex-start"] as const;

/**
 * Melds, face up: yours beside your plate, B's along B's row, A's and C's
 * down their columns with each tile turned to its seat (`turn`). A claimed
 * tile lies across the others, on the side of the seat it came from (see
 * meldOrder).
 */
const SeatMelds = ({ melds, size, turn, calm, seat, wrap = false, onOpen, testID }: { melds: readonly MeldView[]; size: number; turn: number; calm: boolean; seat: MeldSeat; wrap?: boolean; onOpen?: (seat: number) => void; testID: string }) => {
  if (melds.length === 0) return null;
  const across = turn === 0;
  const where = (seat.owner - seat.viewer + 4) % 4;
  const style = across ? (wrap ? styles.melds : styles.meldsAcross) : wrap ? styles.meldsDownWrap : styles.meldsDown;
  // Tapping another seat's melds opens their tiles; the seat's plate is the same button for a screen reader, so the melds keep their own labels.
  return (
    <Pressable onPress={onOpen ? () => onOpen(seat.owner) : undefined} disabled={!onOpen} accessible={false} style={style} testID={testID}>
      {keyedMelds(melds).map(({ meld, key }) => {
        const { tiles, sideways } = meldOrder(meld, seat.owner, seat.viewer);
        return (
          <Arrive key={key} from={{ x: 0, y: across ? (where === 0 ? 40 : 30) : 0 }} scale={1.3} calm={calm}>
            <View style={[across ? styles.meld : styles.meldDown, { alignItems: MELD_EDGE[where] }]} accessible accessibilityLabel={meldWords(meld, seat.names)} testID={`${testID}-${key}`}>
              {keyedTiles(tiles).map(({ tile, key: tileKey, end }, i) => (
                <Turned key={tileKey} tile={tile} width={size} turn={i === sideways ? (across ? 90 : 0) : turn} back={meld.concealed && end && tile >= 0} testID={i === sideways ? `${testID}-sideways` : undefined} />
              ))}
            </View>
          </Arrive>
        );
      })}
    </Pressable>
  );
};

type PlateProps = {
  seat: MahjongSeatView;
  index: number;
  hand: HandView;
  look: Look | null;
  active: boolean;
  concealed: number;
  nameOf: (n: string) => string;
  said: string | null;
  emote: string | null;
  forCoins: boolean;
  vertical: boolean;
  /** Which way the seat's bubble grows: away from the screen's edge. */
  inward?: "left" | "right";
  /** The bubble hangs below the face, not above it: the across seat in the top bar, sideways, has no room above. */
  below?: boolean;
  /** Opens this seat's tiles (shown and let go). */
  onOpen: (seat: number) => void;
};

/** A seat's face, name, wind and score, and how many tiles they hold (which the table no longer draws). */
const SeatPlate = ({ seat, index, hand, look, active, concealed, nameOf, said, emote, forCoins, vertical, inward, below, onOpen }: PlateProps) => {
  const wind = hand.seats[index].wind;
  const name = plateName(seat, nameOf);
  const dealer = index === hand.dealer;
  const away = seat.away ? `, away, ${seat.standIn ? nameOf(seat.standIn) : "a bot"} is playing for ${nameOf(seat.name)}` : "";
  return (
    <Pressable
      onPress={() => onOpen(index)}
      style={({ pressed }) => [vertical ? styles.sideHead : styles.acrossHead, active && styles.seatActive, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${windWords(wind)}${dealer ? ", dealer" : ""}${away}, ${concealed} tiles in hand, ${forCoins ? "coins" : "points"} ${coinsWords(seat.net)}${active ? ", their turn" : ""}. Show their tiles`}
      testID={`mahjong-plate-${index}`}
    >
      <View>
        <SeatFace kind={faceKind(seat)} look={look} name={seat.name} size={vertical ? 26 : 28} />
        <Bubble text={said} emote={emote} inward={inward} below={below} />
      </View>
      <View style={vertical ? styles.sideText : null}>
        <Text style={styles.seatName} numberOfLines={1}>
          {name}
        </Text>
        <View style={[styles.badges, vertical && styles.badgesWrap]}>
          <Text style={[styles.wind, dealer && styles.dealer]}>{windBadge(wind)}</Text>
          <Text style={styles.concealed} testID={`mahjong-concealed-${index}`}>{`×${concealed}`}</Text>
          <Text style={[styles.score, seat.net > 0 ? styles.up : seat.net < 0 ? styles.down : null]}>{coinsWords(seat.net)}</Text>
        </View>
      </View>
    </Pressable>
  );
};

/** A tile on its side for A's and C's discards, turned to face them. */
const Upright = ({ tile, width, turn, lit, testID }: { tile: number; width: number; turn: number; lit?: boolean; testID?: string }) => <Turned tile={tile} width={width} turn={turn} lit={lit} testID={testID} />;

type RiverProps = { seat: HandSeat; index: number; name: string; lastDiscard: { seat: number; tile: number } | null; from: boolean; calm: boolean; onOpen: (seat: number) => void };

/** How long a tile takes to fly: drawn into your hand, or thrown into a pile. */
const FLY_MS = 300;
/** How soon after a slide ends a press on the same tile is the slide's own (see HandTile), not a tap. */
const SLID_TAP_MS = 300;
/** A discard's flight from the seat into its pile: as quick as a draw, long enough to follow. */
const THROW_MS = 320;
/** Room kept above your hand for a picked tile to rise into, as a share of a tile; it may rise over your plate row too. */
const LIFT_ROOM = 0.2;
/** Between your plate and melds and your hand: tight, so the discards get the room. */
const MINE_GAP = 2;
/**
 * Above the table: the pop-ups, the result, the callout, the options and the chat. The middle row (the wall) has a zIndex
 * so a drawn tile flies over the piles, and sideways the top bar has one too; on iOS the views between them are
 * flattened away, so those zIndexes compete with the pop-ups at the top, and a pop-up without one went under the wall.
 */
const OVER = 10;

const riverLabel = (name: string, count: number) => `${name === "You" ? "Your" : `${name}'s`} discards, ${count} ${count === 1 ? "tile" : "tiles"}. Show them bigger`;

const isLast = (lastDiscard: RiverProps["lastDiscard"], index: number, tile: number) => lastDiscard !== null && lastDiscard.seat === index && lastDiscard.tile === tile;

/** B's or your discards in the order they were let go, in two rows (one sideways), the newest lit. */
const AcrossRiver = ({ seat, index, name, lastDiscard, from, calm, onOpen, size, width, height, rows: most, thrownFrom, thrownScale }: RiverProps & { size: number; width: number; height: number; rows: AcrossRows; thrownFrom: { x: number; y: number }; thrownScale: number }) => {
  const shown = seat.discards.filter((d) => !d.taken);
  const { perRow } = acrossRows(shown.length, most);
  const rows = [shown.slice(0, perRow), shown.slice(perRow)].filter((row) => row.length > 0);
  return (
    <Pressable onPress={() => onOpen(index)} accessibilityRole="button" accessibilityLabel={riverLabel(name, shown.length)} testID={`mahjong-river-${index}`} style={[styles.river, { width, height }, from && styles.riverFrom]}>
      {rows.map((row, r) => (
        <View key={r === 0 ? "first" : "second"} style={styles.riverRow}>
          {row.map((d) =>
            isLast(lastDiscard, index, d.tile) ? (
              <Arrive key={d.tile} from={thrownFrom} scale={thrownScale} arc={8} duration={THROW_MS} calm={calm}>
                <Tile tile={d.tile} width={size} lit testID="mahjong-last-discard" />
              </Arrive>
            ) : (
              <Tile key={d.tile} tile={d.tile} width={size} />
            )
          )}
        </View>
      ))}
    </Pressable>
  );
};

/** A's discards running down their columns (from the top), or C's running up (from the bottom), the newest lit; facing you (upright), or turned to their seat. */
const SideRiver = ({ seat, index, name, lastDiscard, from, calm, onOpen, size, width, height, side, facing, reach }: RiverProps & { size: number; width: number; height: number; side: "left" | "right"; facing: SideFacing; /** How far the seat is from the pile, for the discard's flight. */ reach: number }) => {
  const shown = seat.discards.filter((d) => !d.taken);
  const turn = facing === "me" ? 0 : side === "left" ? 90 : -90;
  return (
    <Pressable onPress={() => onOpen(index)} accessibilityRole="button" accessibilityLabel={riverLabel(name, shown.length)} testID={`mahjong-river-${index}`} style={[styles.sideRiver, { width, height }, from && styles.riverFrom]}>
      {shown.map((d, i) => {
        const at = sideSpot(i, size, { width, height }, side, facing);
        return (
          <View key={d.tile} style={[styles.spot, { left: at.x, top: at.y }]}>
            {isLast(lastDiscard, index, d.tile) ? (
              <Arrive from={{ x: side === "left" ? -reach : reach, y: 0 }} scale={1.15} arc={8} duration={THROW_MS} calm={calm}>
                <Upright tile={d.tile} width={size} turn={turn} lit testID="mahjong-last-discard" />
              </Arrive>
            ) : (
              <Upright tile={d.tile} width={size} turn={turn} />
            )}
          </View>
        );
      })}
    </Pressable>
  );
};

const Zoom = ({ seat, index, name, hand, lastDiscard, width, concealed, meldSeat, wide, onClose }: { seat: HandSeat; meldSeat: MeldSeat; index: number; name: string; hand: HandView; lastDiscard: { seat: number; tile: number } | null; width: number; concealed: number; /** Sideways: wider and shorter, so its tiles take fewer rows. */ wide: boolean; onClose: () => void }) => {
  const shown = seat.discards.filter((d) => !d.taken);
  useEscape(onClose);
  return (
    <View style={styles.resultWrap} testID="mahjong-zoom">
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" testID="mahjong-zoom-backdrop" />
      <View style={[styles.result, wide && styles.zoomWide]} testID="mahjong-zoom-card">
        <View style={[styles.zoomHead, styles.zoomHeadPad]}>
          <Text
            style={[styles.resultTitle, styles.zoomTitle]}
            accessibilityRole="header"
            accessibilityLabel={`${name}, ${windWords(seat.wind)}${index === hand.dealer ? ", dealer" : ""}`}
            numberOfLines={1}
          >
            {name}
          </Text>
          <Text style={styles.zoomTag} accessibilityElementsHidden importantForAccessibility="no">
            {windBadge(seat.wind)}
          </Text>
          {index === hand.dealer ? (
            <Text style={styles.zoomTag} accessibilityElementsHidden importantForAccessibility="no">
              Dealer
            </Text>
          ) : null}
          <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close" testID="mahjong-zoom-close" style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
            <Ionicons name="close" size={18} color={m.text} />
          </Pressable>
        </View>
        <ScrollView style={styles.zoomScroll} contentContainerStyle={styles.zoomBody}>
          <View style={styles.zoomFacts}>
            <Text style={styles.resultNote}>{`${concealed} ${concealed === 1 ? "tile" : "tiles"} in hand`}</Text>
            <Text style={styles.resultNote}>{seat.melds.length === 0 ? "Nothing shown" : `${seat.melds.length} shown`}</Text>
            <Text style={styles.resultNote}>{`${shown.length} let go`}</Text>
          </View>
          {seat.melds.length > 0 ? <Text style={styles.zoomLabel}>Shown</Text> : null}
          <SeatMelds melds={seat.melds} size={Math.round(width * 0.8)} turn={0} calm seat={meldSeat} wrap testID="mahjong-zoom-melds" />
          <Text style={styles.zoomLabel}>Let go</Text>
          <View style={styles.zoomTiles} testID="mahjong-zoom-discards">
            {shown.map((d) => (
              <Tile key={d.tile} tile={d.tile} width={width} lit={isLast(lastDiscard, index, d.tile)} />
            ))}
          </View>
          {shown.length === 0 ? <Text style={styles.resultNote}>Nothing let go yet.</Text> : null}
        </ScrollView>
      </View>
    </View>
  );
};

/** PONG!, KONG!, CHOW! and HU!, shouted from the seat that claimed. */
const CALLOUTS = { chow: "CHOW!", pong: "PONG!", kong: "KONG!", hu: "HU!" } as const;
const Callout = ({ hand, names, calm }: { hand: HandView; names: readonly string[]; calm: boolean }) => {
  const last = hand.last;
  if (!last || !(last.kind in CALLOUTS)) return null;
  const word = CALLOUTS[last.kind as keyof typeof CALLOUTS];
  return (
    <View style={styles.calloutWrap} pointerEvents="none">
      <Punch key={last.step} calm={calm}>
        <Text style={[styles.callout, last.kind === "hu" && styles.calloutHu]} testID="mahjong-callout" accessibilityLiveRegion="assertive">
          {word}
        </Text>
        <Text style={styles.calloutWho}>{names[last.seat]}</Text>
      </Punch>
    </View>
  );
};

/**
 * The hand's status, small, in the top bar beside the buttons, so the
 * table keeps its room: the tiles left in the wall, the round's wind, and
 * the stakes (coins or points, and the faan a win needs). Each is a chip of
 * its own.
 */
const Status = ({ wallLeft, roundWind, forCoins, minFaan }: { wallLeft: number | null; roundWind: number; forCoins: boolean; minFaan: number }) => (
  <View style={styles.status} testID="mahjong-status">
    {wallLeft === null ? null : (
      <View style={styles.stakes} accessible accessibilityLabel={`${wallLeft} tiles left`} testID="mahjong-status-left">
        <View style={styles.statusBack} />
        <Text style={[styles.stakesText, styles.statusCount]}>{`${wallLeft}`}</Text>
      </View>
    )}
    <View style={styles.stakes} accessible accessibilityLabel={roundWords(roundWind)} testID="mahjong-status-wind">
      <Text style={styles.stakesText}>{`${windBadge(roundWind)} round`}</Text>
    </View>
    <View style={styles.stakes} accessible accessibilityLabel={`${forCoins ? "For SOW coins" : "For points"}, ${minFaan} faan to win`} testID="mahjong-stakes">
      <Text style={[styles.stakesText, forCoins && styles.centreCoins]}>{`${forCoins ? "🪙 " : ""}min ${minFaan} faan`}</Text>
    </View>
  </View>
);

/** A chip's look: the table's default, the primary choice, a claim (Pong, Chow, Kong), a win (Hu) or a pass. */
type Tone = "default" | "primary" | "claim" | "win" | "pass";
const TONE = {
  default: { chip: null, text: null },
  primary: { chip: { backgroundColor: m.shoutEdge, borderColor: m.lit }, text: { color: m.shout } },
  claim: { chip: { backgroundColor: m.claimChip, borderColor: m.claimChipEdge, borderWidth: 2 }, text: { color: m.shout } },
  win: { chip: { backgroundColor: m.lit, borderColor: m.shout, borderWidth: 2 }, text: { color: m.honour } },
  pass: { chip: { backgroundColor: m.passChip, borderColor: m.passChipEdge }, text: { color: m.passText } },
} as const;

/** How tall a claim chip is: an easy thumb target on an iPhone SE, and bigger on a bigger table. */
const claimChipHeight = (inner: number) => Math.max(44, Math.min(64, Math.round(inner * 0.12)));
/** Sideways the table is short, so the chips go by its height: still at least a thumb's 44. */
const claimChipHeightSideways = (height: number) => Math.max(44, Math.min(56, Math.round(height * 0.13)));

const Chip = ({ label, onPress, onFocus, primary = false, tone = primary ? "primary" : "default", size, lit = false, children, testID, a11y }: { label?: string; onPress: () => void; onFocus?: () => void; primary?: boolean; tone?: Tone; size?: number; lit?: boolean; children?: ReactNode; testID: string; a11y?: string }) => {
  const sized = size === undefined ? null : { height: size, borderRadius: size / 2, paddingHorizontal: Math.round(size * 0.42) };
  return (
    <Pressable
      onPress={onPress}
      onPressIn={onFocus}
      onHoverIn={onFocus}
      onFocus={onFocus}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      testID={testID}
      style={({ pressed }) => [styles.action, TONE[tone].chip, sized, lit && styles.actionLit, pressed && styles.pressed]}
    >
      {label ? <Text style={[styles.actionText, TONE[tone].text, size === undefined ? null : { fontSize: Math.round(size * 0.38) }]}>{label}</Text> : null}
      {children}
    </Pressable>
  );
};

type Choices = ReturnType<typeof claimChoices>;

/** The Discard button: a third taller than the call chips and wide, with the picked tile on it. */
const DiscardButton = ({ tile, size, onPress }: { tile: number; size: number; onPress: () => void }) => {
  const height = Math.round(size * 1.3);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Discard ${tileLabel(tile)}`} testID="mahjong-discard" style={({ pressed }) => [styles.action, TONE.primary.chip, styles.discard, { height, borderRadius: height / 2, minWidth: height * 3, paddingHorizontal: Math.round(height * 0.4) }, pressed && styles.pressed]}>
      <View style={[styles.chowTiles, { gap: Math.round(height * 0.15) }]}>
        <Text style={[styles.actionText, TONE.primary.text, { fontSize: Math.round(height * 0.4) }]}>Discard</Text>
        <Tile tile={tile} width={Math.round(height * 0.5)} />
      </View>
    </Pressable>
  );
};

/**
 * What you can do right now besides discarding: claim a discard (Chow,
 * Pong, Kong, Hu or Pass, or let the clock run out), or win or kong on your
 * turn. The chips float, see-through, over your own discards (never the
 * pile the claimed tile is in), so they take no row of their own.
 */
const Actions = ({ hand, mySeat, choices, focus, busy, size, picked, onFocus, onMove, onDiscard }: { hand: HandView; mySeat: number; choices: Choices | null; focus: string | null; busy: boolean; size: number; picked: number | null; onFocus: (key: string) => void; onMove: (move: Move) => void; onDiscard: (tile: number) => void }) => {
  const mine = hand.mine;
  const stage = hand.stage;
  if (!mine || busy) return null;
  const words = [styles.actionText, { fontSize: Math.round(size * 0.38) }];
  const tileWidth = Math.round(size * 0.4);
  if (stage.kind === "claim" && choices) {
    return (
      <View style={styles.actionRow} testID="mahjong-claim" accessibilityLiveRegion="polite">
        {choices.map((c) => (
          <Chip
            key={c.key}
            label={c.tiles ? undefined : c.label}
            tone={c.answer.kind === "hu" ? "win" : c.answer.kind === "pass" ? "pass" : "claim"}
            size={size}
            lit={focus === c.key}
            onFocus={() => onFocus(c.key)}
            onPress={() => onMove({ kind: "answer", answer: c.answer })}
            testID={`mahjong-claim-${c.key}`}
            a11y={c.tiles ? `Chow with ${c.tiles.map(tileLabel).join(", ")}` : c.label}
          >
            {c.tiles ? (
              <View style={styles.chowTiles}>
                <Text style={[words, { color: m.shout }]}>Chow</Text>
                {c.tiles.map((tile) => (
                  <Tile key={tile} tile={tile} width={tileWidth} lit={tile === stage.tile} />
                ))}
              </View>
            ) : null}
          </Chip>
        ))}
      </View>
    );
  }
  if (stage.kind === "turn" && stage.seat === mySeat && (mine.win || mine.kongs.length > 0 || picked !== null)) {
    return (
      <View style={styles.actionRow} testID="mahjong-turn-actions">
        {mine.win ? (
          <Chip tone="win" size={size} onPress={() => onMove({ kind: "win" })} testID="mahjong-self-win" a11y={`Hu, ${mine.win.faan} faan`}>
            <View style={styles.huRow}>
              <Text style={[styles.actionText, TONE.win.text, { fontSize: Math.round(size * 0.38) }]}>Hu</Text>
              <Text style={[styles.huFaan, TONE.win.text, { fontSize: Math.round(size * 0.3) }]}>{`${mine.win.faan} faan`}</Text>
            </View>
          </Chip>
        ) : null}
        {mine.kongs.map((kind) => (
          <Chip key={kind} tone="claim" size={size} onPress={() => onMove({ kind: "kong", tileKind: kind })} testID={`mahjong-kong-${kind}`} a11y={`Kong ${tileLabel(kind * 4)}`}>
            <View style={styles.chowTiles}>
              <Text style={[words, { color: m.shout }]}>Kong</Text>
              <Tile tile={kind * 4} width={tileWidth} />
            </View>
          </Chip>
        ))}
        {/* The tile you've picked goes when you say so: a tap only picks, or puts back. A big button, beside Hu or Kong when you could call one. */}
        {picked !== null ? <DiscardButton tile={picked} size={size} onPress={() => onDiscard(picked)} /> : null}
      </View>
    );
  }
  return null;
};

/**
 * One tile of your hand. On your turn (`beat`) each tile glows, flashing
 * with the beat, so the whole hand says it's your go; the drawn tile keeps
 * its lit edge on top of that, and the picked one its own bigger glow.
 */
const HandTile = ({ tile, width, lifted, lit, enabled, drawn, drawnFrom, dealing, calm, onTap, onSlide, onSlidePick, onSlideDown, onHold, beat }: { tile: number; width: number; lifted: boolean; lit: boolean; enabled: boolean; drawn: boolean; drawnFrom: { x: number; y: number }; dealing: boolean; calm: boolean; onTap: () => void; onSlide: () => void; onSlidePick: () => void; onSlideDown: () => void; onHold: (held: boolean) => void; beat: SharedValue<number> | null }) => {
  const [lift] = useState(() => new Animated.Value(0));
  const taken = useRef({ dx: 0, dy: 0 });
  // When this tile's last slide ended: on the web the tile's press still fires as the finger lifts inside it, and that tap mustn't undo the slide.
  const slidAt = useRef(0);
  const turn = useContext(TurnContext);
  const live = useRef({ enabled, lifted, onSlide, onSlidePick, onSlideDown, onHold, turn });
  useEffect(() => {
    live.current = { enabled, lifted, onSlide, onSlidePick, onSlideDown, onHold, turn };
  });
  // eslint-disable-next-line react-hooks/refs -- the ref is read only inside the gesture callbacks, never while rendering
  const [responder] = useState(() =>
    PanResponder.create({
      // Up or down, a slide is the tile's: a slide down must never end as a tap, which on a picked tile would discard it.
      // Pressing the picked tile holds it from the start, before the hand's scrub is asked about the first move (see useScrub).
      onStartShouldSetPanResponderCapture: () => {
        if (live.current.enabled && live.current.lifted) live.current.onHold(true);
        return false;
      },
      // The picked tile takes a drag any way it goes; any other tile only one mostly up or down (sideways is the scrub's).
      onMoveShouldSetPanResponderCapture: (_, screen) => {
        const g = turnMove(live.current.turn, screen);
        const takes = live.current.enabled && (startsSlide(g.dx, g.dy) || (live.current.lifted && Math.hypot(g.dx, g.dy) > 10));
        // The responder counts from here once it has the touch; keep how far the slide had already gone.
        if (takes) {
          taken.current = { dx: g.dx, dy: g.dy };
          // While this tile is held, the hand's sideways scrub stays out of it (see useScrub).
          live.current.onHold(true);
        }
        return takes;
      },
      onPanResponderMove: (_, g) => lift.setValue(Math.min(0, slideSoFar(taken.current, turnMove(live.current.turn, g)).dy)),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, g) => {
        lift.setValue(0);
        live.current.onHold(false);
        slidAt.current = Date.now();
        if (!live.current.enabled) return;
        const { dx, dy } = slideSoFar(taken.current, turnMove(live.current.turn, g));
        const action = slideAction(dx, dy);
        if (action === "discard") live.current.onSlide();
        else if (action === "pick") live.current.onSlidePick();
        else if (action === "unpick") live.current.onSlideDown();
      },
      onPanResponderTerminate: () => {
        lift.setValue(0);
        live.current.onHold(false);
      },
    })
  );
  return (
    <Arrive from={drawn || dealing ? drawnFrom : { x: 0, y: 0 }} scale={drawn || dealing ? 0.6 : 1} duration={drawn ? FLY_MS : 260} calm={calm || (!drawn && !dealing)} style={{ ...(drawn ? { marginLeft: DRAWN_GAP } : {}), ...(lifted ? { zIndex: 2 } : {}) }}>
      <Animated.View style={{ transform: [{ translateY: lift }] }} {...responder.panHandlers}>
        {beat && !lifted ? <Glow beat={beat} style={{ ...styles.turnGlow, borderRadius: Math.max(3, width * 0.2) }} testID="mahjong-turn-glow" /> : null}
        <Tile
          tile={tile}
          width={width}
          lifted={lifted}
          lit={lit}
          onPress={
            enabled
              ? () => {
                  if (Date.now() - slidAt.current > SLID_TAP_MS) onTap();
                }
              : undefined
          }
          testID={`mahjong-tile-${tile}`}
        />
      </Animated.View>
    </Arrive>
  );
};

type Box = { x: number; y: number; width: number; height: number };
type HandShape = { rows: readonly (readonly number[])[]; size: number; drawn: number | null; /** Changes whenever the rows can move (tile size, row count, window): boxes measured under another key are stale. */ key: string };

/**
 * Scrubbing along your hand: a sideways drag owns the touch (a tile's own
 * up or down slide never starts), and picks whichever tile is under the
 * finger as it goes, one at a time. Lifting keeps that tile picked, as a tap
 * would; lifting off the hand keeps the last tile the finger was on.
 *
 * Each row is measured on screen when a drag starts, and its tiles are laid
 * out the way the row lays them (centred, a point apart, the drawn tile set
 * off), since on the web a tile's onLayout doesn't fire when it only moves.
 * The measurement comes back later, so the tile under the finger is picked
 * again once it's in, in case the hand had moved since the last one.
 */
const useScrub = (shape: HandShape, onPick: (tile: number) => void, enabled: boolean, held: { current: boolean }) => {
  const rowViews = useRef<(ViewInstance | null)[]>([]);
  const rowBoxes = useRef<({ key: string } & Box)[]>([]);
  const turn = useContext(TurnContext);
  const live = useRef({ shape, onPick, enabled, turn });
  const finger = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    live.current = { shape, onPick, enabled, turn };
  });
  // Boxes and the finger are kept in the table's own directions: turned back when the table is drawn turned.
  const measure = () =>
    rowViews.current.forEach((view, r) =>
      view?.measureInWindow((x, y, width, height) => {
        rowBoxes.current[r] = turnBox(live.current.turn, { key: live.current.shape.key, x, y, width, height });
        if (finger.current) pickAt(finger.current.x, finger.current.y);
      })
    );
  const rects = (): TileRect[] => {
    const { rows, size, drawn, key } = live.current.shape;
    const height = Math.round(size * TILE_RATIO);
    return rows.flatMap((row, r) => {
      // Only a box measured for the current layout counts: a row still waiting for its new box adds no tiles, so nothing is picked from where it used to be.
      const box = rowBoxes.current[r];
      if (!box || box.key !== key) return [];
      const lead = (tile: number) => (tile === drawn ? DRAWN_GAP : 0);
      const content = row.reduce((sum, tile) => sum + size + lead(tile), 0) + Math.max(0, row.length - 1) * HAND_GAP;
      let x = box.x + (box.width - content) / 2;
      return row.map((tile) => {
        x += lead(tile);
        const rect = { tile, x, y: box.y + box.height - height, width: size, height };
        x += size + HAND_GAP;
        return rect;
      });
    });
  };
  const pickAt = (pageX: number, pageY: number) => {
    if (held.current) return;
    const at = turnPoint(live.current.turn, pageX, pageY);
    finger.current = { x: pageX, y: pageY };
    const tile = tileUnder(rects(), at.x, at.y);
    if (tile !== null) live.current.onPick(tile);
  };
  // eslint-disable-next-line react-hooks/refs -- the refs are read only inside the gesture callbacks, never while rendering
  const [responder] = useState(() =>
    PanResponder.create({
      // Each touch starts with nothing held; the tile it lands on, asked after this, holds itself if it's the picked one.
      onStartShouldSetPanResponderCapture: () => {
        held.current = false;
        return false;
      },
      // Never while a tile is held: dragging a tile (one being slid, or the picked one) over the others mustn't lift them.
      onMoveShouldSetPanResponderCapture: (_, screen) => {
        const g = turnMove(live.current.turn, screen);
        return live.current.enabled && !held.current && startsScrub(g.dx, g.dy);
      },
      onPanResponderGrant: (_, g) => {
        measure();
        pickAt(g.x0, g.y0);
      },
      onPanResponderMove: (_, g) => pickAt(g.moveX, g.moveY),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: () => {
        finger.current = null;
      },
      onPanResponderTerminate: () => {
        finger.current = null;
      },
    })
  );
  return {
    handlers: responder.panHandlers,
    measure,
    rowRef: (r: number) => (view: ViewInstance | null) => {
      rowViews.current[r] = view;
    },
  };
};

/** Your own concealed tiles while watching: face down, in a row. */
const Backs = ({ count, width, room }: { count: number; width: number; room: number }) => {
  const size = Math.max(6, Math.min(width, Math.floor(room / Math.max(1, count)) - 1));
  return (
    <View style={styles.backs} accessible accessibilityLabel={`${count} tiles in hand`}>
      {Array.from({ length: count }, (_, i) => (
        <Tile key={i} tile={-1} width={size} back />
      ))}
    </View>
  );
};

/** The table's options, built like the World's settings: a glass card of rows with switches. */
const TableOptions = ({ open, top, right, width, twoRows, rowsMatter, labels, landscape, facingMe, onRows, onLabels, onLandscape, onFacingMe, onClose }: { open: boolean; top: number; right: number; width: number; twoRows: boolean; rowsMatter: boolean; labels: boolean; landscape: boolean; facingMe: boolean; onRows: (on: boolean) => void; onLabels: (on: boolean) => void; onLandscape: (on: boolean) => void; onFacingMe: (on: boolean) => void; onClose: () => void }) => {
  const overlay = useOverlayClock(open, 5);
  const close = useRef<ViewInstance | null>(null);
  useEscape(onClose);
  // Keyboard focus moves into the panel when it opens (the table behind is inert meanwhile; see MahjongTable).
  useEffect(() => {
    if (open && overlay.mounted) close.current?.focus();
  }, [open, overlay.mounted]);
  if (!overlay.mounted) return null;
  return (
    <View style={[StyleSheet.absoluteFill, styles.over]} pointerEvents={open ? "box-none" : "none"}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close table options" testID="mahjong-options-close">
        <Animated.View style={[StyleSheet.absoluteFill, styles.optionsScrim, scrimStyle(overlay)]} />
      </Pressable>
      <Animated.View style={[styles.optionsPanel, blurBehind, { top, right, width: Math.min(360, width - 28) }, popStyle(overlay)]} accessibilityViewIsModal role="dialog" aria-label="Table options" testID="mahjong-options-panel">
        <Animated.View style={[styles.optionsHeader, itemStyle(overlay, 0)]}>
          <View style={styles.optionsGear}>
            <Ionicons name="options" size={18} color={hud.onAccent} />
          </View>
          <Text style={styles.optionsTitle} accessibilityRole="header">
            Table options
          </Text>
          <View style={styles.grow} />
          <Pressable ref={close} onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close" testID="mahjong-options-x" style={({ pressed }) => [styles.optionsClose, pressed && styles.pressed]}>
            <Ionicons name="close" size={18} color={glass.text} />
          </Pressable>
        </Animated.View>
        <View style={styles.optionsRows}>
          {/* Where a whole hand fits in one row at the bigger size (a tablet, a desktop window), there's nothing to choose. */}
          <Row icon="phone-landscape-outline" title="On its side" note="Landscape, your hand in one row" style={itemStyle(overlay, 1)}>
            <Toggle on={landscape} label="Play the table on its side" onChange={onLandscape} testID="mahjong-option-landscape" />
            {/* Says which way it's set, for the iOS check, which can't read a switch: the option is kept in the Keychain, past the simulator's resets. */}
            <View collapsable={false} style={styles.marker} testID={landscape ? "mahjong-landscape-on" : "mahjong-landscape-off"} />
          </Row>
          {/* Your hand is one row on its side, so there's nothing to choose then. */}
          {rowsMatter && !landscape ? (
            <Row icon="albums-outline" title="Bigger hand" note="Your tiles in two rows" style={itemStyle(overlay, 2)}>
              <Toggle on={twoRows} label="Bigger hand in two rows" onChange={onRows} testID="mahjong-option-rows" />
            </Row>
          ) : null}
          <Row icon="compass-outline" title="Side players' tiles face me" note="Off: turned to their seats" style={itemStyle(overlay, 3)}>
            <Toggle on={facingMe} label="Side players' tiles face me" onChange={onFacingMe} testID="mahjong-option-side-tiles" />
            <View collapsable={false} style={styles.marker} testID={facingMe ? "mahjong-side-tiles-me" : "mahjong-side-tiles-owner"} />
          </Row>
          <Row icon="keypad-outline" title="Numbers on tiles" note="1–9, E S W N, C F P" style={itemStyle(overlay, 4)}>
            <Toggle on={labels} label="Numbers and letters on tiles" onChange={onLabels} testID="mahjong-option-labels" />
          </Row>
        </View>
      </Animated.View>
    </View>
  );
};

const LeaveConfirm = ({ question, onLeave, onStay }: { question: NonNullable<ReturnType<typeof leaveQuestion>>; onLeave: () => void; onStay: () => void }) => {
  useEscape(onStay);
  return (
    <View style={styles.resultWrap} testID="mahjong-give-up">
      <Pressable style={StyleSheet.absoluteFill} onPress={onStay} accessibilityRole="button" accessibilityLabel="Stay" testID="mahjong-give-up-backdrop" />
      <View style={[styles.result, styles.resultBody]} accessibilityViewIsModal>
        <Text style={styles.resultTitle} accessibilityRole="header">
          {question.title}
        </Text>
        {question.lines.map((line) => (
          <Text key={line} style={styles.confirmText}>
            {line}
          </Text>
        ))}
        <View style={styles.resultButtons}>
          <Chip label={question.leave} onPress={onLeave} testID="mahjong-give-up-confirm" />
          <Chip label="Stay" primary onPress={onStay} testID="mahjong-give-up-stay" />
        </View>
      </View>
    </View>
  );
};

const ResultCard = ({
  hand,
  seats,
  settled,
  mySeat,
  forCoins,
  minFaan,
  nameOf,
  onAgain,
  onLeave,
}: {
  hand: HandView;
  seats: readonly MahjongSeatView[];
  settled: Settled;
  mySeat: number | null;
  forCoins: boolean;
  minFaan: number;
  nameOf: (n: string) => string;
  onAgain: () => void;
  onLeave: () => void;
}) => {
  if (hand.stage.kind !== "over") return null;
  const result = hand.stage.result;
  const names = seats.map((s) => seatName(s, nameOf));
  const me = mySeat === null ? null : seats[mySeat];
  const waiting = seats.filter((s) => s.kind === "human" && !s.ready && !s.isMe && !s.away).map((s) => nameOf(s.name));
  const points = result.kind === "win" ? pointsOnly(result.pays).deltas : [0, 0, 0, 0];
  return (
    <View style={styles.resultWrap} pointerEvents="box-none">
      <ScrollView style={styles.result} contentContainerStyle={styles.resultBody} testID="mahjong-result">
        <Text style={styles.resultTitle} accessibilityRole="header">
          {resultTitle(result, names, mySeat)}
        </Text>
        {result.kind === "win" ? (
          <>
            <View style={styles.winHand}>
              {result.hand.map((tile) => (
                <Tile key={tile} tile={tile} width={22} lit={tile === result.tile} />
              ))}
            </View>
            <View style={styles.faanList}>
              {result.lines.map((line) => {
                const info = faanLine(line.id);
                return (
                  <View key={line.id} style={styles.faanRow} testID={`mahjong-faan-${line.id}`}>
                    <Text style={styles.faanZh}>{info.zh}</Text>
                    <Text style={styles.faanEn}>{info.en}</Text>
                    <Text style={styles.faanValue}>{`${line.faan}`}</Text>
                  </View>
                );
              })}
              <View style={[styles.faanRow, styles.faanTotal]} testID="mahjong-faan-total">
                <Text style={styles.faanZh} />
                <Text style={styles.faanEn}>Total</Text>
                <Text style={styles.faanValue}>{`${result.faan} faan`}</Text>
              </View>
              <View style={styles.faanRow} testID="mahjong-points">
                <Text style={styles.faanZh} />
                <Text style={styles.faanEn}>Points</Text>
                <Text style={styles.faanValue}>{`${result.points}`}</Text>
              </View>
              <Text style={styles.resultNote}>{minFaan === 0 ? "Chicken hands win at this table." : `${minFaan} faan to win at this table.`}</Text>
            </View>
          </>
        ) : (
          <Text style={styles.resultNote}>The wall ran out (流局). Nobody scores, and the deal passes on.</Text>
        )}
        {settled ? (
          <View style={styles.transfers} testID="mahjong-transfers">
            <Text style={styles.transferHead}>{forCoins ? "Points, and SOW coins at 8 points a coin (bots never pay or collect)" : "Points (no coins on this table)"}</Text>
            {seats.map((_seat, i) => (
              <View key={windBadge(hand.seats[i].wind)} style={styles.transfer}>
                <Text style={styles.transferName} numberOfLines={1}>
                  {names[i]}
                </Text>
                {forCoins ? (
                  <Text style={[styles.transferCoins, styles.transferPoints]}>{`${coinsWords(points[i])} pts`}</Text>
                ) : null}
                <Text style={[styles.transferCoins, forCoins && styles.transferPoints, settled.deltas[i] > 0 ? styles.up : settled.deltas[i] < 0 ? styles.down : null]}>
                  {forCoins ? `${coinsWords(settled.deltas[i])} 🪙` : coinsWords(settled.deltas[i])}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        {mySeat !== null ? (
          <View style={styles.resultButtons}>
            <Chip label={me?.ready ? "Waiting…" : "Play another round"} primary={!me?.ready} onPress={onAgain} testID="mahjong-again" />
            <Chip label="Leave table" onPress={onLeave} testID="mahjong-result-leave" />
          </View>
        ) : null}
        {mySeat !== null && me?.ready && waiting.length > 0 ? <Text style={styles.resultNote}>{`Waiting for ${waiting.join(", ")}`}</Text> : null}
      </ScrollView>
    </View>
  );
};

const freshSay = (say: Person["say"], now: number) => (say && now - say.at < BUBBLE_MS ? say.text : null);
const freshAct = (act: Person["act"], now: number) => (act && now - act.at < EMOTE_MS && isEmote(act.emote) ? EMOTES[act.emote].icon : null);

type Sizes = { key: string; across: number; side: number };

/**
 * The game, full screen over the World: you at the bottom with your hand,
 * B across with their melds along the top, A on your left and C on your
 * right down the sides with their melds (everyone's concealed tiles are a
 * count on their plate), and the four discard piles round the compass. The
 * World's chat log sits under the header with the clock beside it, under ✕.
 * Each seat's bubble and emote show beside them. Watching (no seat), East
 * sits at the bottom and every hand is face down.
 */
export const MahjongTable = (props: TableProps) => {
  const [landscape, setLandscape] = useWorldSetting("mahjongLandscape");
  const screen = useWindowDimensions();
  const forced = landscape === "on";
  // "On its side" with the window still upright: the app couldn't turn (or hasn't yet), so the table is drawn a quarter turn round for you to turn the phone.
  const turned = forced && drawnTurned(screen);
  const turn = useMemo<Turn>(() => ({ turned, width: screen.width }), [turned, screen.width]);
  // The same views either way, only their style changes: turning never remounts the table (a picked tile or a drag survives it).
  return (
    <TurnContext.Provider value={turn}>
      <View style={[StyleSheet.absoluteFill, turned && styles.turnedBox]} pointerEvents="box-none">
        <View
          style={
            turned
              ? { position: "absolute", left: screen.width, top: 0, width: screen.height, height: screen.width, transformOrigin: "top left", transform: [{ rotate: "90deg" }] }
              : StyleSheet.absoluteFill
          }
          pointerEvents="box-none"
          testID={turned ? "mahjong-turned" : undefined}
        >
          <Table {...props} turned={turned} forced={forced} onLandscape={(on) => setLandscape(on ? "on" : "off")} />
        </View>
      </View>
    </TurnContext.Provider>
  );
};

const Table = ({ table, seats, hand, settled, handNo, mySeat, people, muted, now, serverNow, nameOf, top: worldTop, bottom, busy, forCoins, minFaan, turnSeconds, claimSeconds, giveUpCost, chatLog, onChat, chatOpen, onCloseChat, onMove, onAgain, onLeave, turned, forced, onLandscape }: TableProps & { turned: boolean; forced: boolean; onLandscape: (on: boolean) => void }) => {
  // The space the table really has (on the web the World sits beside the app's menu), the window's until it's measured; drawn turned, the window's sides swap.
  const screen = useWindowDimensions();
  const window_ = turned ? { width: screen.height, height: screen.width } : screen;
  const [space, setSpace] = useState<{ width: number; height: number } | null>(null);
  const screenWidth = space?.width ?? window_.width;
  const screenHeight = space?.height ?? window_.height;
  const [rows, setRows] = useWorldSetting("mahjongRows");
  const [labels, setLabels] = useWorldSetting("mahjongLabels");
  const [facing, setFacing] = useWorldSetting("mahjongSideTiles");
  const [options, setOptions] = useState(false);
  const column = useRef<ViewInstance | null>(null);
  const optionsButton = useRef<ViewInstance | null>(null);
  const hadOptions = useRef(false);
  // While the options are open the table behind them is inert on the web (no tabbing to a tile and discarding it behind the
  // scrim); when they close, focus goes back to the Options button.
  useEffect(() => {
    if (Platform.OS === "web") {
      const node = domNode(column.current);
      if (options) node?.setAttribute("inert", "");
      else node?.removeAttribute("inert");
    }
    if (!options && hadOptions.current) optionsButton.current?.focus();
    hadOptions.current = options;
  }, [options]);
  const safe = useSafeAreaInsets();
  const insets = turned ? turnedInsets(safe) : safe;
  const top = turned ? insets.top + 6 : worldTop;
  // A phone on its side (the World lets it turn while you're at the table), decided as the World decides to hide its chat bar; always, with "On its side" on and a wide window.
  const sideways = isSideways(window_.width, window_.height) || (forced && window_.width > window_.height);
  // Sideways the notch and the rounded corners are at the sides: the table keeps inside them.
  const edgeLeft = sideways ? insets.left : 0;
  const edgeRight = sideways ? insets.right : 0;
  const bottomRoom = sideways ? Math.max(insets.bottom, 6) : bottom;
  const layout = tableLayout(screenWidth - edgeLeft - edgeRight, screenHeight, sideways);
  // One row whenever the whole hand fits in one at the bigger size; otherwise your choice (two rows by default, but one on a short screen).
  const twoRows = !layout.oneRow && handInTwoRows(rows, screenHeight);
  // Watching, your seat's tiles are a row of backs this wide (or smaller), and the hand keeps only their room.
  const backsSize = Math.round(layout.hand * 0.8);
  const [tableHeight, setTableHeight] = useState(0);
  const saver = useBatterySaver();
  // Turning the phone lays the table out again at once: anything that turn remounts is simply there, never flying across.
  const [laidOut, setLaidOut] = useState(sideways);
  const turning = laidOut !== sideways;
  useEffect(() => {
    if (!turning) return;
    // The next frame, once the new layout is drawn: from then on things that arrive fly in again.
    const frame = requestAnimationFrame(() => setLaidOut(sideways));
    return () => cancelAnimationFrame(frame);
  }, [turning, sideways]);
  const calm = saver || turning;
  const [barRoom, setBarRoom] = useState(0);
  // The table is full screen while it's open: no app sidebar or drawer, and on iPhone no status bar (the layout keeps to the safe area).
  useHideAppChrome(true);
  const viewer = mySeat ?? 0;
  const myRun = meldRun(hand.seats[viewer].melds, viewer, viewer);
  // Sideways, your plate, melds and hand share one row (see rowFit); the melds go above it only when they'd squeeze the hand too small.
  const row = sideways ? rowFit(layout, myRun) : null;
  const handSize = row ? row.size : twoRows ? layout.handTwo : layout.hand;
  const myMeld = row ? row.meld : layout.myMeld;
  const inRow = row !== null && !row.above;
  const rowLead = inRow ? ROW_PLATE + ROW_GAP + (myRun.tiles === 0 ? 0 : meldLength(myRun, myMeld) + ROW_GAP) : 0;
  const [chosen, setSelected] = useState<{ tile: number; step: number } | null>(null);
  // A tile of yours being slid up or down: the hand's sideways scrub leaves the other tiles alone meanwhile.
  const held = useRef(false);
  const [focused, setFocused] = useState<{ key: string; step: number } | null>(null);
  const [confirmingHand, setConfirmingHand] = useState<number | null>(null);
  const [zoom, setZoom] = useState<{ seat: number; hand: number } | null>(null);
  const zoomed = zoom?.hand === handNo ? zoom.seat : null;
  const confirming = confirmingHand === handNo;
  const setConfirming = (on: boolean) => setConfirmingHand(on ? handNo : null);
  const setZoomed = (seat: number | null) => setZoom(seat === null ? null : { seat, hand: handNo });
  const [mineHeight, setMineHeight] = useState(0);
  const stage = hand.stage;
  const myTurn = mySeat !== null && stage.kind === "turn" && stage.seat === mySeat && !busy;
  // Your turn flashes your tiles' glow (steady with battery saver or reduce-motion).
  const beat = useBeat(myTurn, calm);
  const selected = myTurn && chosen?.step === hand.step ? chosen.tile : null;
  const person = (seat: MahjongSeatView) => (seat.member ? people.find((p) => p.memberId === seat.member) : undefined);
  const lookOf = (seat: MahjongSeatView) => person(seat)?.look ?? null;
  const saidOf = (seat: MahjongSeatView) => (seat.member && !muted.has(seat.member) ? freshSay(person(seat)?.say, now) : null);
  const actOf = (seat: MahjongSeatView) => freshAct(person(seat)?.act, now);
  const active = stage.kind === "turn" ? stage.seat : null;
  const deadline = stage.kind === "turn" || stage.kind === "claim" ? stage.deadline : null;
  const lastDiscard = hand.last?.kind === "discard" && hand.last.tile !== undefined ? { seat: hand.last.seat, tile: hand.last.tile } : null;
  const myHand = mySeat === null ? null : hand.seats[mySeat].hand;
  const drawn = hand.mine?.drawn ?? null;
  const sorted = myHand ? [...myHand.filter((t) => t !== drawn), ...(drawn !== null && myHand.includes(drawn) ? [drawn] : [])] : [];
  const intro = stage.kind === "intro" ? introElapsed(stage.until, now) : null;
  const dealing = intro !== null && !calm && intro < INTRO.dealt;
  const handTiles = dealing ? [...sorted].sort((a, b) => ((a * 37) % 136) - ((b * 37) % 136)).slice(0, dealtCount(intro, sorted.length, calm)) : sorted;
  const concealedOf = (seat: number) => (intro === null ? hand.seats[seat].concealed : dealtCount(intro, hand.seats[seat].concealed, calm));
  const names = seats.map((s) => plateName(s, nameOf));
  const right = (viewer + 1) % 4;
  const across = (viewer + 2) % 4;
  const left = (viewer + 3) % 4;
  // A claim offered to you: its buttons, and which one is lit (with the tiles it would take from your hand).
  const choices = mySeat !== null && stage.kind === "claim" && hand.mine?.offer && !hand.mine.answered ? claimChoices(hand.mine.offer, stage.tile) : null;
  const focusKey = focused?.step === hand.step && choices?.some((c) => c.key === focused.key) ? focused.key : (choices && firstClaim(choices)?.key) ?? null;
  const focusChoice = choices?.find((c) => c.key === focusKey) ?? null;
  // Whether Actions (over your pile) has anything to press: what a sideways pop-up has to stay clear of.
  const actionsShown =
    mySeat !== null &&
    !!hand.mine &&
    !busy &&
    (choices !== null || (stage.kind === "turn" && stage.seat === mySeat && (!!hand.mine.win || hand.mine.kongs.length > 0 || selected !== null)));
  const claimLit = new Set(focusChoice && stage.kind === "claim" && myHand ? claimUses(focusChoice, myHand, stage.tile) : []);
  const shapeRows = handRows(handTiles, drawn, twoRows);
  const scrub = useScrub(
    { rows: shapeRows, size: handSize, drawn, key: `${handSize}:${shapeRows.length}:${screenWidth}x${screenHeight}` },
    (tile) => {
      if (myTurn && (chosen?.tile !== tile || chosen.step !== hand.step)) setSelected({ tile, step: hand.step });
    },
    myTurn,
    held
  );
  // Where in your hand the tile you let go sat, across from the middle of your pile: it flies from there into the pile.
  const [thrownAt, setThrownAt] = useState<{ tile: number; x: number } | null>(null);
  const discard = (tile: number) => {
    if (!myTurn) return;
    setThrownAt({ tile, x: handX(tile) });
    setSelected(null);
    onMove({ kind: "discard", tile });
  };
  // A tap picks a tile, or puts the picked one back; the Discard chip (or a slide up) lets it go.
  const pick = (tile: number) => {
    if (!myTurn) return;
    const next = tapPick(selected, tile);
    setSelected(next === null ? null : { tile: next, step: hand.step });
  };
  const question = leaveQuestion(stage.kind, mySeat !== null, forCoins, giveUpCost);
  const leave = () => {
    if (question) setConfirming(true);
    else onLeave();
  };
  const shownZoom = zoomShown(zoomed, stage.kind);
  // Below the across seat: A's and C's columns, and between them B's pile, the middle and yours.
  const region = Math.max(0, tableHeight - (sideways ? 0 : ACROSS_SEAT_HEIGHT) - TABLE_GAP);
  const shown = (i: number) => hand.seats[i].discards.filter((d) => !d.taken).length;
  const counts: PileCounts = { mine: shown(viewer), across: shown(across), left: shown(left), right: shown(right) };
  const piles = pileSizes({ layout, height: region, counts, cap: pileCap(layout, handSize), facing });
  // Within a hand the discards only ever shrink, so a claimed tile leaving a pile never makes the rest jump bigger.
  const sizesKey = `${handNo}:${layout.width}:${region}:${facing}`;
  const [kept, setKept] = useState<Sizes | null>(null);
  const floor = kept?.key === sizesKey ? kept : null;
  const sizes = { across: Math.min(piles.across, floor?.across ?? Infinity), side: Math.min(piles.side, floor?.side ?? Infinity) };
  if (region > 0 && (floor === null || sizes.across < floor.across || sizes.side < floor.side)) setKept({ key: sizesKey, ...sizes });
  const runOf = (i: number) => meldRun(hand.seats[i].melds, i, viewer);
  const melds = sideways
    ? meldSizeSideways({ layout, height: region, acrossLength: barRoom - ACROSS_PLATE - 8, across: runOf(across), left: meldHalves(hand.seats[left].melds, left, viewer), right: meldHalves(hand.seats[right].melds, right, viewer) })
    : meldSize({ layout, height: region, across: runOf(across), left: runOf(left), right: runOf(right) });
  const meldSeat = (owner: number): MeldSeat => ({ owner, viewer, names });
  // Your turn: a light tap on iOS as it starts (once a turn), besides the glow, the pill and the lit drawn tile.
  // Keyed on the turn itself, not on `busy`, so a move that fails and clears `busy` doesn't play the cue again.
  const yourTurnNow = mySeat !== null && stage.kind === "turn" && stage.seat === mySeat;
  const turnKey = yourTurnNow ? `${handNo}:${hand.step}` : null;
  useEffect(() => {
    if (turnKey === null || Platform.OS !== "ios") return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    // iOS has no live regions; VoiceOver hears it as an announcement (the web uses the polite region below).
    AccessibilityInfo.announceForAccessibility("Your turn");
  }, [turnKey]);
  // B's pile and yours take the height of the size they're drawn at (it may be kept smaller than this split's), and the middle the rest.
  const pileRows = acrossRowsOf(sideways);
  const acrossHeight = acrossHeightOf(sizes.across, pileRows);
  const middle = Math.max(0, region - 2 * acrossHeight - 2 * TABLE_GAP);
  // The wall's size: CENTRE on a phone, bigger on a big screen, never taller than the middle of the table.
  const wallAt = Math.max(CENTRE, Math.min(layout.wall, middle - 4));
  const kongCount = hand.seats.reduce((n, s) => n + s.melds.filter((meld) => meld.type === "kong").length, 0);
  // Where tiles fly from, roughly: the wall (the compass) for your draw, and each seat for its discard.
  const mineTopHeight = Math.max(34, myMeld * TILE_RATIO + 4);
  const handTop = inRow ? 0 : mineTopHeight + MINE_GAP;
  const compassAbove = handTop + acrossHeight + TABLE_GAP + middle / 2 + handSize * LIFT_ROOM + (twoRows ? handSize * TILE_RATIO + 4 : 0);
  const lastRow = handRows(handTiles, drawn, twoRows).at(-1) ?? [];
  const lastRowWidth = lastRow.length * (handSize + HAND_GAP) + DRAWN_GAP;
  // The hand is centred in what's left of its row after your plate and melds (sideways), and the compass is mid-table.
  const handBox = layout.inner - rowLead;
  const wallMiddle = { x: layout.inner / 2 - (rowLead + (handBox + lastRowWidth) / 2 - handSize / 2), y: -compassAbove };
  // A draw comes off its own stack of the wall (the one just taken), not the wall's middle.
  const stackAt = hand.last?.kind === "draw" ? stackOffset(frontSpot({ dealer: hand.dealer, breakAt: hand.breakAt, n: frontTaken(hand.wallLeft, kongCount) - 1 }), viewer, wallAt) : { x: 0, y: 0 };
  const drawnFrom = { x: wallMiddle.x + stackAt.x, y: wallMiddle.y + stackAt.y };
  // A tile's middle across from the middle of the table: the hand's row is centred in what's left after your plate and melds.
  const handX = (tile: number) => {
    const row = shapeRows.find((r) => r.includes(tile));
    if (!row) return 0;
    const i = row.indexOf(tile);
    return rowLead + handBox / 2 - layout.inner / 2 + (i - (row.length - 1) / 2) * (handSize + HAND_GAP);
  };
  const thrownX = lastDiscard && lastDiscard.seat === viewer && thrownAt?.tile === lastDiscard.tile ? thrownAt.x : 0;
  // A's and C's discards fly in from their seat columns.
  const sideReach = layout.side / 2 + TABLE_GAP + layout.sideWidth / 2;
  const fromSeat = { mine: { x: thrownX, y: handTop + acrossHeight / 2 }, across: { x: 0, y: -(ACROSS_SEAT_HEIGHT / 2 + acrossHeight / 2) } };
  const plate = (i: number, vertical: boolean) => (
    <SeatPlate seat={seats[i]} index={i} hand={hand} look={lookOf(seats[i])} active={active === i} concealed={concealedOf(i)} nameOf={nameOf} said={saidOf(seats[i])} emote={actOf(seats[i])} forCoins={forCoins} vertical={vertical} inward={i === right ? "left" : "right"} below={sideways && i === across} onOpen={setZoomed} />
  );
  const sideSeat = (i: number, turn: number) => (
    <View style={[styles.sideSeat, { height: region, width: layout.side }]} testID={`mahjong-player-${i}`}>
      {plate(i, true)}
      <SeatMelds melds={hand.seats[i].melds} size={melds} turn={turn} calm={calm} seat={meldSeat(i)} wrap={sideways} onOpen={setZoomed} testID={`mahjong-melds-${i}`} />
    </View>
  );
  const riverProps = (i: number) => ({ seat: hand.seats[i], index: i, name: names[i], lastDiscard, from: stage.kind === "claim" && stage.from === i, calm, onOpen: setZoomed });
  const intro_ = stage.kind === "intro";
  // The wall: tiles gone from the front (the deal and each draw) and from the back (a kong's replacement). Mid-deal it empties as the tiles go out.
  const front = intro !== null && !calm ? dealtSoFar(hand.dealer, (intro - INTRO.deal) / (INTRO.dealt - INTRO.deal)) : frontTaken(hand.wallLeft, kongCount);
  const drewNow = hand.last?.kind === "draw" ? hand.last : null;
  const tableWall = (size: number) => (
    <TableWall
      size={size}
      dealer={hand.dealer}
      breakAt={hand.breakAt}
      front={front}
      back={backTaken(kongCount)}
      viewer={viewer}
      wallLeft={intro !== null ? WALL_TILES - front : hand.wallLeft}
      taken={drewNow ? frontSpot({ dealer: hand.dealer, breakAt: hand.breakAt, n: front - 1 }) : null}
      takenKey={drewNow ? `${handNo}:${drewNow.step}` : null}
      drawnBy={drewNow && drewNow.seat !== mySeat ? (drewNow.seat - viewer + 4) % 4 : null}
      calm={calm}
      testID="mahjong-compass"
    />
  );
  const title = isMahjongTable(table) ? MAHJONG_TABLE_NAMES[table] : "Mahjong";
  // The round's wind is in the status beside the buttons; sideways the table's name gives way to it.
  const subtitle = `Hand ${handNo}`;
  const timerWho = stage.kind === "claim" ? (choices ? "Claim?" : "Claims") : active === null ? "" : active === mySeat ? "You" : names[active];
  const headerBottom = top + (sideways ? 50 : 38);
  // The countdown is a ring in the middle of the wall (Daniel, 3 Dec 2026), upright and sideways alike.
  const timer =
    deadline === null ? null : <TurnRing deadline={deadline} total={(stage.kind === "claim" ? claimSeconds : turnSeconds) * 1000} serverNow={serverNow} who={timerWho} mine={myTurn || choices !== null} wall={wallAt} calm={calm} />;
  // B's seat: across the top of the table, or sideways in the top bar between the title and the buttons.
  const acrossSeat = (
    <View style={[styles.acrossSeat, sideways && styles.acrossSeatBar]} onLayout={sideways ? (e) => setBarRoom(Math.floor(e.nativeEvent.layout.width)) : undefined} testID={`mahjong-player-${across}`}>
      {plate(across, false)}
      <SeatMelds melds={hand.seats[across].melds} size={melds} turn={0} calm={calm} seat={meldSeat(across)} onOpen={setZoomed} testID={`mahjong-melds-${across}`} />
    </View>
  );
  return (
    <TileLabels.Provider value={labels === "on"}>
    <View
      style={[StyleSheet.absoluteFill, styles.screen, { paddingLeft: edgeLeft, paddingRight: edgeRight }, gradientStyle(`radial-gradient(circle at 50% 45%, ${m.feltLight} 0%, ${m.felt} 55%, ${m.feltDark} 100%)`)]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width !== space?.width || height !== space?.height) setSpace({ width, height });
      }}
      testID={mySeat === null ? "mahjong-watching" : "mahjong-table"}
      accessibilityViewIsModal
    >
      <FocusedStatusBar hidden style="light" animated />
      {/* Always mounted, so a screen reader hears "Your turn" when it starts, wherever its focus is (the timer isn't in here). */}
      <Text style={styles.offscreen} accessibilityLiveRegion="polite" testID="mahjong-turn-announce">
        {yourTurnNow ? "Your turn" : ""}
      </Text>
      <View ref={column} style={[styles.column, { width: layout.width }]}>
        <View style={[styles.header, { paddingTop: top }, sideways && styles.headerSideways]}>
          <View style={sideways ? styles.titleBlockSideways : styles.titleBlock} accessible accessibilityRole="header" accessibilityLabel={`${title}, ${subtitle}`}>
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            <Text style={styles.subtitle} numberOfLines={1} testID="mahjong-round">
              {subtitle}
            </Text>
          </View>
          {sideways ? acrossSeat : null}
          <Status wallLeft={intro_ ? null : hand.wallLeft} roundWind={hand.roundWind} forCoins={forCoins} minFaan={minFaan} />
          {mySeat === null ? (
            <View style={styles.watchPill} testID="mahjong-watch-pill">
              <Ionicons name="eye" size={13} color={m.text} />
              {sideways ? null : <Text style={styles.watchText}>Watching</Text>}
            </View>
          ) : null}
          {/* Drawn turned, the World's chat bar would come up the wrong way round: bubbles at the seats still show. */}
          {sideways && !turned ? (
            <Pressable onPress={onChat} hitSlop={8} accessibilityRole="button" accessibilityLabel="Chat" aria-expanded={chatOpen} testID="mahjong-chat" style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
              <Ionicons name="chatbubble-ellipses-outline" size={18} color={m.text} />
            </Pressable>
          ) : null}
          <Pressable ref={optionsButton} onPress={() => setOptions((was) => !was)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Table options" aria-expanded={options} testID="mahjong-options" style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
            <Ionicons name="options" size={18} color={m.text} />
          </Pressable>
          <Pressable onPress={leave} hitSlop={8} accessibilityRole="button" accessibilityLabel={mySeat === null ? "Stop watching" : "Leave the table"} testID="mahjong-leave" style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
            <Ionicons name="close" size={18} color={m.text} />
          </Pressable>
        </View>
        {sideways ? null : (
          <View style={styles.chatLog} pointerEvents="box-none">
            {chatLog}
          </View>
        )}
        <View style={styles.table} onLayout={(e) => setTableHeight(Math.floor(e.nativeEvent.layout.height))}>
          {sideways ? null : acrossSeat}
          {region > 0 ? (
            <View style={[styles.region, { height: region }]}>
              {sideSeat(left, 90)}
              <View style={[styles.centreColumn, { width: layout.centre }]}>
                {intro_ ? <View style={{ height: acrossHeight }} /> : <AcrossRiver {...riverProps(across)} size={sizes.across} width={layout.centre} height={acrossHeight} rows={pileRows} thrownFrom={fromSeat.across} thrownScale={1.15} />}
                <View style={[styles.middle, { height: middle }]}>
                  {intro_ ? <View style={{ width: layout.sideWidth }} /> : <SideRiver {...riverProps(left)} size={sizes.side} width={layout.sideWidth} height={middle} side="left" facing={facing} reach={sideReach} />}
                  <View style={[styles.centreBox, { width: layout.wall }]}>
                    {intro_ ? null : tableWall(wallAt)}
                    {intro_ || !timer ? null : (
                      <View style={styles.ringAt} pointerEvents="none">
                        {timer}
                      </View>
                    )}
                  </View>
                  {intro_ ? <View style={{ width: layout.sideWidth }} /> : <SideRiver {...riverProps(right)} size={sizes.side} width={layout.sideWidth} height={middle} side="right" facing={facing} reach={sideReach} />}
                </View>
                {intro_ ? <View style={{ height: acrossHeight }} /> : <AcrossRiver {...riverProps(viewer)} size={sizes.across} width={layout.centre} height={acrossHeight} rows={pileRows} thrownFrom={fromSeat.mine} thrownScale={Math.max(1.15, handSize / Math.max(1, sizes.across))} />}
              </View>
              {sideSeat(right, -90)}
              {/* Over your own pile, across the table's whole width (not just its centre, where A's and C's newest discards are), so even on an iPhone SE the big chips fit in one row. */}
              {mySeat !== null && !intro_ ? (
                <View style={[styles.actionsOver, { minHeight: acrossHeight }]} pointerEvents="box-none">
                  <Actions hand={hand} mySeat={mySeat} choices={choices} focus={focusKey} busy={busy} picked={selected} size={sideways ? claimChipHeightSideways(screenHeight) : claimChipHeight(layout.inner)} onFocus={(key) => setFocused({ key, step: hand.step })} onMove={onMove} onDiscard={discard} />
                </View>
              ) : null}
            </View>
          ) : null}
          {intro_ ? (
            <View style={styles.introOver} pointerEvents="none">
              <Intro dice={hand.dice} dealer={hand.dealer} dealerName={names[hand.dealer]} viewer={viewer} wall={tableWall} until={stage.until} now={now} calm={calm} />
            </View>
          ) : null}
        </View>
        <View style={[styles.mine, { paddingBottom: bottomRoom }, inRow && styles.mineRow]} onLayout={(e) => setMineHeight(Math.ceil(e.nativeEvent.layout.height))}>
          <View style={[styles.mineTop, inRow ? styles.mineTopRow : { minHeight: mineTopHeight }]}>
            <View style={[styles.myPlate, sideways && styles.myPlateSideways, active === viewer && styles.seatActive]} accessible accessibilityLabel={`${names[viewer]}, ${windWords(hand.seats[viewer].wind)}${viewer === hand.dealer ? ", dealer" : ""}, ${forCoins ? "coins" : "points"} ${coinsWords(seats[viewer].net)}`} testID="mahjong-plate-bottom">
              <View>
                <SeatFace kind={faceKind(seats[viewer])} look={lookOf(seats[viewer])} name={seats[viewer].name} size={sideways ? 24 : 28} />
                <Bubble text={saidOf(seats[viewer])} emote={actOf(seats[viewer])} />
              </View>
              {sideways ? null : <Text style={styles.seatName}>{names[viewer]}</Text>}
              <Text style={[styles.wind, viewer === hand.dealer && styles.dealer]}>{windBadge(hand.seats[viewer].wind)}</Text>
              <Text style={[styles.score, seats[viewer].net > 0 ? styles.up : seats[viewer].net < 0 ? styles.down : null]}>{coinsWords(seats[viewer].net)}</Text>
            </View>
            <SeatMelds melds={hand.seats[viewer].melds} size={myMeld} turn={0} calm={calm} seat={meldSeat(viewer)} wrap={!inRow} testID="mahjong-melds-bottom" />
          </View>
          {/* Your turn lights your tiles (see HandTile); this wrapper only names it, and is always here so the tiles never remount when it starts. */}
          <View style={inRow ? styles.handInRow : undefined} testID={myTurn ? "mahjong-turn" : undefined} accessibilityLabel={myTurn ? "Your turn: tap a tile to pick it, then tap Discard or slide it up to discard it. Tap a picked tile again to put it back" : undefined}>
          <View
            onLayout={scrub.measure}
            {...scrub.handlers}
            style={[styles.handRows, { minHeight: mySeat === null ? backsSize * TILE_RATIO + 8 : (twoRows ? 2 : 1) * (handSize * TILE_RATIO + 4) + handSize * LIFT_ROOM }]}
            testID="mahjong-hand"
          >
            {mySeat === null ? (
              <View style={styles.hand}>
                <Backs count={concealedOf(viewer)} width={backsSize} room={handBox} />
              </View>
            ) : (
              shapeRows.map((row, r) => (
                <View key={r === 0 ? "first" : "second"} ref={scrub.rowRef(r)} style={[styles.hand, { gap: HAND_GAP }]}>
                  {row.map((tile) => (
                    <HandTile
                      key={tile}
                      tile={tile}
                      width={handSize}
                      lifted={selected === tile}
                      lit={claimLit.has(tile) || (myTurn && tile === drawn && selected !== tile)}
                      enabled={myTurn}
                      drawn={tile === drawn}
                      drawnFrom={drawnFrom}
                      dealing={dealing}
                      calm={calm}
                      onTap={() => pick(tile)}
                      onSlide={() => discard(tile)}
                      onSlidePick={() => {
                        if (myTurn) setSelected({ tile, step: hand.step });
                      }}
                      onSlideDown={() => setSelected(null)}
                      onHold={(on) => {
                        held.current = on;
                      }}
                      beat={myTurn ? beat : null}
                    />
                  ))}
                </View>
              ))
            )}
          </View>
          </View>
        </View>
      </View>
      <Callout hand={hand} names={names} calm={calm} />
      {shownZoom !== null ? (
        // Above your own pile, never over it: the claim chips float there, and your hand is below, so a popup never gets in the way of claiming or of your turn.
        // Sideways that's a short band, so it has the height down to your hand, except while Actions shows a claim or your turn's moves there.
        <View style={[styles.zoomArea, { bottom: sideways && !actionsShown ? mineHeight : mineHeight + acrossHeight + TABLE_GAP }]} pointerEvents="box-none">
          <Zoom seat={hand.seats[shownZoom]} index={shownZoom} name={names[shownZoom]} hand={hand} lastDiscard={lastDiscard} width={layout.zoom} concealed={concealedOf(shownZoom)} meldSeat={meldSeat(shownZoom)} wide={sideways} onClose={() => setZoomed(null)} />
        </View>
      ) : null}
      <ResultCard hand={hand} seats={seats} settled={settled} mySeat={mySeat} forCoins={forCoins} minFaan={minFaan} nameOf={nameOf} onAgain={onAgain} onLeave={onLeave} />
      {confirming && question ? (
        <LeaveConfirm
          question={question}
          onStay={() => setConfirming(false)}
          onLeave={() => {
            setConfirming(false);
            onLeave();
          }}
        />
      ) : null}
      {sideways && chatOpen ? (
        // Tapping the table closes the chat. It sits under the chat log, so the log still scrolls and its lines still open (the World's chat bar is above both).
        <Pressable style={[StyleSheet.absoluteFill, styles.over]} onPress={onCloseChat} accessibilityRole="button" accessibilityLabel="Close chat" testID="mahjong-chat-close" />
      ) : null}
      {sideways && chatOpen ? (
        <View style={[styles.chatOver, { top: headerBottom, left: edgeLeft + PAD }]} pointerEvents="box-none" testID="mahjong-chat-log">
          {chatLog}
        </View>
      ) : null}
      <TableOptions open={options} top={headerBottom} right={14 + edgeRight} width={screenWidth} twoRows={twoRows} rowsMatter={!layout.oneRow} labels={labels === "on"} landscape={forced} facingMe={facing === "me"} onRows={(on) => setRows(on ? "two" : "one")} onLabels={(on) => setLabels(on ? "on" : "off")} onLandscape={onLandscape} onFacingMe={(on) => setFacing(on ? "me" : "owner")} onClose={() => setOptions(false)} />
    </View>
    </TileLabels.Provider>
  );
};

const styles = StyleSheet.create({
  screen: { backgroundColor: m.felt, alignItems: "center" },
  // Behind a table drawn turned, for the moment the phone takes to turn: the felt, not the World.
  turnedBox: { overflow: "hidden", backgroundColor: m.feltDark },
  column: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: PAD + 4, paddingBottom: 6 },
  titleBlock: { flex: 1 },
  titleBlockSideways: { width: 112 },
  title: { fontFamily: fonts.display, fontSize: 15, lineHeight: 18, color: m.text },
  subtitle: { fontSize: 11.5, lineHeight: 14, fontWeight: "700", color: m.muted },
  watchPill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, height: 26, borderRadius: 13, backgroundColor: m.chip },
  watchText: { fontFamily: fonts.display, fontSize: 13, color: m.text },
  close: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: m.chip },
  pressed: { opacity: 0.7 },
  over: { zIndex: OVER },
  table: { flex: 1, paddingHorizontal: PAD },
  acrossSeat: { height: ACROSS_SEAT_HEIGHT, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  // Not clipped, so B's bubble can hang below the bar over the table (their melds are sized to fit beside the plate).
  acrossSeatBar: { flex: 1, minWidth: 0, height: 44, zIndex: 5 },
  headerSideways: { zIndex: 5 },
  acrossHead: { flexDirection: "row", alignItems: "center", gap: 6, padding: 3, borderRadius: 10 },
  region: { marginTop: TABLE_GAP, flexDirection: "row", gap: TABLE_GAP },
  sideSeat: { width: SIDE_COLUMN, alignItems: "center", gap: 6 },
  centreColumn: { gap: TABLE_GAP },
  offscreen: { position: "absolute", width: 1, height: 1, overflow: "hidden", opacity: 0 },
  turnGlow: { position: "absolute", top: -3, left: -3, right: -3, bottom: -3, backgroundColor: m.litSoft, borderWidth: 2, borderColor: m.lit, boxShadow: `0 0 12px 3px ${m.lit}` },
  chatLog: { paddingHorizontal: PAD, minHeight: 8 },
  chatOver: { position: "absolute", zIndex: OVER, maxWidth: 420, padding: 6, borderRadius: 14, backgroundColor: m.timerBacking },
  handRows: { gap: 4, justifyContent: "flex-end", borderRadius: 14, borderWidth: 2, borderColor: "transparent", marginHorizontal: -4, paddingHorizontal: 2, paddingBottom: 2 },
  sideHead: { alignItems: "center", gap: 2, padding: 3, borderRadius: 10, alignSelf: "stretch" },
  sideText: { alignItems: "center" },
  seatActive: { borderColor: m.lit, backgroundColor: m.litSoft },
  seatName: { fontFamily: fonts.display, fontSize: 12, color: m.text, maxWidth: 120 },
  badges: { flexDirection: "row", alignItems: "center", gap: 4 },
  badgesWrap: { flexWrap: "wrap", justifyContent: "center", maxWidth: SIDE_COLUMN - 4 },
  wind: { fontSize: 12, fontWeight: "800", color: m.text, paddingHorizontal: 4, borderRadius: 4, backgroundColor: m.chip, overflow: "hidden" },
  dealer: { backgroundColor: m.characters },
  concealed: { fontSize: 11, fontWeight: "900", color: m.shout, paddingHorizontal: 4, borderRadius: 4, backgroundColor: m.backOrange, overflow: "hidden", fontVariant: ["tabular-nums"] },
  score: { fontSize: 12, fontWeight: "800", color: m.muted, fontVariant: ["tabular-nums"] },
  up: { color: m.gain },
  down: { color: m.lose },
  emote: { position: "absolute", right: -10, top: -10, fontSize: 20 },
  bubble: { position: "absolute", zIndex: 5, bottom: "100%", marginBottom: 4, width: 150, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 10, backgroundColor: m.tile },
  bubbleRight: { left: -6 },
  bubbleBelow: { bottom: undefined, top: "100%", marginBottom: 0, marginTop: 4 },
  bubbleLeft: { right: -6 },
  emoteLeft: { right: undefined, left: -10 },
  bubbleText: { fontSize: 12.5, fontWeight: "600", color: m.honour },
  melds: { flexDirection: "row", flexWrap: "wrap", gap: MELD_GAP, justifyContent: "center" },
  meldsAcross: { flexDirection: "row", gap: MELD_GAP, alignItems: "center" },
  meldsDown: { alignItems: "center", gap: MELD_GAP },
  // Sideways, a side seat's melds run down two columns when one is too long.
  meldsDownWrap: { flex: 1, flexWrap: "wrap", alignContent: "center", alignItems: "center", gap: MELD_GAP },
  meld: { flexDirection: "row", gap: 1 },
  meldDown: { alignItems: "center", gap: 1 },
  // Over the piles round it, so a tile drawn off the wall flies over them.
  middle: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: TABLE_GAP, zIndex: 2 },
  centreBox: { alignItems: "center", justifyContent: "center" },
  // Over the wall's stacks and a tile flying off them: the ring is never under a table tile.
  ringAt: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center", zIndex: 4 },
  introOver: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  river: { gap: RIVER_GAP, justifyContent: "center", borderRadius: 6, alignItems: "center" },
  riverRow: { flexDirection: "row", gap: RIVER_GAP, justifyContent: "center" },
  sideRiver: { borderRadius: 6 },
  spot: { position: "absolute" },
  riverFrom: { backgroundColor: m.litSoft },
  stakes: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, backgroundColor: m.chip },
  stakesText: { fontSize: 11, fontWeight: "800", color: m.muted },
  status: { flexDirection: "row", alignItems: "center", gap: 4 },
  statusBack: { width: 7, height: 10, borderRadius: 2, backgroundColor: m.backOrange, borderWidth: StyleSheet.hairlineWidth, borderColor: m.backOrangeEdge, marginRight: 4 },
  statusCount: { color: m.text, fontVariant: ["tabular-nums"] },
  centreCoins: { color: m.win },
  zoomArea: { position: "absolute", left: 0, right: 0, top: 0, zIndex: OVER },
  zoomWide: { maxWidth: 560, maxHeight: "92%" },
  zoomHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  zoomHeadPad: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6 },
  // It shrinks to the card, which is at most 80% of the room above your pile, and scrolls: sideways that room is short.
  zoomScroll: { flexGrow: 0, flexShrink: 1 },
  zoomBody: { paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
  zoomLabel: { fontSize: 12, fontWeight: "800", color: m.muted, textTransform: "uppercase", letterSpacing: 0.6 },
  zoomTitle: { flex: 1, textAlign: "left" },
  zoomTag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: "hidden", fontSize: 13, fontWeight: "800", color: m.text, backgroundColor: m.chip },
  zoomFacts: { gap: 2 },
  zoomTiles: { flexDirection: "row", flexWrap: "wrap", gap: RIVER_GAP, justifyContent: "center" },
  mine: { gap: MINE_GAP, paddingHorizontal: PAD },
  mineTop: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  mineRow: { flexDirection: "row", alignItems: "flex-end", gap: ROW_GAP },
  mineTopRow: { flexWrap: "nowrap", alignItems: "flex-end", gap: ROW_GAP },
  handInRow: { flex: 1, minWidth: 0 },
  myPlate: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 4, paddingVertical: 2, borderRadius: 12, borderWidth: 2, borderColor: m.chip },
  myPlateSideways: { width: ROW_PLATE, flexDirection: "column", gap: 2, paddingHorizontal: 0, paddingVertical: 3, marginBottom: 2 },
  hand: { flexDirection: "row", alignItems: "flex-end", justifyContent: "center" },
  backs: { flexDirection: "row", gap: 1 },
  actionRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 8 },
  actionsOver: { position: "absolute", left: 0, right: 0, bottom: 0, justifyContent: "center", paddingHorizontal: 4 },
  action: { height: 30, paddingHorizontal: 10, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: m.chip, borderWidth: 1.5, borderColor: m.muted },
  // The focused chow (finger, pointer or keyboard on it): a lit ring, keeping the chip's own colour.
  actionLit: { borderColor: m.lit, borderWidth: 3 },
  discard: { borderWidth: 3, boxShadow: `0 4px 14px rgba(0,0,0,0.35)` },
  actionText: { fontFamily: fonts.display, fontSize: 13.5, color: m.text },
  chowTiles: { flexDirection: "row", alignItems: "center", gap: 3 },
  calloutWrap: { position: "absolute", left: 0, right: 0, top: "38%", alignItems: "center", zIndex: OVER },
  callout: {
    fontFamily: fonts.display,
    fontSize: 44,
    color: m.shout,
    textShadowColor: m.shoutEdge,
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 0,
    letterSpacing: 1,
    textAlign: "center",
  },
  calloutHu: { fontSize: 60, color: m.win },
  calloutWho: { fontFamily: fonts.display, fontSize: 16, color: m.text, textAlign: "center" },
  resultWrap: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center", padding: 16, zIndex: OVER },
  result: { flexGrow: 0, width: "100%", maxWidth: 400, maxHeight: "80%", borderRadius: 22, backgroundColor: m.feltDark, borderWidth: 2, borderColor: m.lit },
  resultBody: { padding: 16, gap: 12 },
  resultTitle: { fontFamily: fonts.display, fontSize: 21, color: m.win, textAlign: "center" },
  resultNote: { fontSize: 13, fontWeight: "600", color: m.muted, textAlign: "center" },
  confirmText: { fontSize: 14.5, fontWeight: "600", color: m.text, textAlign: "center" },
  winHand: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 1 },
  faanList: { gap: 4 },
  faanRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  faanTotal: { justifyContent: "center", paddingTop: 4, borderTopWidth: 1, borderTopColor: m.muted },
  faanZh: { width: 56, fontSize: 15, fontWeight: "800", color: m.text },
  faanEn: { flex: 1, fontSize: 14, fontWeight: "600", color: m.text },
  faanValue: { fontFamily: fonts.display, fontSize: 15, color: m.win },
  transfers: { gap: 4, padding: 10, borderRadius: 14, backgroundColor: m.chip },
  transferHead: { fontSize: 12, fontWeight: "700", color: m.muted },
  transfer: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  transferName: { flex: 1, fontSize: 14, fontWeight: "700", color: m.text },
  transferCoins: { fontFamily: fonts.display, fontSize: 15, color: m.muted, fontVariant: ["tabular-nums"] },
  // Points and coins in columns of their own, so each lines up down the list.
  transferPoints: { minWidth: 64, textAlign: "right" },
  huRow: { flexDirection: "row", alignItems: "baseline", gap: 6 },
  huFaan: { fontWeight: "700", opacity: 0.85 },
  resultButtons: { flexDirection: "row", gap: 8, justifyContent: "center", flexWrap: "wrap" },
  optionsScrim: { backgroundColor: glass.scrim },
  optionsPanel: { position: "absolute", borderRadius: 24, backgroundColor: Platform.OS === "web" ? glass.panel : glass.panelSolid, borderWidth: 1.5, borderColor: glass.edge, paddingTop: 12, overflow: "hidden", transformOrigin: "top right" },
  optionsHeader: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingBottom: 10 },
  optionsGear: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: hud.accent },
  optionsTitle: { fontFamily: fonts.display, fontSize: 19, color: glass.text },
  optionsClose: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: glass.row },
  optionsRows: { gap: 6, paddingHorizontal: 8, paddingBottom: 10 },
  grow: { flex: 1 },
  marker: { width: 1, height: 1 },
});
