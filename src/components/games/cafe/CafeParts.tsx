import { alikeColour } from "@shared/cafeAlike";
import { stoneColour } from "@shared/cafeStones";
import { CAFE_GAME_ORDER, CAFE_GAMES, type CafeGameKind, type Side } from "@shared/cafeGames";
import { fonts } from "@/theme";
import { worldColours } from "@/worldColours";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { CafePiece } from "./CafeBoards";
import { useCafeTheme } from "./cafeTheme";
import { Solid3D } from "./Solid3D";
import { ANCHOR } from "../../../lib/anchor";

const Dot = ({ colour, size }: { colour: string; size: number }) => <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colour }} />;

const GLYPH_PIECES: readonly { id: string; side: Side }[] = [
  { id: "tl", side: "a" },
  { id: "tr", side: "b" },
  { id: "bl", side: "b" },
  { id: "br", side: "a" },
];

const GLYPH_PITS: readonly { id: string; stone: Side | null }[] = [
  { id: "1", stone: "a" },
  { id: "2", stone: null },
  { id: "3", stone: "b" },
  { id: "4", stone: "b" },
  { id: "5", stone: "a" },
  { id: "6", stone: null },
];

/** Whose side is whose, beside a name: the game's own piece in that player's colour. Quarti's are wood and Tac's a flat stone; the others play a disc. */
export const SideToken = ({ kind, side, size }: { kind?: CafeGameKind; side: Side; size: number }) => {
  if (kind === "stones") {
    return (
      <View style={{ width: size, height: size }} testID={`cafe-token-${stoneColour(side)}`}>
        <View style={[styles.glyphSolid, { left: size * 0.5, top: size * 0.6 }]}>
          <Solid3D solid={{ shape: "square", w: 0.76, h: 0.2, wood: stoneColour(side) }} cell={size} yaw={-0.25} />
        </View>
      </View>
    );
  }
  if (kind !== "alike") return <CafePiece side={side} size={size} />;
  return (
    <View style={{ width: size, height: size }} testID={`cafe-token-${alikeColour(side)}`}>
      <View style={[styles.glyphSolid, { left: size * 0.5, top: size * 0.66 }]}>
        <Solid3D solid={{ shape: "round", w: 0.84, h: 0.3, wood: alikeColour(side) }} cell={size} yaw={0} />
      </View>
    </View>
  );
};

/**
 * The colours of the line that says whose turn it is. Tac's stones are the same
 * in light and dark mode but the theme's side colours aren't, so its words are
 * plain and its timer is the stones' colour: a player has one colour throughout.
 */
export const useTurnColours = (kind: CafeGameKind | null | undefined, side: Side) => {
  const c = useCafeTheme();
  return kind === "stones" ? { words: c.text, bar: worldColours.table3d[stoneColour(side)].top } : { words: c[side].turn, bar: c[side].fill };
};

