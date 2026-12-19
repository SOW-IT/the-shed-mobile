import { useConvexAuth, useQuery } from "convex/react";
import { useEffect, useMemo } from "react";
import { api } from "../../../convex/_generated/api";
import { currentAddedDecks, currentMyDecks, setAddedDecks, setMyDecks, useAddedDecks, useMyDecks } from "@/lib/games/guessDeckStore";
import { syncAsks, syncedAddedDecks, syncedMyDecks } from "@/lib/games/guessLibrary";

/**
 * Brings the phone's copies of shared decks up to date while it's online: the
 * ones you added from other people (a deck hidden after reports waits, one
 * that's gone leaves your setup) and your own public ones (their state, such
 * as hidden after reports). Your own change only on an answer for you signed
 * in: signed out, the server can't tell they're yours. Offline, the copies
 * play as they are.
 */
export const useSharedDeckSync = (): void => {
  const { isLoading } = useConvexAuth();
  const [mine] = useMyDecks();
  const [added] = useAddedDecks();
  const asks = useMemo(() => syncAsks(mine, added), [mine, added]);
  const key = JSON.stringify(asks);
  const stableAsks = useMemo(() => JSON.parse(key) as typeof asks, [key]);
  const answer = useQuery(api.guessDecks.decksByIds, isLoading || stableAsks.length === 0 ? "skip" : { decks: stableAsks });
  useEffect(() => {
    if (!answer) return;
    const nextAdded = syncedAddedDecks(currentAddedDecks(), answer.decks);
    if (nextAdded) setAddedDecks(nextAdded);
    if (!answer.signedIn) return;
    const nextMine = syncedMyDecks(currentMyDecks(), answer.decks);
    if (nextMine) setMyDecks(nextMine);
  }, [answer]);
};
