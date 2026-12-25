import { describe, expect, it, vi } from "vitest";
import { bodiesOf, drawnBody, pictureLoader } from "./litBodies";
import type { MoodArt } from "./mapMoods";

const pose = (name: string) => ({ sun: { left: { uri: `${name}-left` }, right: { uri: `${name}-right` } }, lit: { left: { uri: `${name}-lit-left` }, right: { uri: `${name}-lit-right` } } });
const EAGLE: MoodArt = { standing: pose("eagle"), flying: pose("eagle-flying"), dying: { uri: "eagle-dying" } };

describe("a lit monster turning round", () => {
  it("has every picture its body can change to asked for: both sides, on the ground and in the air, and its fall", () => {
    expect(bodiesOf(EAGLE)).toEqual(["eagle-left", "eagle-right", "eagle-flying-left", "eagle-flying-right", "eagle-dying"].map((uri) => ({ uri })));
    expect(bodiesOf({ standing: EAGLE.standing, dying: EAGLE.dying })).toHaveLength(3);
  });

  it("keeps the side it has until the other has come, then draws that", async () => {
    let arrive = () => {};
    const { load, has } = pictureLoader((picture: string) => (picture === "left" ? Promise.resolve() : new Promise<void>((done) => (arrive = done))));
    await load("left");
    const turned = load("right");
    expect(drawnBody("right", "left", has)).toBe("left");
    arrive();
    await turned;
    expect(drawnBody("right", "left", has)).toBe("right");
  });

  it("asks for each picture once, however many monsters want it", async () => {
    const fetchOne = vi.fn(() => Promise.resolve());
    const { load } = pictureLoader(fetchOne);
    await Promise.all([load("left"), load("left"), load("left")]);
    expect(fetchOne).toHaveBeenCalledTimes(1);
  });

  it("doesn't wait for ever on a picture that can't be had", async () => {
    const { load, has } = pictureLoader(() => Promise.reject(new Error("offline")));
    await load("right");
    expect(drawnBody("right", "left", has)).toBe("right");
  });

  it("draws the one wanted when neither has come", () => {
    expect(drawnBody("right", "left", () => false)).toBe("right");
  });
});
