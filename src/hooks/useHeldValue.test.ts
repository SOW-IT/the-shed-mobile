import { createElement, type ReactElement, useState } from "react";
// @ts-expect-error -- react-dom comes with no types, and @types/react-dom would be a new package for one test
import * as server from "react-dom/server";
import { expect, test } from "vitest";
import { useHeldValue } from "./useHeldValue";

const { renderToString } = server as { renderToString: (element: ReactElement) => string };

type Step = [value: string | undefined, holdKey: string];

/** What one mounted screen gets at each step. */
const heldAt = (steps: Step[]) => {
  const seen: (string | undefined)[] = [];
  const Screen = () => {
    const [step, setStep] = useState(0);
    seen[step] = useHeldValue(...steps[step]).value;
    if (step + 1 < steps.length) setStep(step + 1);
    return null;
  };
  renderToString(createElement(Screen));
  return seen;
};

test("a value is held while the next one loads, and dropped when the key changes", () => {
  expect(heldAt([["found", "a"], [undefined, "a"], [undefined, "b"], [undefined, "a"]])).toEqual(["found", "found", undefined, "found"]);
});
