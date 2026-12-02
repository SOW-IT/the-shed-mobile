import { describe, expect, test } from "vitest";
import { PLACE_OBSTACLES, SEATS, type Place } from "../../shared/world";
import { makeCamera } from "./camera";
import { homeSeats } from "../../shared/home";
import { TABLE_PREVIEW } from "./gardenTable";
import { buildScene } from "./placeScenes";
import { legsDepth, legsUnderTable, sameFurniture, seatAt, seatsTaken } from "./seats";
import { layerOrder } from "./tags";

const cam = makeCamera(402, 700, { x: 0, z: -2.6 });
const on = (place: Place, id: string, dx: number, y: number) => {
  const o = PLACE_OBSTACLES[place].find((obstacle) => obstacle.id === id)!;
  const at = cam.project([o.x + dx * o.rx, y, o.z]);
  return seatAt(place, cam, at.x, at.y);
};

describe("tapping somewhere to sit", () => {
  test("anywhere on the Campfire's back log sits on it, like the side logs", () => {
    for (const y of [0.05, 0.15, 0.3]) {
      expect(on("campfire", "log-back", 0, y)).toMatch(/^log-back-/);
      expect(on("campfire", "log-left", 0, y)).toMatch(/^log-left-/);
      expect(on("campfire", "log-right", 0, y)).toMatch(/^log-right-/);
    }
    expect(on("campfire", "log-back", -0.8, 0.15)).toBe("log-back-0");
    expect(on("campfire", "log-back", 0.8, 0.15)).toBe("log-back-1");
  });

  test("the back log's seats are on the log, facing the fire", () => {
    const log = PLACE_OBSTACLES.campfire.find((o) => o.id === "log-back")!;
    const seats = SEATS.campfire.filter((seat) => seat.id.startsWith("log-back"));
    expect(seats).toHaveLength(2);
    for (const seat of seats) {
      expect(Math.hypot((seat.x - log.x) / log.rx, (seat.z - log.z) / log.rz)).toBeLessThan(1);
      expect(seat.heading).toBe(0);
      expect(seat.height).toBeGreaterThan(0);
    }
  });

  test("open ground isn't a seat, and seats without furniture still take a tap close by", () => {
    const ground = cam.project([1.5, 0, 3]);
    expect(seatAt("campfire", cam, ground.x, ground.y)).toBeNull();
    const towel = SEATS.beach[0];
    const at = cam.project([towel.x, towel.height + 0.3, towel.z]);
    expect(seatAt("beach", cam, at.x, at.y)).toBe(towel.id);
  });

  test("a café table isn't one of its stools", () => {
    expect(on("cafe", "table-a", 0, 0.6)).toBeNull();
    expect(on("cafe", "couch", 0, 0.2)).toMatch(/^couch-/);
  });

  test("at home a tap on a placed chair or sofa sits on it, nearest end of the sofa first; a table doesn't", () => {
    const items = [
      { key: "sofa1", item: "sofa", x: -1.5, z: -5, turn: 0 },
      { key: "chair1", item: "chair", x: 2, z: -3, turn: 1 },
      { key: "table1", item: "table", x: 2, z: -6, turn: 0 },
    ];
    const tap = (x: number, y: number, z: number) => {
      const at = cam.project([x, y, z]);
      return seatAt("home", cam, at.x, at.y, items);
    };
    expect(tap(-2.2, 0.35, -5)).toBe("sofa1-0");
    expect(tap(-0.8, 0.35, -5)).toBe("sofa1-1");
    expect(tap(2, 0.35, -3)).toBe("chair1-0");
    expect(tap(2, 0.55, -6)).toBeNull();
    expect(tap(-2.2, 0.35, -5)).not.toBeNull();
    const sofa = cam.project([-1.5, 0.35, -5]);
    expect(seatAt("home", cam, sofa.x, sofa.y)).toBeNull();
  });
});

describe("the seats other people hold", () => {
  const seats = homeSeats([{ key: "sofa1", item: "sofa", x: -1.5, z: -5, turn: 0 }]);
  const [left, right] = seats;
  const walkTo = (to: { x: number; z: number }) => ({ toX: to.x, toZ: to.z });

  test("a seat someone sits on or walks to is held; standing about holds none", () => {
    const taken = seatsTaken([{ seat: left.id, walk: walkTo(left) }, { walk: walkTo(right) }], seats);
    expect([...taken]).toEqual([left.id]);
  });

  test("once the sofa moves, the seat someone was left sitting on at its old spot is free", () => {
    const moved = homeSeats([{ key: "sofa1", item: "sofa", x: 1.5, z: -3, turn: 0 }]);
    expect(seatsTaken([{ seat: left.id, walk: walkTo(left) }], moved).size).toBe(0);
    expect(seatsTaken([{ seat: left.id, walk: walkTo(moved[0]) }], moved).has(left.id)).toBe(true);
  });

  test("a seat that's gone, or someone with no walk, holds nothing", () => {
    expect(seatsTaken([{ seat: "chair9-0", walk: walkTo(left) }, { seat: left.id, walk: null }], seats).size).toBe(0);
  });
});

