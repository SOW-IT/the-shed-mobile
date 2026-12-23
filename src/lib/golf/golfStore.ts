import { useEffect, useState, useSyncExternalStore } from "react";
import { persisted } from "@/lib/games/persisted";
import type { Round } from "../../../shared/golf/round";
import { claimed, dropRound, parseRounds, saveShots, settled, withoutOwner, type SavedRound } from "./golfSave";

const rounds = persisted<readonly SavedRound[]>("golf.rounds", parseRounds, []);

export const useGolfRounds = () => useSyncExternalStore(rounds.subscribe, rounds.get, rounds.get);

export const useGolfRoundsLoaded = (): boolean => {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let live = true;
    void rounds.update((current) => current).then(() => live && setLoaded(true));
    return () => {
      live = false;
    };
  }, []);
  return loaded;
};

export const keepShots = (course: string, player: string | null, shots: Round) => rounds.update((current) => saveShots(current, course, player, shots));
export const startAgain = (course: string, player: string | null) => rounds.update((current) => dropRound(current, course, player));
export const claimRound = (sent: SavedRound, email: string) => rounds.commit((current) => claimed(current, sent, email));
export const settleRound = (sent: SavedRound, email: string, refused: boolean) => rounds.update((current) => settled(current, sent, email, refused));
const forget = (email: string) => rounds.commit((current) => withoutOwner(current, email));
export const forgetGolfRounds = async (email: string) => (await forget(email)) || (await forget(email));
