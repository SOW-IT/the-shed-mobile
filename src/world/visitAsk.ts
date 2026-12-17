import type { Id } from "../../convex/_generated/dataModel";

/** The caller's side of visiting homes, as `api.world.visits` returns it. */
export type Visits = {
  invited: { memberId: string; inviteId: Id<"worldInvites"> }[];
  asked: { memberId: string; name: string; at: number; expiresAt: number; declined: boolean }[];
};

/**
 * What the door button does for one person: go in on the invite you hold,
 * wait on the request you sent, wait before asking again, or ask.
 */
type VisitState =
  | { kind: "invited"; inviteId: Id<"worldInvites"> }
  | { kind: "asked" }
  | { kind: "wait"; againAt: number }
  | { kind: "ask" };

export const visitStateOf = (visits: Visits | undefined, memberId: string, now: number, againMs: number): VisitState => {
  const invite = visits?.invited.find((row) => row.memberId === memberId);
  if (invite) return { kind: "invited", inviteId: invite.inviteId };
  const ask = visits?.asked.find((row) => row.memberId === memberId);
  if (!ask || now >= ask.at + againMs) return { kind: "ask" };
  if (!ask.declined && now < ask.expiresAt) return { kind: "asked" };
  return { kind: "wait", againAt: ask.at + againMs };
};

export type VisitButton = { label: string; hint: string };

/** The door button's words. `name` is how the World shows their name. */
export const visitButton = (state: VisitState, name: string): VisitButton => {
  switch (state.kind) {
    case "invited":
      return { label: "Go", hint: `${name} invited you. Go to their home` };
    case "asked":
      return { label: "Asked", hint: `You've asked ${name} to invite you to their home` };
    case "wait":
      return { label: "Asked", hint: `You asked ${name} to invite you a little while ago` };
    case "ask":
      return { label: "Visit", hint: `Ask ${name} to invite you to their home` };
  }
};

/** A request this phone sent and is watching for an answer. */
export type Watched = { memberId: string; at: number };

/** An ask that ended with no invite: they said Not now, or it ran out unanswered. */
export type NotTakenUp = { name: string; declined: boolean };

/** What the asker is told: a Not now and an ask nobody answered read differently. */
export const notTakenUpNote = ({ name, declined }: NotTakenUp, nameOf: (name: string) => string) =>
  declined ? `${nameOf(name)} said not now.` : `${nameOf(name)} didn't answer in time.`;

/**
 * Settles the requests being watched against the latest `visits`: one that
 * turned into an invite, or vanished, ends quietly (the invite card shows);
 * one that was declined, or ran out unanswered, ends with its asker told.
 */
export const settleWatched = (watched: readonly Watched[], visits: Visits, now: number) => {
  const kept: Watched[] = [];
  const notTakenUp: NotTakenUp[] = [];
  for (const w of watched) {
    if (visits.invited.some((row) => row.memberId === w.memberId)) continue;
    const row = visits.asked.find((r) => r.memberId === w.memberId && r.at === w.at);
    if (!row) continue;
    if (row.declined || now >= row.expiresAt) notTakenUp.push({ name: row.name, declined: row.declined === true });
    else kept.push(w);
  }
  return { kept, notTakenUp };
};

/** When the soonest watched request runs out, to check again then. */
export const nextExpiry = (watched: readonly Watched[], visits: Visits | undefined): number | null => {
  const times = watched.flatMap((w) => visits?.asked.filter((r) => r.memberId === w.memberId && r.at === w.at && !r.declined).map((r) => r.expiresAt) ?? []);
  return times.length > 0 ? Math.min(...times) : null;
};
