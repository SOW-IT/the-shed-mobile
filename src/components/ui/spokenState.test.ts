import { expect, test } from "vitest";
import { spokenState } from "./spokenState";

const said = (state: Parameters<typeof spokenState>[0]) =>
  Object.fromEntries(Object.entries(spokenState(state)).filter(([, value]) => value !== undefined));

test("phones and browsers get the same state, off as well as on", () => {
  expect(said({ checked: false })).toEqual({ accessibilityState: { checked: false }, "aria-checked": false });
  expect(said({ expanded: true, disabled: true })).toEqual({
    accessibilityState: { expanded: true, disabled: true },
    "aria-expanded": true,
  });
  expect(said({ selected: true })).toEqual({ accessibilityState: { selected: true }, "aria-selected": true });
});

test("a chosen button is pressed in a browser and selected on a phone", () => {
  expect(said({ pressed: true })).toEqual({ accessibilityState: { selected: true }, "aria-pressed": true });
});