describe("one piece of furniture", () => {
  const seat = (place: Place, id: string) => SEATS[place].find((s) => s.id === id)!;

  test("the garden table's chairs are one piece, and not the picnic blanket beside them", () => {
    expect(sameFurniture("garden", seat("garden", "garden-table-0"), seat("garden", "garden-table-1"))).toBe(true);
    expect(sameFurniture("garden", seat("garden", "garden-table-1"), seat("garden", "garden-table-2"))).toBe(true);
    for (const blanket of ["blanket-0", "blanket-1", "blanket-2"]) {
      for (const chair of ["garden-table-0", "garden-table-1", "garden-table-2"]) {
        expect(sameFurniture("garden", seat("garden", blanket), seat("garden", chair)), `${blanket} ${chair}`).toBe(false);
      }
    }
  });

  test("a café table's two stools and a mahjong table's four are each one piece; two tables aren't", () => {
    expect(sameFurniture("cafe", seat("cafe", "table-a-left"), seat("cafe", "table-a-right"))).toBe(true);
    expect(sameFurniture("cafe", seat("cafe", "mahjong-a-0"), seat("cafe", "mahjong-a-2"))).toBe(true);
    expect(sameFurniture("cafe", seat("cafe", "mahjong-a-0"), seat("cafe", "mahjong-b-0"))).toBe(false);
  });

  test("armchairs across the Library from each other aren't one piece, though they share a name", () => {
    expect(sameFurniture("library", seat("library", "armchair-a"), seat("library", "armchair-d"))).toBe(false);
  });

  test("at a home, a placed piece is its own however close another stands", () => {
    expect(sameFurniture("home", { id: "a1-0", x: 0, z: 0 }, { id: "a1-1", x: 5, z: 0 })).toBe(true);
    expect(sameFurniture("home", { id: "a1-0", x: 0, z: 0 }, { id: "a2-0", x: 0.1, z: 0 })).toBe(false);
  });
});

describe("the garden table's preview", () => {
  test("its made-up people hold the far and right chairs, leaving the left one free", () => {
    expect([...seatsTaken(TABLE_PREVIEW, SEATS.garden)].sort()).toEqual(["garden-table-0", "garden-table-1"]);
  });
});

describe("sitting at the garden table", () => {
  const scene = buildScene("garden", cam);
  const prop = (id: string) => {
    const found = scene.props.find((p) => p.id === id)!;
    return { key: id, depth: found.depth };
  };
  const chairs = SEATS.garden.filter((seat) => seat.id.startsWith("garden-table-"));
  const side = SEATS.garden.find((s) => s.id === "garden-table-1")!;

  // #713 drew the whole sitter behind the table: the table covered their hips
  // and trousers too, so they floated over the seat. Only the legs go under.
  test("the chair, then the legs, then the table; at the side chairs the body (hips and trousers) and the name over the table", () => {
    expect(chairs).toHaveLength(3);
    for (const seat of chairs) {
      expect(legsUnderTable(seat), seat.id).toBe(true);
      const at = cam.project([seat.x, 0, seat.z]).depth;
      const legs = { key: "legs", depth: legsDepth(seat, at) };
      const body = { key: "body", depth: at };
      const name = { key: "name", depth: at, tag: true };
      const order = layerOrder([prop("garden-table"), legs, body, name, prop(seat.id), prop(`${seat.id}-back`)]).map((a) => a.key);
      const before = (a: string, b: string) => expect(order.indexOf(a), `${seat.id}: ${a} before ${b}`).toBeLessThan(order.indexOf(b));
      before(seat.id, "legs");
      before(`${seat.id}-back`, "legs");
      before(seat.id, "body");
      before("legs", "garden-table");
      before("legs", "body");
      before("body", "name");
      // Level with the table (the side chairs), the body, name and bubble are
      // over it; the far chair's sitter is behind it, as a real one would be.
      if (seat.z === side.z) {
        before("garden-table", "body");
        before("garden-table", "name");
      } else before("body", "garden-table");
    }
  });

  test("standing people and every other seat, pews and mahjong stools included, are drawn whole at their own depth", () => {
    expect(legsUnderTable(null)).toBe(false);
    expect(legsDepth(null, 7)).toBe(7);
    for (const place of ["garden", "cafe", "chapel", "library", "campfire", "beach"] as const)
      for (const seat of SEATS[place].filter((s) => !s.id.startsWith("garden-table-"))) {
        expect(legsUnderTable(seat), seat.id).toBe(false);
        expect(legsDepth(seat, 7), seat.id).toBe(7);
      }
  });
});
