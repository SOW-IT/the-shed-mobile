import { describe, expect, it, vi } from "vitest";
import { drawnBody, lastCome, pictureLoader, picturesOf } from "./litBodies";
import type { MoodArt } from "./mapMoods";

const pose = (name: string) => ({ sun: { left: { uri: `${name}-left` }, right: { uri: `${name}-right` } }, lit: { left: { uri: `${name}-lit-left` }, right: { uri: `${name}-lit-right` } } });
const EAGLE: MoodArt = { standing: pose("eagle"), flying: pose("eagle-flying"), dying: { uri: "eagle-dying" } };

describe("a lit monster turning round", () => {
  it("has every picture it can change to asked for: both sides, on the ground and in the air, its fall, then the edges a light falls on", () => {
    const bodies = ["eagle-left", "eagle-right", "eagle-flying-left", "eagle-flying-right", "eagle-dying"];
    const edges = ["eagle-lit-left", "eagle-lit-right", "eagle-flying-lit-left", "eagle-flying-lit-right"];
    expect(picturesOf(EAGLE)).toEqual([...bodies, ...edges].map((uri) => ({ uri })));
    expect(picturesOf({ standing: EAGLE.standing, dying: EAGLE.dying })).toHaveLength(5);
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

  it("keeps the side it has now, not an older one, as it takes off", () => {
    const has = (picture: string) => picture !== "flying-right";
    const drawn: string[] = [];
    let last = "left";
    for (const wanted of ["left", "right", "flying-right"]) {
      last = lastCome(wanted, last, has);
      drawn.push(drawnBody(wanted, last, has));
    }
    expect(drawn).toEqual(["left", "right", "right"]);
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
