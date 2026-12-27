import type { Href, useRouter } from "expo-router";

export const backOr = (router: ReturnType<typeof useRouter>, fallback: Href) =>
  router.canGoBack() ? router.back() : router.replace(fallback);

export const leavesWithoutAsking = (action: { type: string; payload?: object }) =>
  action.type === "NAVIGATE" && action.payload !== undefined && "pop" in action.payload && action.payload.pop === true;
