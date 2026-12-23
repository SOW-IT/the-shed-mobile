import { hitsLabel } from "@/components/games/GolfResults";
import { bestOn, hitsIn, progressOf, roundOn, type SavedRound } from "@/lib/golf/golfSave";
import { useQuery } from "convex/react";
import { useMemo } from "react";
import { api } from "../../../convex/_generated/api";
import { ordinal } from "../../../shared/coins";
import { courseFor } from "../../../shared/golf/course";

export const useLongCourse = (id: string, rounds: readonly SavedRound[], owner: string | null) => {
  const course = useMemo(() => courseFor(id), [id]);
  const saved = useMemo(() => roundOn(rounds, id, owner), [rounds, id, owner]);
  const kept = useMemo(() => progressOf(course, saved?.shots ?? []), [course, saved]);
  const localBest = useMemo(() => bestOn(rounds, id, owner), [rounds, id, owner]);
  const mine = useQuery(api.golf.myRound, { course: id });
  const bests = [mine?.hits, localBest && hitsIn(localBest)].filter((hits) => typeof hits === "number");
  const best = bests.length > 0 ? Math.min(...bests) : null;
  const place = mine?.rank && mine.hits === best ? `${ordinal(mine.rank)} overall` : null;
  return {
    course,
    saved,
    kept,
    best,
    place,
    refused: localBest?.refused === true,
    carrying: (saved?.shots.length ?? 0) > 0,
    line: best === null ? "Best round counts" : `Best: ${[hitsLabel(best), place].filter(Boolean).join(", ")}`,
  };
};

export type LongCourse = ReturnType<typeof useLongCourse>;
