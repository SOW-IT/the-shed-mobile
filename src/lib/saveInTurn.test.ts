import { expect, test } from "vitest";
import { saveInTurn } from "./saveInTurn";

const slow = () => {
  const calls: { value: string; done: () => void; fail: () => void }[] = [];
  const told: string[] = [];
  const saver = saveInTurn<string>(
    (value) => new Promise<void>((resolve, reject) => calls.push({ value, done: resolve, fail: () => reject(new Error("offline")) })),
    (state) => told.push(state)
  );
  const type = (value: string) => {
    saver.queue(value);
    return saver.send();
  };
  return { calls, told, type, saver };
};
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

test("a save waits for the one before it, only the newest words go next, and it's saved once they have", async () => {
  const { calls, told, type } = slow();
  void type("one");
  void type("one two");
  void type("one two three");
  expect(calls.map(({ value }) => value)).toEqual(["one"]);
  calls[0].done();
  await settled();
  expect(calls.map(({ value }) => value)).toEqual(["one", "one two three"]);
  expect(told).toEqual(["saving"]);
  calls[1].done();
  await settled();
  expect(told).toEqual(["saving", "saved"]);
});

test("words that didn't save go again, or the newer ones do", async () => {
  const { calls, told, type, saver } = slow();
  void type("one");
  calls[0].fail();
  await settled();
  expect(told).toEqual(["saving", "failed"]);
  void saver.send();
  expect(calls[1].value).toBe("one");
  void type("two");
  calls[1].fail();
  await settled();
  void saver.send();
  expect(calls[2].value).toBe("two");
  calls[2].done();
  await settled();
  expect(told.at(-1)).toBe("saved");
  await saver.send();
  expect(calls).toHaveLength(3);
});
