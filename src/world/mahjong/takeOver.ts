import { CLAIM_SECONDS } from "../../../shared/mahjong/table";

type TakeOverReply = { ok: true } | { ok: false; reason: string; settling?: true };

/** How often a held take-over asks again, and the longest it keeps asking (the longest claim window, plus a bot's move). */
export const TAKE_OVER_RETRY_MS = 500;
export const TAKE_OVER_WAIT_MS = CLAIM_SECONDS.max * 1000 + 2000;

/**
 * Takes over a bot's seat, holding the tap while the claim on the bot's own
 * discard settles: the backend refuses then (so nobody pays for a tile the bot
 * let go), and without this the tap was simply lost. Stops asking when the
 * person no longer wants the seat (they got up, or the card closed). Resolves
 * to the problem to show, or null.
 */
export const takeOverWhenSettled = async ({
  send,
  stillWanted,
  onWaiting,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now = Date.now,
}: {
  send: () => Promise<TakeOverReply>;
  stillWanted: () => boolean;
  onWaiting?: () => void;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}): Promise<string | null> => {
  const giveUpAt = now() + TAKE_OVER_WAIT_MS;
  let waited = false;
  for (;;) {
    const reply = await send();
    if (reply.ok) return null;
    if (!reply.settling || now() >= giveUpAt) return reply.reason;
    if (!waited) onWaiting?.();
    waited = true;
    await sleep(TAKE_OVER_RETRY_MS);
    if (!stillWanted()) return null;
  }
};
