import { getFunctionName } from "convex/server";
import { convexToJson, type Value } from "convex/values";
import { createElement, type ReactElement, useState } from "react";
// @ts-expect-error -- react-dom comes with no types, and @types/react-dom would be a new package for one test
import * as server from "react-dom/server";
import { expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import { orgChartArgs, orgSearchArgs } from "../../shared/orgChart";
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

test("signing out never shows a People answer fetched while signed in", () => {
  // As Convex does: an answer is kept by the query and what it was asked.
  const chart = getFunctionName(api.directory.orgChart);
  const search = getFunctionName(api.orgSearch.searchAllYears);
  const key = (name: string, args: object) => name + JSON.stringify(convexToJson(args as Value));
  const kept = new Map([
    [key(chart, orgChartArgs(false, null)), "signed-in chart"],
    [key(chart, orgChartArgs(false, 2020)), "2020 chart"],
    [key(search, orgSearchArgs(false, "kim")), "signed-in results"],
  ]);
  for (const year of [null, 2020]) expect(kept.get(key(chart, orgChartArgs(true, year)))).toBeUndefined();
  const step = (signedOut: boolean): Step => [
    kept.get(key(search, orgSearchArgs(signedOut, "kim"))),
    signedOut ? "org-search-signed-out" : "org-search",
  ];
  expect(heldAt([step(false), step(true)])).toEqual(["signed-in results", undefined]);
  kept.set(key(search, orgSearchArgs(true, "kim")), "signed-out results");
  expect(heldAt([step(false), step(true)])).toEqual(["signed-in results", "signed-out results"]);
});
