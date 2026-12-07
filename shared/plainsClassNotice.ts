import { JOB_MIN_LEVEL, jobArticle, jobOf, JOBS, type Job } from "./plainsJobs";
import { FARMER, JOSH_QUEK, NPC, placeName, WILFRED, type Place } from "./world";

type Trainer = { id: string; name: string; place: Place };

export const CLASS_TRAINERS: Record<Job, Trainer> = { archer: FARMER, rogue: WILFRED, warrior: JOSH_QUEK, mage: NPC };
const TRAINER_ORDER: readonly Job[] = ["archer", "rogue", "warrior", "mage"];
const HOME: Place = "garden";

type NoticeProfile = { level?: number; job?: unknown; classQuest?: { accepted?: Partial<Record<string, number>>; killedAt?: number; doneAt?: number } } | null | undefined;

export const classNoticeDue = (profile: NoticeProfile): boolean => {
  if (!profile || (profile.level ?? 0) < JOB_MIN_LEVEL || jobOf(profile.job) !== undefined) return false;
  const quest = profile.classQuest;
  if (quest?.doneAt !== undefined) return false;
  return Object.values(quest?.accepted ?? {}).every((at) => at === undefined);
};

export type NoticeWhere = "plains" | "world";

export const classNoticeTitle = (where: NoticeWhere) => (where === "plains" ? `Lv. ${JOB_MIN_LEVEL}: go back to the ${placeName(HOME)} for class advancement` : `Lv. ${JOB_MIN_LEVEL}: class advancement`);

const placesInOrder = () => [...new Set(TRAINER_ORDER.map((job) => CLASS_TRAINERS[job].place))];

export const trainerColumns = () =>
  placesInOrder().map((place) => ({
    place: placeName(place),
    trainers: TRAINER_ORDER.filter((job) => CLASS_TRAINERS[job].place === place).map((job) => `${JOBS[job].name}: ${CLASS_TRAINERS[job].name}`),
  }));

const andList = (items: string[], last: string) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} ${last} ${items.at(-1)}`);

export const classNoticeLabel = (where: NoticeWhere) => {
  const talks = TRAINER_ORDER.map((job) => `${CLASS_TRAINERS[job].name} to be ${jobArticle(job)}`);
  const away = placesInOrder()
    .filter((place) => place !== HOME)
    .map((place) => `${andList(TRAINER_ORDER.filter((job) => CLASS_TRAINERS[job].place === place).map((job) => CLASS_TRAINERS[job].name), "and")} are in the ${placeName(place)}.`);
  return [`${classNoticeTitle(where)}.`, `Talk to ${andList(talks, "or")}.`, ...away].join(" ");
};
