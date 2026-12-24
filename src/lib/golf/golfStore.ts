import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { EIGHTEEN } from "../../../shared/golf/course";
import type { Round } from "../../../shared/golf/round";
import { persisted } from "../games/persisted";
import { claimed, dropRound, parseRounds, saveShots, settled, withoutOwner, type SavedRound } from "./golfSave";

const rounds = persisted<readonly SavedRound[]>("golf.rounds", parseRounds, []);
const eighteens = persisted<readonly SavedRound[]>("golf.rounds.eighteen", parseRounds, []);
const storeOf = (course: string) => (course === EIGHTEEN ? eighteens : rounds);

export const useGolfRounds = () => {
  const most = useSyncExternalStore(rounds.subscribe, rounds.get, rounds.get);
  const long = useSyncExternalStore(eighteens.subscribe, eighteens.get, eighteens.get);
  return useMemo(() => [...most, ...long], [most, long]);
};

export const useGolfRoundsLoaded = (): boolean => {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let live = true;
    void Promise.all([rounds, eighteens].map((store) => store.update((current) => current))).then(() => live && setLoaded(true));
    return () => {
      live = false;
    };
  }, []);
  return loaded;
};

export const keepShots = (course: string, player: string | null, shots: Round) => storeOf(course).update((current) => saveShots(current, course, player, shots));
export const startAgain = (course: string, player: string | null) => storeOf(course).update((current) => dropRound(current, course, player));
export const claimRound = (sent: SavedRound, email: string) => storeOf(sent.course).commit((current) => claimed(current, sent, email));
export const settleRound = (sent: SavedRound, email: string, refused: boolean) => storeOf(sent.course).update((current) => settled(current, sent, email, refused));
const forget = async (email: string) => {
  const kept = await Promise.all([rounds, eighteens].map((store) => store.commit((current) => withoutOwner(current, email))));
  return kept.every(Boolean);
};
export const forgetGolfRounds = async (email: string) => (await forget(email)) || (await forget(email));
