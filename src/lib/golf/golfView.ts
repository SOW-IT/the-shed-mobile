export type View = { zoom: number; x: number; y: number; turn: number; tilt: number };
type Pt = { x: number; y: number };
type Size = { width: number; height: number };

const CLOSEST = 3;
const FURTHEST = 0.4;
export const FLATTEST = 25;
export const STEEPEST = 80;
const STEP = 1.4;
const KEEP_IN = 0.25;
const KEEP_IN_WHOLE = 0.06;
const SLACK = 0.4;

export const FIT: View = { zoom: 1, x: 0, y: 0, turn: 0, tilt: 48 };

const within = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export const wrapped = (degrees: number): number => {
  const turn = ((degrees % 360) + 360) % 360;
  return turn > 180 ? turn - 360 : turn;
};

export const SPARE = ((1 - FURTHEST) / 2 + SLACK) / FURTHEST;

const settle = (zoom: number, shift: number, length: number) => {
  const spare = length * (1 - zoom);
  const slack = length * SLACK;
  return zoom <= 1 ? within(shift, spare / 2 - slack, spare / 2 + slack) : within(shift, spare - slack, slack);
};

const settled = (view: View, { width, height }: Size): View => ({ ...view, x: settle(view.zoom, view.x, width), y: settle(view.zoom, view.y, height) });

export const zoomTo = (from: View, wanted: number, held: Pt, movedTo: Pt, size: Size): View => {
  const zoom = within(wanted, FURTHEST, CLOSEST);
  const grown = zoom / from.zoom;
  return settled({ ...from, zoom, x: movedTo.x - (held.x - from.x) * grown, y: movedTo.y - (held.y - from.y) * grown }, size);
};

export const zoomStep = (from: View, closer: boolean, around: Pt, size: Size): View => {
  const wanted = closer ? from.zoom * STEP : from.zoom / STEP;
  const passesFit = (from.zoom < 0.99 && wanted > 1) || (from.zoom > 1.01 && wanted < 1);
  return zoomTo(from, passesFit ? 1 : wanted, around, around, size);
};

export const leanTo = (from: View, turn: number, tilt: number): View => ({ ...from, turn: wrapped(turn), tilt: within(tilt, FLATTEST, STEEPEST) });

const TURN_PER_PIXEL = 0.4;
const TILT_PER_PIXEL = 0.24;
export const draggedBy = (from: View, dx: number, dy: number): View => leanTo(from, from.turn - dx * TURN_PER_PIXEL, from.tilt + dy * TILT_PER_PIXEL);

export const pinned = (view: View, unzoomed: Pt, to: Pt, size: Size): View =>
  settled({ ...view, x: to.x - unzoomed.x * view.zoom, y: to.y - unzoomed.y * view.zoom }, size);

export const onScreen = (view: View, at: Pt): Pt => ({ x: at.x * view.zoom + view.x, y: at.y * view.zoom + view.y });

export const keepInView = (view: View, ball: Pt, size: Size): View => {
  const room = view.zoom <= 1 ? KEEP_IN_WHOLE : KEEP_IN;
  const at = onScreen(view, ball);
  const x = view.x + within(at.x, size.width * room, size.width * (1 - room)) - at.x;
  const y = view.y + within(at.y, size.height * room, size.height * (1 - room)) - at.y;
  const next = settled({ ...view, x, y }, size);
  return next.x === view.x && next.y === view.y ? view : next;
};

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
