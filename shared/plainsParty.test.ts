import "../test/openMeadow";
import { describe, expect, test } from "vitest";
import { acceptClaim, addFighter, advance, expToNext, HIT_AT_MS, matesIn, MONSTERS, newField, newFighter, NOTHING_PENDING, pendingAfter, PLAINS, setParty, STEP_MS, type Claim, type Field, type FieldEvent, type Monster } from "./plains";
import { PARTY_ASK_MS, PARTY_MIN_APP_VERSION, partyExp, rosterWith, rosterWithout, type PartyRoster, type PartyView } from "./plainsParty";
import { CLASS_MIN_APP_VERSION } from "./plainsJobs";
import { gearDropsAt, type GearId } from "./plainsGear";
import { BROADCAST_EVERY, PlainsRoom, type Joined, type PartyAnswer, type PartyAsked, type ServerMessage } from "./plainsRoom";
import { randomLook } from "./world";
import { mergeDelta, PROFILE_KEYS, type KnownFields } from "./plainsDelta";

const T0 = 1_000_000;
const SNAIL_EXP = MONSTERS["green-snail"].exp;
/** The Plains 1's best kill is its mini boss. */
const BEST_EXP = MONSTERS["big-green-snail"].exp;
const LOOK = randomLook(() => 0.5);

const party = (members: string[], id = "p1", leader = members[0]): PartyView => ({ id, leader, members });

describe("a party's roster", () => {
  test("inviting someone with no party makes one led by the host, then takes up to 4", () => {
    const two = rosterWith(null, "a", "b", 10);
    expect(two).toEqual({ leader: "a", members: [{ userId: "a", since: 10 }, { userId: "b", since: 10 }] });
    const three = rosterWith(two as PartyRoster, "a", "c", 20) as PartyRoster;
    const four = rosterWith(three, "b", "d", 30) as PartyRoster;
    expect(four.members.map((m) => m.userId)).toEqual(["a", "b", "c", "d"]);
    expect(rosterWith(four, "a", "e", 40)).toBe("full");
    expect(rosterWith(four, "a", "c", 40)).toBe("same");
    expect(rosterWith(null, "a", "a", 40)).toBe("same");
  });

  test("when the leader leaves the longest-standing member leads, and a party of one disbands", () => {
    const roster: PartyRoster = { leader: "a", members: [{ userId: "a", since: 1 }, { userId: "c", since: 30 }, { userId: "b", since: 20 }] };
    const afterLeader = rosterWithout(roster, "a");
    if (!afterLeader) throw new Error("the party disbanded");
    expect(afterLeader).toEqual({ leader: "b", members: [{ userId: "c", since: 30 }, { userId: "b", since: 20 }] });
    expect(rosterWithout(roster, "c")?.leader).toBe("a");
    expect(rosterWithout(afterLeader, "c")).toBeNull();
    expect(rosterWithout(roster, "nobody")).toBe(roster);
  });
});

describe("party EXP", () => {
  const everyone = () => true;
  const none = () => [];

  test("alone, damage dealers split the whole EXP by damage, as before", () => {
    expect(partyExp(4, { a: 15, b: 8 }, everyone, none)).toEqual({ a: 3, b: 1 });
    expect(partyExp(100, { a: 1 }, everyone, none)).toEqual({ a: 100 });
  });

  test("in a party, the dealer gets 85% and every other member on the map 35% each", () => {
    const mates = (id: string) => (id === "a" ? ["b", "c", "d"] : []);
    expect(partyExp(100, { a: 10 }, everyone, mates)).toEqual({ a: 85, b: 35, c: 35, d: 35 });
  });

  test("85% is split between the members who dealt damage, by damage share, and they get no 35% on top", () => {
    const mates = (id: string) => ({ a: ["b", "c"], b: ["a", "c"], c: ["a", "b"] })[id] ?? [];
    expect(partyExp(100, { a: 30, b: 10 }, everyone, mates)).toEqual({ a: 64, b: 21, c: 35 });
  });

  test("a dealer who can't be paid (dead, or gone) leaves their share to the top dealer, as before", () => {
    expect(partyExp(100, { a: 60, gone: 40 }, (id) => id !== "gone", none)).toEqual({ a: 100 });
    expect(partyExp(100, { a: 60, gone: 40 }, (id) => id !== "gone", (id) => (id === "a" ? ["b"] : []))).toEqual({ a: 85, b: 35 });
  });

  test("a dead member gets nothing, and someone outside the party still gets their full share", () => {
    const mates = (id: string) => (id === "a" ? ["b", "dead"] : []);
    const alive = (id: string) => id !== "dead";
    expect(partyExp(100, { a: 50, solo: 50 }, alive, mates)).toEqual({ a: 43, solo: 50, b: 35 });
  });

  test("a green snail in a party of two gives its killer 3 and the mate 1", () => {
    expect(partyExp(SNAIL_EXP, { a: 20 }, everyone, (id) => (id === "a" ? ["b"] : []))).toEqual({ a: 3, b: 1 });
  });
});

