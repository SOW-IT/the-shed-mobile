import { botName } from "@shared/mahjong/table";
import type { HandView, MeldView, SeatView } from "@shared/mahjong/view";
import type { MahjongSeatView } from "./useMahjong";

/**
 * Made-up hands for `/world?preview=mahjong-…`, so the table can be looked
 * at (and turned on its side) without a game on the backend: your turn
 * with a tile just drawn, a discard you can pung, your turn with two melds
 * shown, and watching. Every seat but yours is a bot; nothing is sent.
 */
const MAHJONG_PREVIEWS = ["mahjong-turn", "mahjong-pung", "mahjong-melds", "mahjong-watch"] as const;
export type MahjongPreview = (typeof MAHJONG_PREVIEWS)[number];

/**
 * Which preview a `?preview=` asks for. With `-sideways` on the end the app
 * is turned to landscape as well (the iOS Simulator never turns an app by
 * itself, so its check needs that).
 */
export const mahjongPreviewOf = (value: string | undefined) => {
  const sideways = value?.endsWith("-sideways") === true;
  const kind = sideways ? value?.slice(0, -"-sideways".length) : value;
  const found = MAHJONG_PREVIEWS.find((p) => p === kind);
  return found ? { kind: found, sideways } : null;
};

// Kinds: dots 0-8, bamboo 9-17, characters 18-26, then E S W N and the red, green and white dragons.
const P = (n: number) => n - 1;
const S = (n: number) => 8 + n;
const M = (n: number) => 17 + n;
const E = 27;
const W = 29;
const N = 30;
const RED = 31;
const GREEN = 32;
const WHITE = 33;

/** Tile ids for kinds, each copy of a kind used once across the whole preview. */
const dealer = () => {
  const used = new Map<number, number>();
  return (...kinds: number[]) =>
    kinds.map((kind) => {
      const copy = used.get(kind) ?? 0;
      used.set(kind, copy + 1);
      return kind * 4 + copy;
    });
};

const meld = (type: MeldView["type"], tiles: number[], from: number | null, claimed: number | null): MeldView => ({ type, tiles, concealed: false, from, claimed });


export const previewTable = (kind: MahjongPreview, now: number) => {
  const take = dealer();
  // Each preview is a hand of its own, so a tile picked in one isn't still picked in the next.
  const handNo = MAHJONG_PREVIEWS.indexOf(kind) + 1;
  const step = 40 + handNo;
  const watching = kind === "mahjong-watch";
  const withMelds = kind === "mahjong-melds" || watching;
  // Discards first, so the hands below get the other copies.
  const discards = [take(N, S(1), P(9), W, M(9), GREEN), take(WHITE, M(1), S(4), P(1), N), take(E, P(2), S(5), M(7), WHITE, RED), take(W, S(2), M(2), P(8), N)];
  const pungTile = take(P(5))[0];
  const melds: MeldView[][] = [[], [], [], []];
  if (withMelds) {
    // Yours: a pung of red from B (2), and a chow of 3-4-5 characters from A (3). B's pung of green from A; C's kong of 9 bamboo from you.
    const red = take(RED, RED, RED);
    const chow = take(M(3), M(4), M(5));
    const green = take(GREEN, GREEN, GREEN);
    const kong = take(S(9), S(9), S(9), S(9));
    melds[0] = [meld("pong", red, 2, red[1]), meld("chow", chow, 3, chow[0])];
    melds[2] = [meld("pong", green, 3, green[0])];
    melds[1] = [meld("kong", kong, 0, kong[3])];
  }
  const held = withMelds ? take(P(1), P(2), P(3), S(7), S(8), E, E) : take(P(1), P(2), P(3), P(5), P(5), S(7), S(8), S(9), M(3), M(4), E, E, WHITE);
  const drawn = kind === "mahjong-pung" ? null : take(withMelds ? S(6) : M(6))[0];
  const myHand = drawn === null ? held : [...held, drawn];
  const concealedOf = (seat: number) => (seat === 0 ? myHand.length : 13 - 3 * melds[seat].length);
  const seats: SeatView[] = [0, 1, 2, 3].map((seat) => ({
    wind: seat,
    concealed: concealedOf(seat),
    hand: seat === 0 && !watching ? [...myHand].sort((a, b) => a - b) : null,
    melds: melds[seat],
    discards: discards[seat].map((tile) => ({ tile })),
  }));
  const claim = kind === "mahjong-pung";
  if (claim) seats[3].discards.push({ tile: pungTile });
  const deadline = now + (claim ? 10_000 : 25_000);
  const hand: HandView = {
    step,
    dealer: 0,
    roundWind: 0,
    dice: [3, 4, 2],
    breakAt: 9,
    wallLeft: 62,
    seats,
    stage: claim ? { kind: "claim", from: 3, tile: pungTile, deadline, rob: false } : { kind: "turn", seat: watching ? 1 : 0, deadline, claimed: false },
    last: claim ? { kind: "discard", seat: 3, tile: pungTile, step } : watching ? { kind: "discard", seat: 0, tile: discards[0].at(-1) ?? 0, step } : { kind: "draw", seat: 0, step },
    mine: watching ? null : { drawn, win: null, kongs: [], offer: claim ? { hu: false, pong: true, kong: false, chows: [] } : null, answered: false },
  };
  const seatViews: MahjongSeatView[] = [0, 1, 2, 3].map((seat) => ({
    kind: seat === 0 && !watching ? "human" : "bot",
    name: seat === 0 && !watching ? "You" : botName(seat),
    member: null,
    isMe: seat === 0 && !watching,
    away: false,
    ready: false,
    net: [12, -4, 0, -8][seat],
    short: false,
    standIn: null,
  }));
  return { hand, handNo, seats: seatViews, mySeat: watching ? null : 0 };
};
