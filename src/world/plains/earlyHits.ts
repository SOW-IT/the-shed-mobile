import type { FieldEvent } from "../../../shared/plains";

export const LEAD_MARGIN_MS = 60;
const HOLD_MAX_MS = 150;

export type Unlanded = { sword: boolean; heavy: boolean };

type Split = { shown: FieldEvent[]; held: FieldEvent[]; waits: Unlanded };

export const leadFor = (roundTrip: number) => Math.round(roundTrip + LEAD_MARGIN_MS);

export const splitEarly = (events: readonly FieldEvent[], me: string, unlanded: Unlanded): Split => {
  const shown: FieldEvent[] = [];
  const held: FieldEvent[] = [];
  const waits: Unlanded = { sword: false, heavy: false };
  const struck = new Set<number>();
  let killed = false;
  for (const event of events) {
    const sword = unlanded.sword && ((event.kind === "hit" && event.by === me && !event.skill) || (event.kind === "miss" && event.fighter === me));
    const heavy = unlanded.heavy && event.kind === "hit" && event.by === me && event.skill === "heavy";
    if (sword || heavy) {
      if (event.kind === "hit") struck.add(event.monster);
      waits.sword ||= sword;
      waits.heavy ||= heavy;
      held.push(event);
    } else if (event.kind === "kill" && struck.has(event.monster)) {
      killed = true;
      held.push(event);
    } else if (killed && (((event.kind === "spoil" || event.kind === "gear") && event.to === me) || (event.kind === "level" && event.fighter === me))) held.push(event);
    else shown.push(event);
  }
  return { shown, held, waits };
};

export const holdOver = (waits: Unlanded, unlanded: Unlanded, heldFor: number) => heldFor >= HOLD_MAX_MS || !((waits.sword && unlanded.sword) || (waits.heavy && unlanded.heavy));