const fieldWith = (people: string[]) => {
  const field = newField("plains1", T0, 7);
  for (const id of people) addFighter(field, newFighter(id, { level: 1, exp: 0 }, { x: -8, z: -8 }, T0));
  return field;
};

const onlySnail = (field: Field, patch: Partial<Monster> = {}) => {
  field.monsters = [{ ...field.monsters[0], kind: "green-snail", x: 5, z: 5, hp: 1, chasing: null, farSince: null, wanderTo: null, restUntil: Infinity, damage: { a: 20 }, bornAt: -Infinity, ...patch }];
  field.respawns = Array.from({ length: 20 }, () => Infinity);
};

const killBy = (field: Field, seed: number) => {
  const copy: Field = structuredClone(field);
  copy.seed = seed;
  Object.assign(copy.fighters.a, { x: 5, z: 4, heading: 0 });
  copy.fighters.a.input.attack = true;
  return advance(copy, copy.now + HIT_AT_MS + STEP_MS);
};

const ofKind = <K extends FieldEvent["kind"]>(events: FieldEvent[], kind: K) => events.filter((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind);

describe("kills in a party", () => {
  test("only members in the same room who list each other are mates", () => {
    const field = fieldWith(["a", "b", "c"]);
    setParty(field, "a", party(["a", "b", "c", "away"]));
    setParty(field, "b", party(["a", "b"]));
    setParty(field, "c", party(["c", "x"], "p2"));
    expect(matesIn(field, "a")).toEqual(["b"]);
    expect(matesIn(field, "c")).toEqual([]);
    setParty(field, "b", party(["b", "z"]));
    expect(matesIn(field, "a")).toEqual([]);
  });

  test("a kill gives the mate EXP, a kill toward their quest, and a copy of the spoil", () => {
    const field = fieldWith(["a", "b", "c"]);
    setParty(field, "a", party(["a", "b"]));
    setParty(field, "b", party(["a", "b"]));
    onlySnail(field);
    let spoils: Extract<FieldEvent, { kind: "spoil" }>[] = [];
    let events: FieldEvent[] = [];
    for (let seed = 1; seed < 400 && spoils.length === 0; seed++) {
      events = killBy(field, seed);
      expect(ofKind(events, "kill")[0].exp).toEqual({ a: 3, b: 1 });
      spoils = ofKind(events, "spoil");
    }
    expect(spoils.map((s) => s.to).sort()).toEqual(["a", "b"]);
    const mate = pendingAfter(NOTHING_PENDING, events, "b");
    expect(mate).toMatchObject({ exp: 1, kills: 1, killsBy: { "green-snail": 1 }, spoils: { "green-snail-shell": 1 } });
    expect(pendingAfter(NOTHING_PENDING, events, "c")).toEqual(NOTHING_PENDING);
  });

  test("a mate who levels from their share gets the same level up as a killer, for everyone in the room to see", () => {
    const field = fieldWith(["a", "b", "c"]);
    setParty(field, "a", party(["a", "b"]));
    setParty(field, "b", party(["a", "b"]));
    field.fighters.b.exp = expToNext(1) - 1;
    onlySnail(field);
    const events = killBy(field, 1);
    expect(ofKind(events, "kill")[0].exp).toMatchObject({ b: 1 });
    expect(ofKind(events, "level")).toEqual([{ kind: "level", fighter: "b", level: 2 }]);
  });

  test("a gear drop goes to every member on the map too, each a piece for their own class", () => {
    const field = fieldWith(["a", "b"]);
    field.fighters.b.job = "archer";
    setParty(field, "a", party(["a", "b"]));
    setParty(field, "b", party(["a", "b"]));
    onlySnail(field);
    const seen: Record<string, Set<string>> = { a: new Set(), b: new Set() };
    for (let seed = 1; seed < 40_000; seed++) {
      const drops = ofKind(killBy(field, seed), "gear");
      if (drops.length === 0) continue;
      expect(drops.map((d) => d.to)).toEqual(["a", "b"]);
      for (const drop of drops) seen[drop.to].add(drop.item);
    }
    expect([...seen.a].every((id) => gearDropsAt(MONSTERS["green-snail"].level, undefined).includes(id as GearId))).toBe(true);
    expect([...seen.b].every((id) => gearDropsAt(MONSTERS["green-snail"].level, "archer").includes(id as GearId))).toBe(true);
    expect(seen.a.size).toBeGreaterThan(1);
  });

  test("without a party nothing changes: the killer takes it all", () => {
    const field = fieldWith(["a", "b"]);
    onlySnail(field);
    const events = killBy(field, 3);
    expect(ofKind(events, "kill")[0].exp).toEqual({ a: SNAIL_EXP });
  });
});

describe("Convex's claim ceiling with parties", () => {
  const saved = { level: 1, exp: 0, credit: 0, creditAt: T0, batch: 0 };
  const claimOf = (kills: number, exp: number, partySize?: number): Claim => ({ batch: 1, exp, kills, spoils: {}, died: false, ...(partySize ? { party: partySize } : {}) });
  const perMinute = PLAINS.plains1.maxKillsPerMinute;

  test("a party of four may claim four times a player's kills in the same time", () => {
    const solo = acceptClaim("plains1", saved, claimOf(4 * perMinute, 4 * perMinute * SNAIL_EXP), T0 + 60_000);
    expect(solo.kills).toBe(perMinute);
    const four = acceptClaim("plains1", saved, claimOf(4 * perMinute, 4 * perMinute * SNAIL_EXP, 4), T0 + 60_000);
    expect(four.kills).toBe(4 * perMinute);
    const tooBig = acceptClaim("plains1", saved, claimOf(8 * perMinute, 8 * perMinute * SNAIL_EXP, 9), T0 + 60_000);
    expect(tooBig.kills).toBe(4 * perMinute);
  });

  test("the EXP ceiling per kill still holds: shares are never more than a full kill", () => {
    const share = acceptClaim("plains1", saved, claimOf(10, 10 * SNAIL_EXP, 2), T0 + 60_000);
    expect(share.gained).toBe(10 * SNAIL_EXP);
    const greedy = acceptClaim("plains1", saved, claimOf(10, 10 * BEST_EXP + 50, 2), T0 + 60_000);
    expect(greedy.gained).toBe(10 * BEST_EXP);
  });
});

type Conn = string;

const fieldOf = (room: PlainsRoom<Conn>) => {
  const field = room.current;
  if (!field) throw new Error("the room has no field");
  return field;
};

const roomSetup = (parties: Map<string, PartyView | null> = new Map()) => {
  let clock = T0;
  const timers = new Map<number, () => void>();
  let nextTimer = 1;
  const sent: { conn: Conn; message: ServerMessage }[] = [];
  const asked: PartyAsked[] = [];
  const saves: Claim[] = [];
  let refuse: string | null = null;
  let down = false;
  let holdNext = false;
  const held: (() => void)[] = [];
  const room = new PlainsRoom<Conn>("plains1", {
    now: () => clock,
    every: (_ms, run) => {
      const id = nextTimer++;
      timers.set(id, run);
      return id;
    },
    stop: (timer) => timers.delete(timer as number),
    send: (conn, message) => sent.push({ conn, message }),
    close: () => undefined,
    verify: async (token) => token,
    join: async (userId): Promise<Joined> => ({ name: `Sweep ${userId}`, look: LOOK, level: 1, exp: 0, batch: 0, spoils: {}, party: parties.get(userId) ?? null }),
    save: async (_userId, _map, claim) => {
      saves.push(claim);
      return { level: 1, exp: claim.exp, batch: claim.batch, lost: 0, spoils: {} };
    },
    party: async (ask) => {
      asked.push(ask);
      if (down) throw new Error("Convex is down");
      if (refuse) return { refused: refuse as "full" };
      if (ask.op === "of" && holdNext) {
        holdNext = false;
        const then = parties.get(ask.userId) ?? null;
        return await new Promise<PartyAnswer>((resolve) => held.push(() => resolve({ party: then })));
      }
      if (ask.op === "of") return { party: parties.get(ask.userId) ?? null };
      const before = parties.get(ask.host);
      const next = party(before ? [...before.members, ask.guest] : [ask.host, ask.guest], before?.id ?? "p1", before?.leader ?? ask.host);
      for (const id of next.members) parties.set(id, next);
      return { party: next };
    },
    seed: () => 7,
  });
  const join = async (conn: Conn, appVersion = PARTY_MIN_APP_VERSION, party?: boolean, delta?: boolean) => {
    room.open(conn);
    await room.message(conn, JSON.stringify({ t: "hello", token: conn, appVersion, ...(party === undefined ? {} : { party }), ...(delta ? { delta } : {}) }));
  };
  const say = (conn: Conn, message: object) => room.message(conn, JSON.stringify(message));
  const step = (ms: number) => {
    for (let at = 0; at < ms; at += STEP_MS) {
      clock += STEP_MS;
      for (const conn of ["a", "b", "c", "old"]) void say(conn, { t: "ping", at: clock });
      for (const run of [...timers.values()]) run();
    }
  };
  const to = (conn: Conn) => sent.filter((s) => s.conn === conn).map((s) => s.message);
  const last = (conn: Conn, t: ServerMessage["t"]) => to(conn).filter((m) => m.t === t).at(-1);
  return { room, join, say, step, to, last, asked, saves, parties, refuseWith: (why: string | null) => (refuse = why), goDown: (is: boolean) => (down = is), holdNextRefresh: () => (holdNext = true), releaseHeld: () => held.splice(0).forEach((release) => release()) };
};

describe("party invites in the room", () => {
  test("an invite reaches the tapped player, and accepting makes a party both phones hear about", async () => {
    const { room, join, say, last, asked, step, to } = roomSetup();
    await join("a");
    await join("b");
    await say("a", { t: "party-ask", to: "b", kind: "invite" });
    expect(last("b", "party-asked")).toEqual({ t: "party-asked", from: "a", name: "Sweep a", kind: "invite", ms: PARTY_ASK_MS });
    await say("b", { t: "party-answer", from: "a", accept: true });
    expect(asked).toEqual([{ op: "join", host: "a", guest: "b" }]);
    expect(last("a", "party-answered")).toEqual({ t: "party-answered", with: "b", ok: true });
    expect(last("a", "party")).toEqual({ t: "party", party: party(["a", "b"]) });
    expect(last("b", "party")).toEqual({ t: "party", party: party(["a", "b"]) });
    expect(matesIn(fieldOf(room), "a")).toEqual(["b"]);
    step(BROADCAST_EVERY * STEP_MS);
    const seen = to("a").flatMap((m) => (m.t === "state" ? m.fighters : [])).filter((f) => f.id === "b" && f.name !== undefined).at(-1);
    expect(seen).toMatchObject({ party: "p1", partyable: true });
  });

  test("after leaving, a refresh clears the party from the field and from what others see", async () => {
    const { room, join, say, step, to, parties } = roomSetup();
    await join("a");
    await join("b");
    await say("a", { t: "party-ask", to: "b", kind: "invite" });
    await say("b", { t: "party-answer", from: "a", accept: true });
    step(BROADCAST_EVERY * STEP_MS);
    step(2000);
    parties.set("a", null);
    parties.set("b", null);
    await say("b", { t: "party" });
    await say("a", { t: "party" });
    step(BROADCAST_EVERY * STEP_MS);
    step(2000);
    expect(matesIn(fieldOf(room), "a")).toEqual([]);
    const seen = to("a").flatMap((m) => (m.t === "state" ? m.fighters : [])).filter((f) => f.id === "b" && f.name !== undefined).at(-1);
    expect(seen?.party).toBeUndefined();
  });

  test("a slow refresh that comes back after a newer one doesn't bring the old party back", async () => {
    const { room, join, say, step, parties, holdNextRefresh, releaseHeld } = roomSetup();
    await join("a");
    await join("b");
    await say("a", { t: "party-ask", to: "b", kind: "invite" });
    await say("b", { t: "party-answer", from: "a", accept: true });
    step(2000);
    holdNextRefresh();
    const slow = say("a", { t: "party" });
    step(2000);
    parties.set("a", null);
    parties.set("b", null);
    await say("a", { t: "party" });
    expect(matesIn(fieldOf(room), "a")).toEqual([]);
    releaseHeld();
    await slow;
    expect(fieldOf(room).fighters.a.party ?? null).toBeNull();
  });

  test("a slow refresh doesn't undo a party the room has just made", async () => {
    const { room, join, say, step, holdNextRefresh, releaseHeld } = roomSetup();
    await join("a");
    await join("b");
    step(2000);
    holdNextRefresh();
    const slow = say("a", { t: "party" });
    await say("a", { t: "party-ask", to: "b", kind: "invite" });
    await say("b", { t: "party-answer", from: "a", accept: true });
    releaseHeld();
    await slow;
    expect(matesIn(fieldOf(room), "a")).toEqual(["b"]);
  });

  test("an accept Convex can't answer tells the asker the other side is gone", async () => {
    const { room, join, say, last, goDown } = roomSetup();
    await join("a");
    await join("b");
    await say("a", { t: "party-ask", to: "b", kind: "invite" });
    goDown(true);
    await say("b", { t: "party-answer", from: "a", accept: true });
    expect(last("a", "party-answered")).toEqual({ t: "party-answered", with: "b", ok: false, why: "gone" });
    expect(matesIn(fieldOf(room), "a")).toEqual([]);
  });

  test.each(["refused", "down"])("a refresh Convex can't answer (%s) is tried again a moment later", async (how) => {
    const { room, join, say, step, asked, parties, refuseWith, goDown } = roomSetup();
    await join("a");
    await join("b");
    step(2000);
    parties.set("a", party(["a", "b"]));
    parties.set("b", party(["a", "b"]));
    if (how === "down") goDown(true);
    else refuseWith("gone");
    await say("a", { t: "party" });
    expect(matesIn(fieldOf(room), "a")).toEqual([]);
    refuseWith(null);
    goDown(false);
    const before = asked.length;
    step(2000);
    await Promise.resolve();
    expect(asked.slice(before)).toContainEqual({ op: "of", userId: "a" });
  });

  test("a phone on deltas sees a mate's party arrive and go with the profile", async () => {
    const { join, say, step, to, parties } = roomSetup();
    await join("a", PARTY_MIN_APP_VERSION, true, true);
    await join("b", PARTY_MIN_APP_VERSION, true, true);
    const known: KnownFields = new Map();
    const profiles = new Map<string, Record<string, unknown>>();
    let read = 0;
    const partyOfB = () => {
      for (const m of to("a").slice(read)) {
        if (m.t !== "state") continue;
        for (const f of mergeDelta<Record<string, unknown>>(known, m.fighters, PROFILE_KEYS)) if (f.name !== undefined) profiles.set(f.id as string, f);
      }
      read = to("a").length;
      return profiles.get("b")?.party;
    };
    step(BROADCAST_EVERY * STEP_MS);
    expect(partyOfB()).toBeUndefined();
    await say("a", { t: "party-ask", to: "b", kind: "invite" });
    await say("b", { t: "party-answer", from: "a", accept: true });
    step(BROADCAST_EVERY * STEP_MS * 3);
    expect(partyOfB()).toBe("p1");
    step(2000);
    parties.set("a", null);
    parties.set("b", null);
    await say("b", { t: "party" });
    step(BROADCAST_EVERY * STEP_MS * 3);
    expect(partyOfB()).toBeUndefined();
  });

  test("asking to join makes the tapped player the host, and their party takes you in", async () => {
    const parties = new Map<string, PartyView | null>([["b", party(["b", "c"], "p9")], ["c", party(["b", "c"], "p9")]]);
    const { join, say, last, asked } = roomSetup(parties);
    await join("a");
    await join("b");
    await say("a", { t: "party-ask", to: "b", kind: "join" });
    expect(last("b", "party-asked")).toMatchObject({ from: "a", kind: "join" });
    await say("b", { t: "party-answer", from: "a", accept: true });
    expect(asked).toEqual([{ op: "join", host: "b", guest: "a" }]);
    expect(last("a", "party")).toEqual({ t: "party", party: party(["b", "c", "a"], "p9", "b") });
  });

  test("declining tells the asker no, and nothing is made", async () => {
    const { join, say, last, asked } = roomSetup();
    await join("a");
    await join("b");
    await say("a", { t: "party-ask", to: "b", kind: "invite" });
    await say("b", { t: "party-answer", from: "a", accept: false });
    expect(last("a", "party-answered")).toEqual({ t: "party-answered", with: "b", ok: false, why: "declined" });
    expect(asked).toEqual([]);
  });

  test("an unanswered ask closes after 30 s on both phones, and a late accept does nothing", async () => {
    const { join, say, last, step, asked } = roomSetup();
    await join("a");
    await join("b");
    await say("a", { t: "party-ask", to: "b", kind: "invite" });
    step(PARTY_ASK_MS - 2 * STEP_MS);
    expect(last("a", "party-answered")).toBeUndefined();
    step(4 * STEP_MS);
    expect(last("a", "party-answered")).toEqual({ t: "party-answered", with: "b", ok: false, why: "timeout" });
    expect(last("b", "party-ask-closed")).toEqual({ t: "party-ask-closed", from: "a" });
    await say("b", { t: "party-answer", from: "a", accept: true });
    expect(asked).toEqual([]);
  });

  test("asking twice, or someone already in a party, or a full party, is refused at once", async () => {
    const full = party(["a", "x", "y", "z"]);
    const parties = new Map<string, PartyView | null>([["a", full], ["c", party(["c", "q"], "p2")]]);
    const { join, say, last } = roomSetup(parties);
    await join("a");
    await join("b");
    await join("c");
    await say("a", { t: "party-ask", to: "b", kind: "invite" });
    expect(last("a", "party-answered")).toMatchObject({ ok: false, why: "full" });
    await say("b", { t: "party-ask", to: "c", kind: "invite" });
    expect(last("b", "party-answered")).toMatchObject({ ok: false, why: "busy" });
    await say("b", { t: "party-ask", to: "c", kind: "join" });
    await say("b", { t: "party-ask", to: "c", kind: "join" });
    expect(last("b", "party-answered")).toMatchObject({ ok: false, why: "asked" });
    await say("b", { t: "party-ask", to: "nobody", kind: "invite" });
    expect(last("b", "party-answered")).toMatchObject({ with: "nobody", ok: false, why: "gone" });
  });

  test("Convex's refusal reaches both phones", async () => {
    const { join, say, last, refuseWith } = roomSetup();
    await join("a");
    await join("b");
    await say("a", { t: "party-ask", to: "b", kind: "invite" });
    refuseWith("full");
    await say("b", { t: "party-answer", from: "a", accept: true });
    expect(last("a", "party-answered")).toMatchObject({ ok: false, why: "full" });
    expect(last("b", "party-answered")).toMatchObject({ with: "a", ok: false, why: "full" });
  });

  test("leaving the room closes the asks you made and the ones made of you", async () => {
    const { room, join, say, last } = roomSetup();
    await join("a");
    await join("b");
    await join("c");
    await say("a", { t: "party-ask", to: "b", kind: "invite" });
    await say("c", { t: "party-ask", to: "a", kind: "invite" });
    room.closed("a");
    expect(last("b", "party-ask-closed")).toEqual({ t: "party-ask-closed", from: "a" });
    expect(last("c", "party-answered")).toMatchObject({ with: "a", ok: false, why: "gone" });
  });

  test("a phone asks the room to read its party again after a kick or leave, at most once a second", async () => {
    const parties = new Map<string, PartyView | null>([["a", party(["a", "b"])], ["b", party(["a", "b"])]]);
    const { room, join, say, asked, step, last } = roomSetup(parties);
    await join("a");
    await join("b");
    expect(matesIn(fieldOf(room), "a")).toEqual(["b"]);
    parties.set("b", null);
    step(1000);
    await say("b", { t: "party" });
    expect(last("b", "party")).toEqual({ t: "party", party: null });
    expect(matesIn(fieldOf(room), "a")).toEqual([]);
    await say("b", { t: "party" });
    expect(asked.filter((a) => a.op === "of")).toHaveLength(1);
    step(1000);
    expect(asked.filter((a) => a.op === "of")).toHaveLength(2);
  });

  test("a save carries the largest party the player was in since the last one", async () => {
    const parties = new Map<string, PartyView | null>([["a", party(["a", "b", "c"])], ["b", party(["a", "b", "c"])], ["c", party(["a", "b", "c"])]]);
    const { room, join, step, saves } = roomSetup(parties);
    await join("a");
    await join("b");
    await join("c");
    step(STEP_MS);
    room.closed("c");
    room.closed("b");
    fieldOf(room).fighters.a.hp -= 5;
    room.closed("a");
    await room.settled;
    expect(saves.at(-1)?.party).toBe(3);
  });
});

describe("older apps and parties", () => {
  test("a phone that says it can party is partyable before its version number reaches 2.17.0", async () => {
    const { room, join, say, last } = roomSetup();
    await join("a", "2.16.18", true);
    await join("b", "2.16.18", true);
    await say("a", { t: "party-ask", to: "b", kind: "invite" });
    await say("b", { t: "party-answer", from: "a", accept: true });
    expect(last("a", "party-answered")).toEqual({ t: "party-answered", with: "b", ok: true });
    expect(matesIn(fieldOf(room), "a")).toEqual(["b"]);
  });

  test("a 2.16 phone can't be invited, can't ask, and plays solo even with a party saved", async () => {
    const parties = new Map<string, PartyView | null>([["a", party(["a", "old"])], ["old", party(["a", "old"])]]);
    const { room, join, say, last, to, step } = roomSetup(parties);
    await join("a");
    await join("old", CLASS_MIN_APP_VERSION);
    await join("b");
    expect(fieldOf(room).fighters.old.party).toBeNull();
    expect(matesIn(fieldOf(room), "a")).toEqual([]);
    await say("b", { t: "party-ask", to: "old", kind: "invite" });
    expect(last("b", "party-answered")).toMatchObject({ with: "old", ok: false, why: "unsupported" });
    await say("old", { t: "party-ask", to: "b", kind: "invite" });
    await say("old", { t: "party" });
    expect(to("b").some((m) => m.t === "party-asked")).toBe(false);
    step(BROADCAST_EVERY * STEP_MS);
    expect(to("old").some((m) => m.t.startsWith("party"))).toBe(false);
    const seenByA = to("a").flatMap((m) => (m.t === "state" ? m.fighters : [])).find((f) => f.id === "old" && f.name !== undefined);
    expect(seenByA?.partyable).toBeUndefined();
  });
});
