import { HEIGHT, WIDTH } from "./worldMapLayout";

type Size = { width: number; height: number };
type Point = { x: number; y: number };
export type Camera = { scale: number; x: number; y: number };
type ZoomRange = { least: number; most: number };
type Detail = "full" | "compact";
export type Box = { left: number; right: number; top: number; bottom: number };

/** The whole board in the smallest phone's window: 267 high on a 375-point screen held sideways. */
export const MIN_SCALE = 0.345;
const REGION_TITLES_FROM = 0.6;
export const MAX_SCALE = 2;
export const ZOOM_STEP = 1.5;
export const COMPACT_BELOW = 0.9;
export const COMPACT_MARK = 0.75;
/** Below this the compact marks shrink with the board, or a spot's name would touch the mark under it. */
const SHRINK_BELOW = 0.43;
export const COMPACT_LABEL_SIZE = 10;
export const DRAG_TAP_GRACE_MS = 250;
const WHEEL_ZOOM_RATE = 0.01;
const STEP_EPSILON = 0.001;

const clamp = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));

export const fitScale = (window: Size) => Math.max(MIN_SCALE, Math.min(window.width / WIDTH, window.height / HEIGHT));

export const zoomRange = (window: Size, start: number): ZoomRange => ({ least: Math.min(start, fitScale(window)), most: Math.max(start * 2, MAX_SCALE) });

const settle = (offset: number, content: number, room: number) => (content <= room ? (room - content) / 2 : clamp(offset, room - content, 0));

export const clampCamera = (camera: Camera, window: Size): Camera => ({
  scale: camera.scale,
  x: settle(camera.x, WIDTH * camera.scale, window.width),
  y: settle(camera.y, HEIGHT * camera.scale, window.height),
});

export const openingCamera = (scale: number, at: Point | null, window: Size): Camera =>
  clampCamera({ scale, x: at ? window.width / 2 - at.x * scale : 0, y: at ? window.height / 2 - at.y * scale : 0 }, window);

export const fitCamera = (window: Size, range: ZoomRange): Camera => clampCamera({ scale: clamp(fitScale(window), range.least, range.most), x: 0, y: 0 }, window);

export const zoomAt = (camera: Camera, scale: number, focal: Point, window: Size, range: ZoomRange): Camera => {
  const next = clamp(scale, range.least, range.most);
  const grow = next / camera.scale;
  return clampCamera({ scale: next, x: focal.x - (focal.x - camera.x) * grow, y: focal.y - (focal.y - camera.y) * grow }, window);
};

const unclampedPinch = (start: Camera, factor: number, startFocal: Point, focal: Point, range: ZoomRange): Camera => {
  const next = clamp(start.scale * factor, range.least, range.most);
  const grow = next / start.scale;
  return { scale: next, x: focal.x - (startFocal.x - start.x) * grow, y: focal.y - (startFocal.y - start.y) * grow };
};

export const pinchCamera = (start: Camera, factor: number, startFocal: Point, focal: Point, window: Size, range: ZoomRange): Camera => clampCamera(unclampedPinch(start, factor, startFocal, focal, range), window);

export const panCamera = (start: Camera, dx: number, dy: number, window: Size): Camera => clampCamera({ ...start, x: start.x + dx, y: start.y + dy }, window);

/** A finger on the map, where the map's own top-left corner is 0, 0 (turned with the map when it is drawn turned). */
export type Finger = { id: number; x: number; y: number };

/** How far a finger goes before a touch is a drag, not a tap on a place. */
export const DRAG_SLOP = 8;
/** A second tap this soon after the first, and this near it, zooms in a step there. */
export const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_SLOP = 30;

const middleOf = (fingers: readonly Finger[]): Point => ({
  x: fingers.reduce((sum, f) => sum + f.x, 0) / fingers.length,
  y: fingers.reduce((sum, f) => sum + f.y, 0) / fingers.length,
});

const spreadOf = (fingers: readonly Finger[], middle: Point) => fingers.reduce((sum, f) => sum + Math.hypot(f.x - middle.x, f.y - middle.y), 0) / fingers.length;

/**
 * Moves the camera as the fingers moved from `was` to `now`, the way a map in the hand does (Daniel, 15 Dec: "it should
 * drag as I drag my finger across it and when i pinch it should zoom"): the map point under the fingers' middle stays
 * under it, and two or more fingers zoom by how much further apart they are, round that point. Only fingers down both
 * times count, so putting one down or lifting one moves nothing. Until then a drag and a pinch were two gestures that
 * shared one starting camera, so a second finger, or lifting one, threw the map back to where the other began.
 */
