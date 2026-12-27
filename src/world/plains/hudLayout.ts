import type { HudSpot, HudSpots } from "@shared/plainsHud";
import { FENCE_Z, type MapBox } from "../../../shared/plainsLayout";
import { TILT } from "./plainsCamera";

export type HudLayout = Required<HudSpots>;

export const POTIONS_RIGHT = 148;
export const POTION_RING_SIZE = 36;
export const POTION_BOTTOM = 22;
export const ATTACK_SIZE = 82;
export const ATTACK_EDGE = 24;
export const ATTACK_NUDGE = 12;
export const ATTACK_BOTTOM = 26;
export const ULTIMATE_SIZE = 60;
const ULTIMATE_BOTTOM = 114;
export const SKILL_RING_SIZE = 50;
export const SKILL_BOX_SIZE = SKILL_RING_SIZE + 4;
export const SKILL_ICON_SIZE = 22;
export const SKILL_EDGE = 6;
export const ULTIMATE_KEY = "t";

export const SKILL_RINGS = [
  { key: "q", right: 100, bottom: 40 },
  { key: "e", right: 88, bottom: 94 },
  { key: "r", right: 80, bottom: 160 },
  { key: "f", right: 20, bottom: 182 },
] as const;
/** The potion slot's box and the gap it keeps from the bars. */
const POTION_ROOM = 44;
const BARS_MIN_HALF = 140;
const BARS_MAX_HALF = 180;
/** How far the potion slot goes up, above the bars, where it doesn't fit beside the Bag. */
export const POTIONS_LIFT = 64;

export const barsHalfWidth = (width: number, rightEdge: number) => Math.max(BARS_MIN_HALF, Math.min(BARS_MAX_HALF, width / 2 - rightEdge - POTIONS_RIGHT - POTION_ROOM));

/** The bars' least gap from the screen's left edge and from the Q ring. */
const BARS_EDGE = 8;

/**
 * Where the HP and EXP bars go across: centred, unless that runs them under the Q ring and the attack button, as on
 * a phone held upright, where those covered the HP numbers and "Top". Then the bars end short of the Q ring, and
 * reach left towards the screen's edge for the length they lose.
 */
export const barsSpan = (width: number, rightEdge: number) => {
  const half = barsHalfWidth(width, rightEdge);
  const ringLeft = width - Math.max(SKILL_EDGE, SKILL_RINGS[0].right + rightEdge) - SKILL_RING_SIZE - BARS_EDGE;
  const right = Math.min(width / 2 + half, ringLeft);
  const left = Math.max(BARS_EDGE, Math.min(width / 2 - half, right - 2 * BARS_MIN_HALF));
  return { left, width: right - left };
};

const barsRight = (width: number, rightEdge: number) => {
  const span = barsSpan(width, rightEdge);
  return span.left + span.width;
};

/** Whether the potion slot sits above the bars instead of beside them: on narrow screens (iPhone SE turned, Plains QA on #759) it would cover the HP numbers. */
export const potionsLifted = (width: number, rightEdge: number) => width - (POTIONS_RIGHT + rightEdge) - POTION_ROOM < barsRight(width, rightEdge);

export const LABEL_WIDTH = 140;
const LABEL_EDGE = 8;

/** The HUD's top-right button row: where it starts across, and where it ends down. */
export type ButtonRow = { left: number; bottom: number };

/**
 * Where a portal's label goes: over the portal, but kept inside the screen and
 * clear of the top-right buttons, which sit over the far portal's corner of
 * each map (Plains QA on #760).
 */
export const labelSpot = (want: { left: number; top: number }, screen: { width: number; height: number }, buttons: ButtonRow, width = LABEL_WIDTH) => {
  const left = Math.max(LABEL_EDGE, Math.min(screen.width - width - LABEL_EDGE, want.left));
  const underButtons = left + width > buttons.left && want.top < buttons.bottom + LABEL_EDGE;
  return { left, top: Math.max(LABEL_EDGE, underButtons ? buttons.bottom + LABEL_EDGE : want.top) };
};

const MINIMAP_GAP = 8;
export const MAP_NAME_HEIGHT = 20;
const CHAT_GAP = 12;
const CHAT_MIN_WIDTH = 200;
const CHAT_MAX_WIDTH = 520;
/** The shop starts level with the chat log so its header covers it. */
export const SHOP_EDGE = 10;

