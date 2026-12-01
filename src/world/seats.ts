import { homeObstacles, homeSeatPiece, seatsHere, type Placed } from "../../shared/home";
import { HOME, PLACE_OBSTACLES, type Place, type Seat } from "../../shared/world";
import type { Camera } from "./camera";

const SEAT_TAP_HEIGHT = 0.3;
const SEAT_TAP_RADIUS = 0.5;
const FOOTPRINT = 0.9;
const SLACK = 4;

const seatsOn = (seats: readonly Seat[], furniture: string) =>
  seats.filter((seat) => seat.id.startsWith(`${furniture}-`) && /^\d+$/.test(seat.id.slice(furniture.length + 1)));

/** The seat a tap on the stage lands on: one on the furniture under it, or a seat close by. At a home, its placed furniture's. */
export const seatAt = (place: Place, cam: Camera, x: number, y: number, items?: readonly Placed[]): string | null => {
  const seats = seatsHere(place, items);
  const under = [...PLACE_OBSTACLES[place], ...homeObstacles(items ?? [])]
    .map((o) => ({ o, seats: seatsOn(seats, o.id) }))
    .filter((f) => f.seats.length > 0)
    .map((f) => {
      const top = Math.max(...f.seats.map((seat) => seat.height));
      const corners = [-1, 1].flatMap((ex) =>
        [-1, 1].flatMap((ez) => [0, top].map((h) => cam.project([f.o.x + ex * f.o.rx * FOOTPRINT, h, f.o.z + ez * f.o.rz * FOOTPRINT])))
      );
      const xs = corners.map((c) => c.x);
      const ys = corners.map((c) => c.y);
      const inside = x >= Math.min(...xs) - SLACK && x <= Math.max(...xs) + SLACK && y >= Math.min(...ys) - SLACK && y <= Math.max(...ys) + SLACK;
      return { ...f, inside, depth: cam.project([f.o.x, 0, f.o.z]).depth };
    })
    .filter((f) => f.inside)
    .sort((a, b) => a.depth - b.depth)[0];
  const best = (under?.seats ?? seats)
    .map((seat) => {
      const at = cam.project([seat.x, seat.height + SEAT_TAP_HEIGHT, seat.z]);
      return { id: seat.id, miss: Math.hypot(at.x - x, at.y - y) / at.scale };
    })
    .sort((a, b) => a.miss - b.miss)[0];
  return best && (under || best.miss < SEAT_TAP_RADIUS) ? best.id : null;
};

const ON_SEAT = 0.05;

/**
 * The seats other people hold: those they're sitting on or walking to, where
 * the seat is now. Moving a piece of furniture frees its seats from anyone
 * left sitting at its old spot.
 */
export const seatsTaken = (others: readonly { seat?: string; walk: { toX: number; toZ: number } | null }[], seats: readonly Seat[]): Set<string> =>
  new Set(
    others.flatMap((p) => {
      const seat = p.seat === undefined ? undefined : seats.find((s) => s.id === p.seat);
      return seat && p.walk && Math.hypot(p.walk.toX - seat.x, p.walk.toZ - seat.z) <= ON_SEAT ? [seat.id] : [];
    })
  );

/** Seats further apart than this are never one piece of furniture. */
const SAME_FURNITURE = 1.7;

/**
 * Whether two seats are on one piece of furniture, so a tap on a taken one
 * can sit you on the other. At a home each placed piece is its own, however
 * close two stand; elsewhere it's seats named alike and close together, so
 * the garden table's chairs aren't the picnic blanket beside them.
 */
export const sameFurniture = (place: Place, a: { id: string; x: number; z: number }, b: { id: string; x: number; z: number }) =>
  homeSeatPiece(a.id) === homeSeatPiece(b.id) && (place === HOME || Math.hypot(a.x - b.x, a.z - b.z) <= SAME_FURNITURE);

/** How far behind their seat someone at the garden table is drawn. */
const UNDER_THE_TABLE = 0.01;

/**
 * The depth a seated person is drawn at. The garden table's side chairs stand
 * level with the table, at its depth, so a sitter there was drawn over it,
 * legs and feet on the table top. Drawn just behind it, the top and pedestal
 * cover their legs, as a real table would. The far chair is behind the table
 * anyway. Only the sitter moves: their name and chat bubble stay at the
 * seat's own depth, over the table, and nobody standing is sorted differently.
 */
export const sitterDepth = (seat: Seat | null, depth: number) => (seat?.id.startsWith("garden-table-") ? depth + UNDER_THE_TABLE : depth);