export const GameGlyph = ({ kind, size = 22 }: { kind: CafeGameKind; size?: number }) => {
  const c = useCafeTheme();
  const unit = size / 2;
  if (kind === "fourInARow" || kind === "fiveInARow") {
    const order = GLYPH_PIECES;
    return (
      <View style={[styles.glyph, { width: size, height: size }, kind === "fiveInARow" && { backgroundColor: c.fiveWoodTop, borderRadius: 4 }]}>
        {order.map(({ id, side }) => (
          <View key={id} style={[styles.centre, { width: unit, height: unit }]}>
            <Dot colour={c[side].fill} size={unit - 3} />
          </View>
        ))}
      </View>
    );
  }
  if (kind === "ticTacToe") {
    return (
      <View style={[styles.glyph, { width: size, height: size, backgroundColor: c.tttBoard, borderRadius: 4 }]}>
        <View style={[styles.centre, { width: unit, height: unit }]}>
          <Text style={[styles.glyphX, { color: c.a.fill }]}>✕</Text>
        </View>
        <View style={{ width: unit, height: unit }} />
        <View style={{ width: unit, height: unit }} />
        <View style={[styles.centre, { width: unit, height: unit }]}>
          <View style={{ width: unit - 3, height: unit - 3, borderRadius: unit, borderWidth: 2, borderColor: c.b.fill }} />
        </View>
      </View>
    );
  }
  if (kind === "mancala") {
    // A little wooden board: two rows of three pits, a few with stones in.
    const pit = (size - 8) / 3;
    return (
      <View style={[styles.glyphBoard, { width: size, height: size, backgroundColor: c.wood, borderColor: c.rim }]}>
        {GLYPH_PITS.map(({ id, stone }) => (
          <View key={id} style={[styles.centre, { width: pit, height: pit, borderRadius: pit / 2, backgroundColor: c.hole }]}>
            {stone ? <Dot colour={c[stone].hi} size={pit * 0.5} /> : null}
          </View>
        ))}
      </View>
    );
  }
  if (kind === "memoryMatch") {
    // Two cards: one face down, one turned over to show a sunflower.
    const w = size * 0.5;
    const h = size * 0.72;
    return (
      <View style={[styles.glyphCards, { width: size, height: size }]}>
        <View style={[styles.glyphCard, { width: w, height: h, backgroundColor: c.rim, borderColor: c.peg, transform: [{ rotate: "-10deg" }] }]} />
        <View style={[styles.glyphCard, styles.centre, { width: w, height: h, marginLeft: -w * 0.22, backgroundColor: c.tttTile, borderColor: c.tttTileEdge, transform: [{ rotate: "8deg" }] }]}>
          <Text style={{ fontSize: w * 0.62 }}>🌻</Text>
        </View>
      </View>
    );
  }
  if (kind === "alike") {
    // A tall dark round piece behind a short light square one with a hollow top.
    return (
      <View style={{ width: size, height: size }}>
        <View style={[styles.glyphSolid, { left: size * 0.34, top: size * 0.68 }]}>
          <Solid3D solid={{ shape: "round", w: 0.52, h: 0.82, wood: "dark" }} cell={size} yaw={0} />
        </View>
        <View style={[styles.glyphSolid, { left: size * 0.67, top: size * 0.76 }]}>
          <Solid3D solid={{ shape: "square", w: 0.5, h: 0.3, hollow: true, wood: "light" }} cell={size} yaw={-0.25} />
        </View>
      </View>
    );
  }
  if (kind === "stones") {
    // A little stack of flat stones beside a standing one.
    return (
      <View style={{ width: size, height: size }}>
        <View style={[styles.glyphSolid, { left: size * 0.68, top: size * 0.62 }]}>
          <Solid3D solid={{ shape: "square", w: 0.46, d: 0.16, h: 0.72, wood: "slate" }} cell={size} yaw={-0.3} />
        </View>
        <View style={[styles.glyphSolid, { left: size * 0.36, top: size * 0.78 }]}>
          <Solid3D solid={{ shape: "square", w: 0.52, h: 0.2, wood: "slate" }} cell={size} yaw={-0.25} />
        </View>
        <View style={[styles.glyphSolid, { left: size * 0.36, top: size * 0.66 }]}>
          <Solid3D solid={{ shape: "square", w: 0.52, h: 0.2, wood: "clay" }} cell={size} yaw={-0.25} />
        </View>
      </View>
    );
  }
  if (kind === "reversi") {
    // A disc caught mid-turn: half one colour, half the other.
    const disc = size - 6;
    return (
      <View style={[styles.glyph, styles.centre, { width: size, height: size, backgroundColor: c.fiveWoodTop, borderRadius: 4 }]}>
        <View style={[styles.glyphRow, { width: disc, height: disc, borderRadius: disc / 2 }]}>
          <View style={[styles.glyphHalf, { backgroundColor: c.a.fill }]} />
          <View style={[styles.glyphHalf, { backgroundColor: c.b.fill }]} />
        </View>
      </View>
    );
  }
  return (
    <View style={[styles.glyphBox, { width: size, height: size, borderColor: c.a.fill }]}>
      <View style={[styles.glyphFill, { backgroundColor: c.a.box }]} />
      {[0, 1, 2, 3].map((corner) => (
        <View key={corner} style={[styles.glyphPeg, { backgroundColor: c.peg, left: corner % 2 ? size - 6 : -2, top: corner > 1 ? size - 6 : -2 }]} />
      ))}
    </View>
  );
};

export const GameTiles = ({ onPick, testPrefix, only }: { onPick: (kind: string) => void; testPrefix: string; only?: (kind: CafeGameKind) => boolean }) => {
  const c = useCafeTheme();
  return (
    <View style={styles.tiles}>
      {CAFE_GAME_ORDER.filter((kind) => only?.(kind) ?? true).map((kind) => (
        <Pressable
          key={kind}
          onPress={() => onPick(kind)}
          accessibilityRole="button"
          accessibilityLabel={CAFE_GAMES[kind].label}
          testID={`${testPrefix}-${kind}`}
          style={({ pressed }) => [styles.tile, { backgroundColor: pressed ? c.tilePressed : c.tile, borderColor: c.tileEdge }]}
        >
          <GameGlyph kind={kind} />
          <Text style={[styles.tileText, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
            {CAFE_GAMES[kind].label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  centre: { alignItems: "center", justifyContent: "center" },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  tile: { flexGrow: 1, flexBasis: "40%", flexDirection: "row", alignItems: "center", gap: 7, paddingVertical: 11, paddingHorizontal: 9, borderRadius: 16, borderWidth: 1 },
  tileText: { flexShrink: 1, fontFamily: fonts.display, fontSize: 13.5, letterSpacing: -0.2 },
  glyph: { flexDirection: "row", flexWrap: "wrap", overflow: "hidden" },
  glyphBoard: { flexDirection: "row", flexWrap: "wrap", alignContent: "center", justifyContent: "center", gap: 1, padding: 2, borderRadius: 5, borderWidth: 1 },
  glyphRow: { flexDirection: "row", overflow: "hidden" },
  glyphCards: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  glyphCard: { borderRadius: 3, borderWidth: 1 },
  glyphHalf: { flex: 1 },
  glyphX: { fontSize: 10, fontWeight: "900", lineHeight: 11 },
  glyphBox: { borderWidth: 2, borderRadius: 3 },
  glyphFill: { flex: 1, margin: 2, borderRadius: 2 },
  glyphSolid: ANCHOR,
  glyphPeg: { position: "absolute", width: 6, height: 6, borderRadius: 3 },
});
