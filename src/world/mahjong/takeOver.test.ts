import { describe, expect, it, vi } from "vitest";
import { TAKE_OVER_RETRY_MS, TAKE_OVER_WAIT_MS, takeOverWhenSettled } from "./takeOver";

const settling = { ok: false as const, reason: "Wait for the claim on the bot's discard to settle.", settling: true as const };

const clock = () => {
  let t = 0;
  return { now: () => t, sleep: async (ms: number) => void (t += ms) };
};

describe("takeOverWhenSettled", () => {
  it("takes the seat straight away when nothing's being claimed", async () => {
    const send = vi.fn().mockResolvedValue({ ok: true });
    expect(await takeOverWhenSettled({ send, stillWanted: () => true, ...clock() })).toBeNull();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("holds the tap while the bot's discard is claimed, then takes the seat", async () => {
    const send = vi.fn().mockResolvedValueOnce(settling).mockResolvedValueOnce(settling).mockResolvedValue({ ok: true });
    const onWaiting = vi.fn();
    expect(await takeOverWhenSettled({ send, stillWanted: () => true, onWaiting, ...clock() })).toBeNull();
    expect(send).toHaveBeenCalledTimes(3);
    expect(onWaiting).toHaveBeenCalledTimes(1);
  });

  it("shows any other refusal at once", async () => {
    const send = vi.fn().mockResolvedValue({ ok: false, reason: "You're playing already." });
    expect(await takeOverWhenSettled({ send, stillWanted: () => true, ...clock() })).toBe("You're playing already.");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("stops asking once they don't want the seat any more", async () => {
    const send = vi.fn().mockResolvedValue(settling);
    expect(await takeOverWhenSettled({ send, stillWanted: () => false, ...clock() })).toBeNull();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("gives up with the reason after the longest claim window", async () => {
    const send = vi.fn().mockResolvedValue(settling);
    expect(await takeOverWhenSettled({ send, stillWanted: () => true, ...clock() })).toBe(settling.reason);
    expect(send).toHaveBeenCalledTimes(TAKE_OVER_WAIT_MS / TAKE_OVER_RETRY_MS + 1);
  });
});
