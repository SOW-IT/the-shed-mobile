import { endedRecently, featuredGroup } from "@shared/devotionalGroups";
import { usePaginatedQuery, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { DevotionalGroupCard } from "./DevotionalGroupCard";
import { useLastOpenedGroup } from "./lastOpenedGroup";

export const FeaturedGroup = ({ today }: { today: string }) => {
  const groups = useQuery(api.devotionalGroups.mySummary, { today })?.groups;
  const past = usePaginatedQuery(api.devotionalGroups.pastGroups, groups?.length === 0 ? { today } : "skip", { initialNumItems: 1 });
  const lastOpened = useLastOpenedGroup();
  const group = featuredGroup(groups ?? [], today, lastOpened) ?? past.results.find(({ endDate }) => endedRecently(endDate, today));
  return group ? <DevotionalGroupCard group={group} today={today} featured testID="devotional-featured-group" /> : null;
};
