export const REAP_LIMITS = {
  name: 60,
  people: 200,
  groups: 200,
  studies: 50,
  results: 20,
  searchMin: 2,
  note: 4000,
} as const;

export class ReapError extends Error {}

export const cleanGroupName = (raw: string): string => {
  const name = raw.trim().replace(/\s+/g, " ");
  if (!name) throw new ReapError("Give the group a name.");
  if (name.length > REAP_LIMITS.name) throw new ReapError(`A name can be at most ${REAP_LIMITS.name} characters.`);
  return name;
};

export const groupPath = (groupId: string): string => `/reap/group/${groupId}`;
export const joinPath = (token: string): string => `/reap/join/${token}`;

export const inviteNotice = (from: string, group: string) => ({
  title: "REAP group invitation",
  body: `${from} invited you to ${group}.`,
});

export const newStudyNotice = (group: string, study: string) => ({
  title: `${group} has a new study`,
  body: `You're starting ${study}.`,
});

type Named = { name: string; isLeader: boolean };

export const byLeaderThenName = (a: Named, b: Named): number =>
  a.isLeader === b.isLeader ? a.name.localeCompare(b.name) : a.isLeader ? -1 : 1;

export const namesLine = (names: readonly string[]): string =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

export const peopleLine = (count: number): string => `${count} ${count === 1 ? "person" : "people"}`;

export const cameLine = (came: number): string => (came === 0 ? "Nobody ticked off" : `${peopleLine(came)} came`);
export const meetingsLine = (meetings: number): string => `${meetings} ${meetings === 1 ? "meeting" : "meetings"}`;
