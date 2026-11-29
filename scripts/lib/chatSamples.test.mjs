import { describe, expect, test } from "vitest";
import { MESSAGE_LIMIT, STATUS } from "./chatCards.mjs";
import { SAMPLES } from "./chatSamples.mjs";

// Every Google Chat post, as JSON. A change to a card shows up here as a
// snapshot diff; `node scripts/chat-notify.mjs samples` prints the same posts.
describe.each(Object.entries(SAMPLES))("%s", (name, build) => {
  const post = build();

  test("matches its snapshot", () => {
    expect(post).toMatchSnapshot();
  });

  test("stays well under Chat's message limit and has a notification line", () => {
    expect(JSON.stringify(post.message).length).toBeLessThan(MESSAGE_LIMIT / 4);
    expect(post.message.fallbackText).toMatch(/^\S+ The SHED/);
  });

  test("replies in a thread only when nothing is wrong", () => {
    const icon = post.message.cardsV2[0].card.header.imageUrl;
    const quiet = icon === STATUS.success.icon || icon === STATUS.info.icon;
    expect(quiet || post.threadKey === undefined).toBe(true);
  });
});
