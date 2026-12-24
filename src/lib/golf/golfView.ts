export type View = { zoom: number; x: number; y: number; turn: number; tilt: number };
type Pt = { x: number; y: number };
type Size = { width: number; height: number };

const CLOSEST = 3;
const FURTHEST = 0.4;
export const FLATTEST = 25;
export const STEEPEST = 80;
const STEP = 1.4;
const KEEP_IN = 0.06;
const OPEN_ZOOM = 1.5;
const OPEN_DOWN = 0.74;
const AHEAD = { left: 0.25, right: 0.75, up: 0.5, down: 0.78 };
const SLACK = 0.4;

export const FIT: View = { zoom: 1, x: 0, y: 0, turn: 0, tilt: 48 };

const within = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export const wrapped = (degrees: number): number => {
  const turn = ((degrees % 360) + 360) % 360;
  return turn > 180 ? turn - 360 : turn;
};

const settle = (zoom: number, shift: number, length: number) => {
  const spare = length * (1 - zoom);
  const slack = length * SLACK;
  return zoom <= 1 ? within(shift, spare / 2 - slack, spare / 2 + slack) : within(shift, spare - slack, slack);
};

const settled = (view: View, { width, height }: Size): View => ({ ...view, x: settle(view.zoom, view.x, width), y: settle(view.zoom, view.y, height) });

const noFurther = (from: number, wanted: number, allowed: number) => (allowed === wanted ? wanted : allowed < wanted ? Math.min(wanted, Math.max(allowed, from)) : Math.max(wanted, Math.min(allowed, from)));

export const zoomTo = (from: View, wanted: number, held: Pt, movedTo: Pt, size: Size): View => {
  const zoom = within(wanted, FURTHEST, CLOSEST);
  const grown = zoom / from.zoom;
  const moved = { ...from, zoom, x: movedTo.x - (held.x - from.x) * grown, y: movedTo.y - (held.y - from.y) * grown };
  const allowed = settled(moved, size);
  return { ...moved, x: noFurther(from.x, moved.x, allowed.x), y: noFurther(from.y, moved.y, allowed.y) };
};

export const zoomStep = (from: View, closer: boolean, around: Pt, size: Size): View => {
  const wanted = closer ? from.zoom * STEP : from.zoom / STEP;
  const passesFit = (from.zoom < 0.99 && wanted > 1) || (from.zoom > 1.01 && wanted < 1);
  return zoomTo(from, passesFit ? 1 : wanted, around, around, size);
};

export const leanTo = (from: View, turn: number, tilt: number): View => ({ ...from, turn: wrapped(turn), tilt: within(tilt, FLATTEST, STEEPEST) });

const TURN_PER_PIXEL = 0.4;
const TILT_PER_PIXEL = 0.24;
const SQUARE_WITHIN = 14;
const nearSquare = (turn: number, bend: (share: number) => number): number => {
  const square = Math.round(turn / 90) * 90;
  const off = turn - square;
  const share = Math.abs(off) / SQUARE_WITHIN;
  return share < 1 ? square + Math.sign(off) * SQUARE_WITHIN * bend(share) : turn;
};
const settling = (turn: number) => nearSquare(turn, (share) => share * share);
const unsettled = (turn: number) => nearSquare(turn, Math.sqrt);

export const draggedBy = (from: View, dx: number, dy: number): View => leanTo(from, settling(unsettled(from.turn) - dx * TURN_PER_PIXEL), from.tilt + dy * TILT_PER_PIXEL);

export const pinned = (view: View, unzoomed: Pt, to: Pt): View => ({ ...view, x: to.x - unzoomed.x * view.zoom, y: to.y - unzoomed.y * view.zoom });

export const openOn = (ball: Pt, { width, height }: Size, from: View = FIT): View => pinned({ ...from, zoom: OPEN_ZOOM }, ball, { x: width / 2, y: height * OPEN_DOWN });

export const onScreen = (view: View, at: Pt): Pt => ({ x: at.x * view.zoom + view.x, y: at.y * view.zoom + view.y });

const inside = (view: View, ball: Pt, { width, height }: Size, { left, right, up, down }: typeof AHEAD): View => {
  const at = onScreen(view, ball);
  const x = view.x + within(at.x, width * left, width * right) - at.x;
  const y = view.y + within(at.y, height * up, height * down) - at.y;
  return x === view.x && y === view.y ? view : { ...view, x, y };
};

export const keepInView = (view: View, ball: Pt, size: Size): View => inside(view, ball, size, { left: KEEP_IN, right: 1 - KEEP_IN, up: KEEP_IN, down: 1 - KEEP_IN });

export const lookAhead = (view: View, ball: Pt, size: Size): View => (view.zoom <= 1 ? keepInView(view, ball, size) : inside(view, ball, size, AHEAD));

export const canZoom = (view: View, closer: boolean): boolean => (closer ? view.zoom < CLOSEST - 0.01 : view.zoom > FURTHEST + 0.01);

export const isFit = (view: View): boolean =>
  Math.abs(view.zoom - FIT.zoom) < 0.01 && Math.hypot(view.x, view.y) < 2 && Math.abs(view.tilt - FIT.tilt) < 0.5 && Math.abs(wrapped(view.turn - FIT.turn)) < 0.5;

export const between = (from: View, to: View, share: number): View => {
  const mix = (a: number, b: number) => a + (b - a) * share;
  return {
    zoom: mix(from.zoom, to.zoom),
    x: mix(from.x, to.x),
    y: mix(from.y, to.y),
    turn: share === 1 ? to.turn : wrapped(from.turn + wrapped(to.turn - from.turn) * share),
    tilt: mix(from.tilt, to.tilt),
  };
};
