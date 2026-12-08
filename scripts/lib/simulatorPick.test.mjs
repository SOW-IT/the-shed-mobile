import { describe, expect, test } from "vitest";
import { pickSimulator } from "./simulatorPick.mjs";

const sim = (name, state = "Shutdown", udid = `${name}-${state}`) => ({ name, state, udid });

describe("pickSimulator", () => {
  test("uses the default when it is booted", () => {
    const picked = pickSimulator([sim("iPhone 17", "Booted"), sim("iPhone 17 Pro", "Booted")], null);
    expect(picked).toMatchObject({ name: "iPhone 17 Pro", why: "the default, already booted" });
  });

  test("uses a booted iPhone when the default is shut down", () => {
    const picked = pickSimulator([sim("iPhone 17 Pro"), sim("iPad Air", "Booted"), sim("iPhone 17", "Booted")], null);
    expect(picked).toMatchObject({ name: "iPhone 17", udid: "iPhone 17-Booted" });
  });

  test("boots the default when nothing is booted", () => {
    expect(pickSimulator([sim("iPhone 16"), sim("iPhone 17 Pro")], null)).toMatchObject({ name: "iPhone 17 Pro", why: "the default" });
  });

  test("keeps to the one asked for, even when another is booted", () => {
    expect(pickSimulator([sim("iPhone 17", "Booted"), sim("iPhone 16e")], "iPhone 16e")).toMatchObject({ name: "iPhone 16e", why: "asked for" });
  });

  test("prefers the booted copy of a name on two runtimes", () => {
    expect(pickSimulator([sim("iPhone 17", "Shutdown", "a"), sim("iPhone 17", "Booted", "b")], "iPhone 17").udid).toBe("b");
  });

  test("fails on a name that doesn't exist", () => {
    expect(() => pickSimulator([sim("iPhone 17", "Booted")], "iPhone 99")).toThrow(/no simulator named "iPhone 99"/);
  });

  test("fails with what to do when there is no default and nothing booted", () => {
    expect(() => pickSimulator([sim("iPhone 16")], null)).toThrow(/no booted iPhone.*--device/);
  });
});
