import { BUBBLE_MS, EMOTE_MS, EMOTES, isEmote } from "../../../shared/world";
import { bubbleAge, bubbleFade } from "../talk";

const AHEAD_MS = 1000;

export type Talker = { member: string; me: boolean; say?: { text: string; at: number }; act?: { emote: string; at: number } };

export type OverHead = { line?: string; lineFade: number; emote?: string; emoteRise: number };

export const overHeadOf = (talker: Talker, now: number, calm: boolean): OverHead | null => {
  const age = bubbleAge(talker.say, now);
  const fade = age === null ? 0 : calm ? 1 : bubbleFade(age);
  const line = fade > 0 ? talker.say?.text : undefined;
  const act = talker.act;
  const acting = act !== undefined && isEmote(act.emote) && now - act.at < EMOTE_MS && act.at - now < AHEAD_MS ? act.emote : null;
  if (line === undefined && acting === null) return null;
  return {
    ...(line === undefined ? {} : { line }),
    lineFade: line === undefined ? 1 : fade,
    ...(acting === null ? {} : { emote: EMOTES[acting].icon }),
    emoteRise: acting === null || !act ? 0 : Math.max(0, (now - act.at) / EMOTE_MS),
  };
};

export const talkerOf = (talkers: readonly Talker[], fighter: { member?: string }, me: boolean): Talker | undefined =>
  me ? talkers.find((t) => t.me) : fighter.member === undefined ? undefined : talkers.find((t) => !t.me && t.member === fighter.member);

export const talkUntil = (talkers: readonly Talker[]): number | null => {
  let until: number | null = null;
  for (const { say, act } of talkers) {
    if (say) until = Math.max(until ?? say.at + BUBBLE_MS, say.at + BUBBLE_MS);
    if (act && isEmote(act.emote)) until = Math.max(until ?? act.at + EMOTE_MS, act.at + EMOTE_MS);
  }
  return until;
};