/** The rim along the minimap panel's inner edges, outside the board. */
export const MINIMAP_RIM = 2;
/** The largest dot's half width: every dot's middle stays this far inside the board, so none shows cut in half. */
export const MINIMAP_DOT_EDGE = 5;
/** The board's rounded bottom-right corner. */
export const MINIMAP_CORNER = 12;
/**
 * The board's widths. #977's were 220 and 150 with the sky in the picture; without it they are wider by as much, so the
 * board is as tall as #977's and the map drawn bigger (Daniel: "a bit bigger overall").
 */
export const MINIMAP_WIDTH = { big: 250, small: 170 } as const;
/**
 * How far over the fence the minimap's drawing starts: the strip the fence stands in. The field pictures carry about
 * 2.5 units of sky (or cave roof, or wall) above that, which on the minimap was a pale band with nothing in it
 * (Daniel, 16 Dec: "the latest release for minimap still looks quite broken").
 */
const MINIMAP_OVER_FENCE = 0.9;

/** The part of a map's field picture the minimap draws: all of it but the sky over the fence. */
export const minimapArea = (art: MapBox): MapBox => ({ ...art, minZ: Math.max(art.minZ, FENCE_Z - MINIMAP_OVER_FENCE) });

type Rect = { left: number; top: number; width: number; height: number };

/**
 * A dot on a `width` by `height` board, moved in just far enough that all of it shows: off the straight edges, and in
 * the rounded bottom-right corner, back inside the curve.
 */
export const dotInBoard = (dot: { left: number; top: number }, width: number, height: number) => {
  const left = Math.min(Math.max(dot.left, MINIMAP_DOT_EDGE), width - MINIMAP_DOT_EDGE);
  const top = Math.min(Math.max(dot.top, MINIMAP_DOT_EDGE), height - MINIMAP_DOT_EDGE);
  const middle = { left: width - MINIMAP_CORNER, top: height - MINIMAP_CORNER };
  const out = { left: left - middle.left, top: top - middle.top };
  const reach = Math.hypot(out.left, out.top);
  const most = MINIMAP_CORNER - MINIMAP_DOT_EDGE;
  if (out.left <= 0 || out.top <= 0 || reach <= most) return { left, top };
  return { left: middle.left + (out.left * most) / reach, top: middle.top + (out.top * most) / reach };
};

/** The camera's rectangle cut to the board, so all four of its sides show even where the camera sees past the map. */
export const sightInBoard = (sight: Rect, width: number, height: number): Rect => {
  const left = Math.min(Math.max(sight.left, 0), width);
  const top = Math.min(Math.max(sight.top, 0), height);
  return { left, top, width: Math.max(0, Math.min(sight.left + sight.width, width) - left), height: Math.max(0, Math.min(sight.top + sight.height, height) - top) };
};

/**
 * The map meets the safe corner. Keep clear of the top buttons and the right half where players can put
 * skill rings. When chat won't fit between the map and the buttons it sits below the map's name.
 *
 * `panel` is the backing: it runs from the screen's own corner, round the island (Daniel on #977:
 * "To the very edge"), with its rim outside the board. `mapBox` is the board, where the drawing, the camera's
 * rectangle, the dots and the tap target go: inside the safe area, and the drawing fills it exactly.
 */