const fingersMove = (camera: Camera, was: readonly Finger[], now: readonly Finger[], range: ZoomRange): Camera => {
  const after = now.filter((f) => was.some((w) => w.id === f.id));
  if (after.length === 0) return camera;
  const before = after.map((f) => was.find((w) => w.id === f.id) ?? f);
  const [from, to] = [middleOf(before), middleOf(after)];
  const spread = after.length > 1 ? spreadOf(before, from) : 0;
  const factor = spread > 1 ? spreadOf(after, to) / spread : 1;
  return unclampedPinch(camera, factor, from, to, range);
};

export const fingersCamera = (camera: Camera, was: readonly Finger[], now: readonly Finger[], window: Size, range: ZoomRange): Camera => clampCamera(fingersMove(camera, was, now, range), window);

/** The camera and the fingers a touch is measured from. */
export type Grip = { camera: Camera; fingers: readonly Finger[] };

const sameFingers = (a: readonly Finger[], b: readonly Finger[]) => a.length === b.length && a.every((f) => b.some((g) => g.id === f.id));

/**
 * The camera for the fingers `now`, measured from where they were taken hold of (`grip`), not from the last event:
 * a browser sends each finger's move on its own, and step by step half a two-finger pan reads as a pinch, which the
 * zoom limit then cuts short (the map shrank 3% in a two-finger pan near the most zoom). When a finger goes down or
 * lifts, the map stays where it is (`last`, the camera the last move gave) and the grip starts again from there: measured
 * from the old grip with only the fingers left, lifting one finger of a pinch undid the pinch. It starts again when an
 * edge stops the map too, so dragging back moves it at once.
 */
export const gripCamera = (grip: Grip, last: Camera, now: readonly Finger[], window: Size, range: ZoomRange): { camera: Camera; grip: Grip } => {
  if (!sameFingers(grip.fingers, now)) return { camera: last, grip: { camera: last, fingers: now } };
  const free = fingersMove(grip.camera, grip.fingers, now, range);
  const camera = clampCamera(free, window);
  const stopped = camera.x !== free.x || camera.y !== free.y;
  return { camera, grip: stopped ? { camera, fingers: now } : grip };
};

/** Whether any finger is further than `DRAG_SLOP` from where it went down. */
export const pastSlop = (down: readonly Finger[], now: readonly Finger[]) =>
  now.some((f) => {
    const from = down.find((d) => d.id === f.id);
    return from !== undefined && Math.hypot(f.x - from.x, f.y - from.y) > DRAG_SLOP;
  });

/** Whether a tap at `at` follows one at `last` closely enough to zoom in. */
export const isDoubleTap = (last: { at: Point; time: number } | null, at: Point, time: number) =>
  last !== null && time - last.time <= DOUBLE_TAP_MS && Math.hypot(at.x - last.at.x, at.y - last.at.y) <= DOUBLE_TAP_SLOP;

/** A double tap zooms in one step round where it landed. */
export const doubleTapCamera = (camera: Camera, at: Point, window: Size, range: ZoomRange): Camera => zoomAt(camera, camera.scale * ZOOM_STEP, at, window, range);

export const onScreen = (camera: Camera, at: Point): Point => ({ x: camera.x + at.x * camera.scale, y: camera.y + at.y * camera.scale });

const inWindow = (point: Point, window: Size) => point.x >= 0 && point.x <= window.width && point.y >= 0 && point.y <= window.height;

const stepFocal = (camera: Camera, here: Point | null, window: Size): Point => {
  const mine = here ? onScreen(camera, here) : null;
  return mine && inWindow(mine, window) ? mine : { x: window.width / 2, y: window.height / 2 };
};

const nudge = (offset: number, low: number, high: number, room: number) => (high - low > room ? offset : low < 0 ? offset - low : high > room ? offset - (high - room) : offset);

export const revealHere = (camera: Camera, here: Point, window: Size): Camera => {
  const at = onScreen(camera, here);
  const { dot, here: tag } = spotBoxes(camera.scale, "");
  return clampCamera(
    {
      scale: camera.scale,
      x: nudge(camera.x, at.x + Math.min(dot.left, tag.left), at.x + Math.max(dot.right, tag.right), window.width),
      y: nudge(camera.y, at.y + Math.min(dot.top, tag.top), at.y + Math.max(dot.bottom, tag.bottom), window.height),
    },
    window,
  );
};

/**
 * Pans just enough to show a place's dot and names: a place reached with Tab on the web comes into view
 * (CodeRabbit on #884). A browser can only scroll the window right or down, so it can't do this itself.
 */
export const revealSpot = (camera: Camera, spot: Point, title: string, window: Size): Camera => {
  const at = onScreen(camera, spot);
  const box = touchBox(camera.scale, title);
  return clampCamera({ scale: camera.scale, x: nudge(camera.x, at.x + box.left, at.x + box.right, window.width), y: nudge(camera.y, at.y + box.top, at.y + box.bottom, window.height) }, window);
};

