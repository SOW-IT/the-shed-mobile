export const PARTY_MAX = 4;
export const PARTY_ASK_MS = 30_000;
export const PARTY_RECONNECT_MS = 5 * 60_000;
export const PARTY_DEALT_SHARE = 0.85;
export const PARTY_MATE_SHARE = 0.35;
export const PARTY_MIN_APP_VERSION = "2.17.0";

export type PartyAskKind = "invite" | "join";
export const isPartyAskKind = (kind: unknown): kind is PartyAskKind => kind === "invite" || kind === "join";

export type PartyView = { id: string; leader: string; members: string[] };

export type PartyMember = { userId: string; since: number };
export type PartyRoster = { leader: string; members: PartyMember[] };

export type PartyRefusal = "full" | "busy" | "same" | "gone" | "declined" | "timeout" | "unsupported" | "asked";

export const PARTY_REFUSALS: Record<PartyRefusal, string> = {
  full: "That party is full.",
  busy: "They're already in a party.",
  same: "You're already in the same party.",
  gone: "They're not here any more.",
  declined: "They said no.",
  timeout: "They didn't answer.",
  unsupported: "Their app needs an update for parties.",
  asked: "You've already asked them.",
};

const longestStanding = (members: readonly PartyMember[]) =>
  members.reduce<PartyMember | null>((best, m) => (best === null || m.since < best.since ? m : best), null);

export const rosterWithout = (roster: PartyRoster, userId: string): PartyRoster | null => {
  const members = roster.members.filter((m) => m.userId !== userId);
  if (members.length === roster.members.length) return roster;
  if (members.length <= 1) return null;
  const leader = roster.leader === userId ? longestStanding(members)!.userId : roster.leader;
  return { leader, members };
};

export const rosterWith = (roster: PartyRoster | null, host: string, guest: string, now: number): PartyRoster | PartyRefusal => {
  if (host === guest) return "same";
  if (!roster) return { leader: host, members: [{ userId: host, since: now }, { userId: guest, since: now }] };
  if (roster.members.some((m) => m.userId === guest)) return "same";
  if (roster.members.length >= PARTY_MAX) return "full";
  return { leader: roster.leader, members: [...roster.members, { userId: guest, since: now }] };
};

export const partyMates = (parties: ReadonlyMap<string, PartyView>, id: string, here: (other: string) => boolean): string[] => {
  const mine = parties.get(id);
  if (!mine) return [];
  return mine.members.filter((other) => {
    if (other === id || !here(other)) return false;
    const theirs = parties.get(other);
    return theirs !== undefined && theirs.id === mine.id && theirs.members.includes(id);
  });
};

export const partyExp = (exp: number, damage: Readonly<Record<string, number>>, eligible: (id: string) => boolean, matesOf: (id: string) => readonly string[]): Record<string, number> => {
  const dealers = Object.entries(damage).filter(([id, d]) => d > 0 && eligible(id));
  const total = Object.values(damage).reduce((sum, d) => sum + d, 0);
  const shares: Record<string, number> = {};
  if (total <= 0 || dealers.length === 0) return shares;
  const mates = new Map(dealers.map(([id]) => [id, matesOf(id).filter((m) => eligible(m))]));
  let owed = 0;
  let given = 0;
  let top: string | null = null;
  for (const [id, d] of dealers) {
    const exact = (exp * d * ((mates.get(id) ?? []).length > 0 ? PARTY_DEALT_SHARE : 1)) / total;
    shares[id] = Math.floor(exact);
    owed += exact;
    given += shares[id];
    if (top === null || d > damage[top]) top = id;
  }
  if (top !== null) {
    const unclaimed = total - dealers.reduce((sum, [, d]) => sum + d, 0);
    const topFactor = (mates.get(top) ?? []).length > 0 ? PARTY_DEALT_SHARE : 1;
    shares[top] += Math.round(owed + (exp * unclaimed * topFactor) / total) - given;
  }
  const mateShare = Math.max(1, Math.round(exp * PARTY_MATE_SHARE));
  for (const list of mates.values()) for (const m of list) if (shares[m] === undefined) shares[m] = mateShare;
  return shares;
};