export const minimapLayout = (screenWidth: number, { left, top }: { left: number; top: number }, buttons: ButtonRow, setting: "big" | "small", art: MapBox) => {
  const area = minimapArea(art);
  const right = Math.min(buttons.left - MINIMAP_GAP, screenWidth / 2);
  // Give chat its full width while the large board can still exceed its old 176 pt size.
  const besideLimit = buttons.left - left - 2 * CHAT_GAP - CHAT_MIN_WIDTH;
  const large = besideLimit >= 184 ? Math.min(MINIMAP_WIDTH.big, besideLimit) : MINIMAP_WIDTH.big;
  const width = Math.max(0, Math.min(setting === "small" ? MINIMAP_WIDTH.small : large, right - left - MINIMAP_RIM));
  const height = width * (area.maxZ - area.minZ) * TILT / (area.maxX - area.minX);
  const rimLeft = left > 0 ? MINIMAP_RIM : 0;
  const rimTop = top > 0 ? MINIMAP_RIM : 0;
  const panel = { left: left - rimLeft, top: top - rimTop, width: rimLeft + width + MINIMAP_RIM, height: rimTop + height + MINIMAP_RIM, rimLeft, rimTop };
  // The whole field picture at the board's scale, raised so its sky sits above the board's top edge, cut off.
  const k = width / (area.maxX - area.minX);
  const picture = { left: 0, top: (art.minZ - area.minZ) * k * TILT, width, height: (art.maxZ - art.minZ) * k * TILT };
  const name = { left, top: panel.top + panel.height + MINIMAP_GAP };
  const bottom = name.top + MAP_NAME_HEIGHT;
  const from = left + width + CHAT_GAP;
  const room = buttons.left - CHAT_GAP - from;
  const beside = room >= CHAT_MIN_WIDTH;
  const chatWidth = beside ? Math.min(CHAT_MAX_WIDTH, room) : Math.max(0, right - left);
  const chatLeft = beside ? from + (room - chatWidth) / 2 : left;
  return {
    area,
    panel,
    mapBox: { left, top, width, height },
    picture,
    name,
    chat: { left: chatLeft, width: chatWidth, top: beside ? top + SHOP_EDGE : bottom + CHAT_GAP },
  };
};

export const CARD_PADDING = 16;
const WORLD_MAP_MAX_ZOOM = 1.4;
const WORLD_MAP_CHROME = 180;

/** How far the World map opens zoomed in: more on a tall screen, up to 1.4 times, never below its own size. */
export const worldMapZoom = (screenHeight: number, boardHeight: number) => Math.max(1, Math.min(WORLD_MAP_MAX_ZOOM, (screenHeight - WORLD_MAP_CHROME) / boardHeight));

/**
 * Whether any of a portal's art is on screen: its label shows only then, not
 * pinned to the edge while the portal is off screen (Daniel, 4 Dec: "only show
 * the different portals and the recommended levels when they appear on the
 * screen not all the time"). `at` is the portal's foot; the art is `width`
 * wide and stands 80% above it.
 */
export const portalInView = (at: { x: number; y: number }, width: number, screen: { width: number; height: number }) => {
  const height = width * (223 / 320);
  return at.x + width / 2 > 0 && at.x - width / 2 < screen.width && at.y + height * 0.2 > 0 && at.y - height * 0.8 < screen.height;
};

/** A portal label's two lines (name, level) and the gap below them. */
export const LABEL_HEIGHT = 44;

export const HUD_GRID = 16;
const HUD_GAP = 4;
const HUD_TOP_CLEAR = 72;
export const BAG_BOTTOM = 0;
export const BAG_HEIGHT = 28;
/** The Bag's tap box: TapBox's 44-point minimum, with the pill centred in it. */
export const BAG_BOX = 44;
/**
 * The Bag sits under the bars, at their right end, out of the joystick's corner (Daniel, 9 Dec 2026), so the bars
 * sit 4 points above its pill. Only its tap box's padding reaches under them, and the bars take no touches.
 */
export const BARS_BOTTOM = BAG_BOTTOM + (BAG_BOX + BAG_HEIGHT) / 2 + 4;
export const BARS_CLEAR = BARS_BOTTOM + 44;
const NOTICE_HALF_WIDTH = 140;
export const HUD_PIECES = ["attack", 0, 1, 2, 3, "potion", "ultimate"] as const;

export type HudPiece = (typeof HUD_PIECES)[number];
export type HudScreen = { width: number; height: number; rightEdge: number; insets: { top: number; bottom: number } };

const sizes: Record<HudPiece, number> = { attack: ATTACK_SIZE, potion: POTION_RING_SIZE, ultimate: ULTIMATE_SIZE, 0: SKILL_RING_SIZE, 1: SKILL_RING_SIZE, 2: SKILL_RING_SIZE, 3: SKILL_RING_SIZE };
export const pieceSize = (piece: HudPiece) => sizes[piece];
export const spotOf = (spots: HudLayout, piece: HudPiece) => (typeof piece === "number" ? spots.skills[piece] : spots[piece]);
const withSpot = (spots: HudLayout, piece: HudPiece, spot: HudSpot): HudLayout =>
  typeof piece === "number" ? { ...spots, skills: spots.skills.map((was, i) => (i === piece ? spot : was)) } : { ...spots, [piece]: spot };