export const stepCamera = (camera: Camera, direction: 1 | -1, here: Point | null, window: Size, range: ZoomRange): Camera => {
  const zoomed = zoomAt(camera, camera.scale * ZOOM_STEP ** direction, stepFocal(camera, here, window), window, range);
  const mine = here ? onScreen(camera, here) : null;
  return here && mine && inWindow(mine, window) ? revealHere(zoomed, here, window) : zoomed;
};

export const canZoom = (camera: Camera, direction: 1 | -1, range: ZoomRange) => (direction === 1 ? camera.scale < range.most - STEP_EPSILON : camera.scale > range.least + STEP_EPSILON);

export const isFit = (camera: Camera, window: Size, range: ZoomRange) => Math.abs(camera.scale - fitCamera(window, range).scale) < STEP_EPSILON;

type Wheel = { deltaX: number; deltaY: number; zoom: boolean; at: Point };

export const wheelCamera = (camera: Camera, wheel: Wheel, window: Size, range: ZoomRange): Camera =>
  wheel.zoom ? zoomAt(camera, camera.scale * Math.exp(-wheel.deltaY * WHEEL_ZOOM_RATE), wheel.at, window, range) : panCamera(camera, -wheel.deltaX, -wheel.deltaY, window);

export const detailAt = (scale: number): Detail => (scale < COMPACT_BELOW ? "compact" : "full");

export const markScale = (scale: number) => (detailAt(scale) === "compact" ? COMPACT_MARK * Math.min(1, scale / SHRINK_BELOW) : scale);

/** A spot's name zoomed far out: its last word, so "3" for The Plains 3 and "Camp" for The Lantern Camp. */
export const shortName = (title: string) => title.split(" ").at(-1) ?? title;

const box = (half: number, top: number, bottom: number, shift = 0): Box => ({ left: shift - half, right: shift + half, top, bottom });

export const DOT = 28;
export const HERE_RING = 4;

type SpotBoxes = { dot: Box; badge: Box; here: Box; labels: Box[] };

/** Half a letter of a place's name at full detail, at 12 points. */
const NAME_HALF_LETTER = 3.1;

export const spotBoxes = (scale: number, title: string): SpotBoxes => {
  const m = markScale(scale);
  const r = (DOT / 2) * m;
  const dot = box(r, -r, r);
  if (detailAt(scale) === "compact") {
    const half = Math.max(7, shortName(title).length * 3.3);
    const under = r + 4 * m;
    return { dot, badge: { left: -r + 2 - 16 * m, right: -3, top: -r + 2, bottom: -r + 17 }, here: box(r + HERE_RING * m, -r - HERE_RING * m, r + HERE_RING * m), labels: [box(half, under, under + COMPACT_LABEL_SIZE + 2)] };
  }
  // The name as wide as it is drawn (about 6.2 points a letter at 12 points: "The Caverns 3" is 80 wide on the web), and
  // never less than the 74 it was first given. A fixed 74 let the Caverns' long names run into each other.
  const nameHalf = Math.max(37, title.length * NAME_HALF_LETTER);
  return { dot, badge: { left: -30 * m, right: -4 * m, top: -18 * m, bottom: -2 * m }, here: box(45 * m, -40 * m, -23 * m), labels: [box(nameHalf * m, 18 * m, 34 * m), box(25 * m, 34 * m, 48 * m)] };
};

export const touchBox = (scale: number, title: string): Box => {
  const { dot, labels } = spotBoxes(scale, title);
  return [dot, ...labels].reduce((all, one) => ({ left: Math.min(all.left, one.left), right: Math.max(all.right, one.right), top: Math.min(all.top, one.top), bottom: Math.max(all.bottom, one.bottom) }));
};

export const REGION_TITLE_TALL = 12;
export const REGION_TITLE_FONT = 9;

/** Zoomed far out, an area's name is a plain word with no label paper behind it, as there is no room for that. */
export const regionTitlesFar = (scale: number) => scale < REGION_TITLES_FROM;

export const regionTitleSpacing = (scale: number) => (detailAt(scale) === "compact" ? 0 : 0.6);

export const regionTitleHalf = (scale: number, title: string) => title.length * (2.8 + regionTitleSpacing(scale)) + 6;

export const regionTitleScale = (scale: number) => Math.max(detailAt(scale) === "compact" ? 0 : scale, COMPACT_LABEL_SIZE / REGION_TITLE_FONT);

/** Half as wide as the widest area's name is for its letters, at the smallest readable size ("Mountains"). */
const FAR_TITLE_HALF_LETTER = 3.06;

export const regionTitleBox = (scale: number, title: string): Box => {
  // The word's ink, not its 12 px line: a mark may come as near as the top of a letter.
  if (regionTitlesFar(scale)) return box(shortName(title).length * FAR_TITLE_HALF_LETTER, 1, COMPACT_LABEL_SIZE + 1);
  const m = regionTitleScale(scale);
  return box(regionTitleHalf(scale, title) * m, 0, REGION_TITLE_TALL * m);
};
