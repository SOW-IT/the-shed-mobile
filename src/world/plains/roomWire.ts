import { mergeDelta, NO_KEYS, PROFILE_KEYS, type KnownFields } from "../../../shared/plainsDelta";
import { MAX_COPY, type Profile, type SeenFighter, type SeenMonster, type SentFighter, type ServerMessage } from "../../../shared/plainsRoom";

const RETRY_MIN_MS = 1000;
const RETRY_MAX_MS = 15_000;

/**
 * How long to wait before reconnecting: 1 s, doubling up to 15 s, each wait
 * shortened at random by up to half, so a room restart (every deploy) doesn't
 * bring every phone back at the same moment.
 */
export const retryWait = (tries: number, random: () => number = Math.random) => Math.min(RETRY_MAX_MS, RETRY_MIN_MS * 2 ** tries) * (0.5 + random() / 2);

/**
 * The room copy to open first: the same number as the World room Convex put
 * you in (its instance), so a poke or a friend's invite to "The Plains 1 2"
 * lands you in their field. Both cap a room at 20 (Plains QA on #750, 7).
 */
export const firstCopy = (instance: number | undefined) => (instance !== undefined && Number.isInteger(instance) && instance >= 1 && instance <= MAX_COPY ? instance : 1);

/** Fills in each fighter's name and look, which the room sends a phone only the first time it sees them (or when they change). */
export const withProfiles = (fighters: readonly SentFighter[], profiles: Map<string, Profile>): SeenFighter[] =>
  fighters.flatMap((f) => {
    if (f.name !== undefined && f.look !== undefined) profiles.set(f.id, { name: f.name, look: f.look, gear: f.gear, ...(f.job ? { job: f.job } : {}), ...(f.party ? { party: f.party } : {}), ...(f.partyable ? { partyable: f.partyable } : {}), ...(f.member === undefined ? {} : { member: f.member }) });
    const profile = profiles.get(f.id);
    return profile ? [{ ...f, ...profile }] : [];
  });

/** How long the field can go without a frame drawn before the phone rejoins: the room's own SILENT_MS for a quiet phone. */
export const ROOM_QUIET_MS = 8000;
/**
 * How long the room can send nothing before the phone gives up on the socket and rejoins. The room sends a state
 * ten times a second, and a rejoin comes back to the same field and place (KEEP_LOST_MS), so there's little to
 * lose by going sooner than the 8 s it used to wait.
 */
export const LINK_QUIET_MS = 5000;
/**
 * How long without a state before the field says so ("Reconnecting…") and stops showing anything it can't know:
 * six states missed in a row. A late state or two never trips it (the field draws up to 400 ms behind for those).
 */
export const STALL_MS = 600;

export const linkStalled = (stateAt: number | null, now: number) => stateAt !== null && now - stateAt > STALL_MS;

/** The longest the field waits, once the room is heard again, for its states to be in step before it starts again from whatever comes. */
export const CATCH_UP_MS = 500;

/**
 * What to do with a state from the room. After a stall the backlog comes all at once, oldest first: drawing those
 * would run every snail through the seconds you missed (Daniel, 5 Dec: "the snail just runs to you really fast").
 * So the field waits for a state that is in step (`lateness` is how far behind the room's clock it arrived), then
 * starts again from that one. A link that stays slow gets CATCH_UP_MS, then the field starts again from it anyway.
 */
export const afterStall = (stalled: boolean, lateness: number, catchingUpFor: number | null): "show" | "wait" | "restart" => {
  if (!stalled) return "show";
  return lateness > STALL_MS && (catchingUpFor === null || catchingUpFor < CATCH_UP_MS) ? "wait" : "restart";
};

/**
 * Whether a welcomed connection has stalled: no state from the room for
 * LINK_QUIET_MS, or no field drawn from them for ROOM_QUIET_MS. A rejoin
 * stayed on "Joining the field…" for over 30 s after its welcome (#767's
 * smoke, 2 of 30 rejoins) until a reload; this lets the phone rejoin by
 * itself instead.
 */
export const roomStalled = (seen: { welcomedAt: number | null; stateAt: number | null; drawnAt: number | null }, now: number) => {
  if (seen.welcomedAt === null) return false;
  const heard = Math.max(seen.welcomedAt, seen.stateAt ?? seen.welcomedAt);
  const drawn = Math.max(seen.welcomedAt, seen.drawnAt ?? seen.welcomedAt);
  return now - heard > LINK_QUIET_MS || now - drawn > ROOM_QUIET_MS;
};

type KnownState = { fighters: KnownFields; monsters: KnownFields };

export const newKnownState = (): KnownState => ({ fighters: new Map(), monsters: new Map() });

export const wholeState = (message: Extract<ServerMessage, { t: "state" }>, known: KnownState): { fighters: SentFighter[]; monsters: SeenMonster[] } => {
  if ("d" in message) return { fighters: mergeDelta<SentFighter>(known.fighters, message.fighters, PROFILE_KEYS), monsters: mergeDelta<SeenMonster>(known.monsters, message.monsters, NO_KEYS) };
  known.fighters.clear();
  known.monsters.clear();
  return { fighters: message.fighters, monsters: message.monsters };
};