const ULTIMATE_GAP = ULTIMATE_BOTTOM - ATTACK_BOTTOM - ATTACK_SIZE;
const aboveAttack = (attack: HudSpot): HudSpot => ({ right: attack.right + (ATTACK_SIZE - ULTIMATE_SIZE) / 2, bottom: attack.bottom + ATTACK_SIZE + ULTIMATE_GAP });

export const defaultSpots = (screen: HudScreen): HudLayout => ({
  skills: SKILL_RINGS.map((ring) => ({ right: Math.max(SKILL_EDGE, ring.right + screen.rightEdge), bottom: ring.bottom + screen.insets.bottom })),
  potion: { right: POTIONS_RIGHT + screen.rightEdge, bottom: (potionsLifted(screen.width, screen.rightEdge) ? POTIONS_LIFT : 0) + POTION_BOTTOM + screen.insets.bottom },
  attack: { right: ATTACK_NUDGE + screen.rightEdge, bottom: ATTACK_BOTTOM + screen.insets.bottom },
  ultimate: aboveAttack({ right: ATTACK_NUDGE + screen.rightEdge, bottom: ATTACK_BOTTOM + screen.insets.bottom }),
});

export const sameSpots = (a: HudLayout, b: HudLayout) => HUD_PIECES.every((piece) => spotOf(a, piece).right === spotOf(b, piece).right && spotOf(a, piece).bottom === spotOf(b, piece).bottom);

const onGrid = (low: number, high: number) => {
  const from = Math.ceil(low / HUD_GRID) * HUD_GRID;
  const to = Math.floor(high / HUD_GRID) * HUD_GRID;
  return from <= to ? { from, to } : { from: low, to: Math.max(low, high) };
};

export const spotBounds = (piece: HudPiece, screen: HudScreen) => {
  const size = pieceSize(piece);
  return {
    right: onGrid(Math.max(SKILL_EDGE, screen.rightEdge - ATTACK_EDGE), screen.width / 2 - size),
    bottom: onGrid(screen.insets.bottom + SKILL_EDGE, screen.height - screen.insets.top - HUD_TOP_CLEAR - size),
  };
};

const within = (n: number, range: { from: number; to: number }) => Math.min(range.to, Math.max(range.from, n));

export const snapSpot = (piece: HudPiece, want: HudSpot, screen: HudScreen): HudSpot => {
  const bounds = spotBounds(piece, screen);
  return { right: within(Math.round(want.right / HUD_GRID) * HUD_GRID, bounds.right), bottom: within(Math.round(want.bottom / HUD_GRID) * HUD_GRID, bounds.bottom) };
};

type Ring = { x: number; y: number; r: number };
const ringAt = (piece: HudPiece, spot: HudSpot): Ring => {
  const r = pieceSize(piece) / 2;
  return { x: spot.right + r, y: spot.bottom + r, r };
};
const touching = (a: Ring, b: Ring) => Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r + HUD_GAP;
type Box = { right: { from: number; to: number }; bottom: { from: number; to: number } };
const barsBox = (screen: HudScreen): Box => {
  const span = barsSpan(screen.width, screen.rightEdge);
  return { right: { from: screen.width - span.left - span.width, to: screen.width - span.left }, bottom: { from: 0, to: screen.insets.bottom + BARS_CLEAR } };
};
const overBox = (ring: Ring, box: Box) => {
  const dx = Math.max(box.right.from - ring.x, 0, ring.x - box.right.to);
  const dy = Math.max(box.bottom.from - ring.y, 0, ring.y - box.bottom.to);
  return Math.hypot(dx, dy) < ring.r;
};

type Placed = { piece: HudPiece; spot: HudSpot }[];

export const clashes = (piece: HudPiece, spot: HudSpot, others: Placed, screen: HudScreen) => {
  const ring = ringAt(piece, spot);
  return overBox(ring, barsBox(screen)) || others.some((other) => other.piece !== piece && touching(ring, ringAt(other.piece, other.spot)));
};

