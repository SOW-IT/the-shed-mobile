import { useLatest } from "@/components/games/GameFrame";
import { useOffline } from "@/hooks/useOffline";
import { useAccountEmail } from "@/lib/games/gameStorage";
import { roundToSend } from "@/lib/golf/golfSave";
import { claimRound, settleRound, useGolfRounds } from "@/lib/golf/golfStore";
import { useMutation } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import { sydneyToday } from "../../../shared/forms";

const RETRY_MS = 60_000;

export const GolfRoundSync = () => {
  const email = useAccountEmail();
  const offline = useOffline();
  const rounds = useGolfRounds();
  const submit = useMutation(api.golf.submitRound);
  const latestEmail = useLatest(email);
  const sending = useRef(false);
  const waiting = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (email === null || offline || sending.current) return;
    const round = roundToSend(rounds, email, sydneyToday());
    if (!round) return;
    const send = async () => {
      if (!(await claimRound(round, email))) throw new Error("The round wasn't saved");
      if (latestEmail.current !== email) return;
      const answer = await submit({ course: round.course, rules: round.rules, shots: round.shots.map((hole) => hole.map((shot) => [...shot])) });
      await settleRound(round, email, answer.status === "refused");
    };
    sending.current = true;
    const again = () => {
      sending.current = false;
      setAttempt((n) => n + 1);
    };
    send().then(again, () => {
      waiting.current = setTimeout(again, RETRY_MS);
    });
  }, [email, offline, rounds, submit, attempt, latestEmail]);
  useEffect(() => () => clearTimeout(waiting.current), []);
  return null;
};
