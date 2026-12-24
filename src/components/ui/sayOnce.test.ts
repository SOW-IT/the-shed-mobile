import { expect, test } from "vitest";
import { SAME_WORDS_MS, sayOnce } from "./sayOnce";

const listener = () => {
  const heard: string[] = [];
  return { heard, say: sayOnce((text) => heard.push(text)) };
};

test("a burst of the same failure is said once, and again if it keeps happening", () => {
  const { heard, say } = listener();
  for (const at of [0, 200, 400, 600, SAME_WORDS_MS - 1]) say("You can't sign people in.", at);
  expect(heard).toHaveLength(1);
  say("You can't sign people in.", SAME_WORDS_MS);
  expect(heard).toHaveLength(2);
});

test("different words are said straight away, also when the first come back", () => {
  const { heard, say } = listener();
  say("Signed in Ann.", 0);
  say("Signed in Ben.", 100);
  say("Signed in Ann.", 200);
  expect(heard).toEqual(["Signed in Ann.", "Signed in Ben.", "Signed in Ann."]);
});