const nearestFree = (piece: HudPiece, want: HudSpot, others: Placed, screen: HudScreen): HudSpot | null => {
  const target = snapSpot(piece, want, screen);
  if (!clashes(piece, target, others, screen)) return target;
  const bounds = spotBounds(piece, screen);
  let best: HudSpot | null = null;
  let bestAway = Infinity;
  for (let right = bounds.right.from; right <= bounds.right.to; right += HUD_GRID) {
    for (let bottom = bounds.bottom.from; bottom <= bounds.bottom.to; bottom += HUD_GRID) {
      const away = Math.hypot(right - target.right, bottom - target.bottom);
      if (away >= bestAway || clashes(piece, { right, bottom }, others, screen)) continue;
      best = { right, bottom };
      bestAway = away;
    }
  }
  return best;
};

const placedOf = (spots: HudLayout, shown: readonly HudPiece[]): Placed => shown.map((piece) => ({ piece, spot: spotOf(spots, piece) }));

export const placeSpot = (spots: HudLayout, piece: HudPiece, want: HudSpot, screen: HudScreen, shown: readonly HudPiece[] = HUD_PIECES): HudLayout => {
  const spot = nearestFree(piece, want, placedOf(spots, shown), screen);
  return spot ? withSpot(spots, piece, spot) : spots;
};

export const shownSpots = (spots: HudLayout, withUltimate: boolean): HudSpots => (withUltimate ? spots : { skills: spots.skills, potion: spots.potion, attack: spots.attack });

export const fitSpots = (saved: HudSpots | undefined, screen: HudScreen): HudLayout => {
  const fallback = defaultSpots(screen);
  if (!saved) return fallback;
  const wanted: HudLayout = { ...saved, attack: saved.attack ?? fallback.attack, ultimate: saved.ultimate ?? fallback.ultimate };
  let fitted = fallback;
  const placed: Placed = [];
  for (const piece of HUD_PIECES) {
    const want = piece === "ultimate" && !saved.ultimate ? aboveAttack(fitted.attack) : spotOf(wanted, piece);
    const spot = nearestFree(piece, want, placed, screen);
    if (!spot) return fallback;
    placed.push({ piece, spot });
    fitted = withSpot(fitted, piece, spot);
  }
  return fitted;
};

export const NOTICE_GAP = 6;
export const NOTICE_HEIGHT = 80;
type HudBox = { right: number; bottom: number; size: number };

const inBand = (box: HudBox, bottom: number, height: number) => box.bottom < bottom + height && box.bottom + box.size > bottom;

export const noticeSpan = (width: number, bottom: number, boxes: readonly HudBox[], height = NOTICE_HEIGHT) => {
  let left = width / 2 - NOTICE_HALF_WIDTH;
  let right = width / 2 + NOTICE_HALF_WIDTH;
  for (const box of boxes) {
    const boxLeft = width - box.right - box.size;
    const boxRight = width - box.right;
    if (!inBand(box, bottom, height) || boxRight <= left || boxLeft >= right) continue;
    if (boxLeft + box.size / 2 >= width / 2) right = Math.min(right, boxLeft - NOTICE_GAP);
    else left = Math.max(left, boxRight + NOTICE_GAP);
  }
  return { left, width: Math.max(0, right - left) };
};

export const NOTICE_MIN_WIDTH = 240;

export const noticeSpot = (screen: { width: number; height: number; top: number }, bottom: number, boxes: readonly HudBox[], height = NOTICE_HEIGHT) => {
  let at = bottom;
  let widest = { ...noticeSpan(screen.width, at, boxes, height), bottom: at };
  for (let tries = 0; tries < boxes.length && widest.width < NOTICE_MIN_WIDTH; tries++) {
    const blocking = boxes.filter((box) => inBand(box, at, height));
    if (blocking.length === 0) break;
    at = Math.max(...blocking.map((box) => box.bottom + box.size)) + NOTICE_GAP;
    if (at + height > screen.height - screen.top - HUD_TOP_CLEAR) break;
    const span = { ...noticeSpan(screen.width, at, boxes, height), bottom: at };
    if (span.width > widest.width) widest = span;
  }
  return widest;
};
