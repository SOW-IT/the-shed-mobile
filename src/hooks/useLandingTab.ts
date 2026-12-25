import { useLocalSearchParams } from "expo-router";
import { useState } from "react";

export const useLandingTab = <Landing extends string | null>(landing: Landing) => {
  const { tab, reopen } = useLocalSearchParams<{ tab?: string; reopen?: string }>();
  const linked = typeof tab === "string" ? tab : null;
  // Each push tap has its own `reopen`, so the same link opened again goes back to its tab.
  const link = linked === null ? null : `${linked}|${reopen ?? ""}`;
  const [active, setActive] = useState<string | null>(linked);
  const [seenLink, setSeenLink] = useState(link);
  if (link !== seenLink) {
    setSeenLink(link);
    if (linked !== null) setActive(linked);
  }
  if (active === null && landing !== null && linked === null) setActive(landing);
  const wanted: string | Landing = active ?? landing;
  return [wanted, setActive] as const;
};
