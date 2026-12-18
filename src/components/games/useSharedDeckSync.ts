import { useQuery } from "convex/react";
import { useEffect, useMemo } from "react";
import { api } from "../../../convex/_generated/api";
import { currentAddedDecks, currentMyDecks, setAddedDecks, setMyDecks, useAddedDecks, useMyDecks } from "@/lib/games/guessDeckStore";
import { syncedAddedDecks, syncedMyDecks } from "@/lib/games/guessLibrary";

/**
 * Brings the phone's copies of shared decks up to date while it's online,
 * signed in or not: the ones you added from other people (a deck that's gone or
 * hidden leaves your setup) and your own public ones (their state, such as
 * hidden after reports; signed out, the server can't tell they're yours).
 * Offline, the copies play as they are.
 */
export const useSharedDeckSync = (): void => {
  const [mine] = useMyDecks();
  const [added] = useAddedDecks();
  const ids = useMemo(
    () => [...added.map((deck) => deck.publicId), ...mine.flatMap((deck) => (deck.publicId ? [deck.publicId] : []))].sort(),
    [added, mine]
  );
  const key = ids.join(",");
  const stableIds = useMemo(() => (key ? key.split(",") : []), [key]);
  const found = useQuery(api.guessDecks.decksByIds, stableIds.length === 0 ? "skip" : { ids: stableIds });
  useEffect(() => {
    if (!found) return;
    const nextAdded = syncedAddedDecks(currentAddedDecks(), found);
    if (nextAdded) setAddedDecks(nextAdded);
    const nextMine = syncedMyDecks(currentMyDecks(), found);
    if (nextMine) setMyDecks(nextMine);
  }, [found]);
};
