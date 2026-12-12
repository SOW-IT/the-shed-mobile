import { useOffline } from "@/hooks/useOffline";
import { setDoublesPlayer } from "@/lib/games/doublesRun";
import { claimQueuedRuns, notePaid, queueRuns, settleRuns, useBestRuns, useGamePlayer, useScoreQueue, useServerBests } from "@/lib/games/gameStorage";
import { useConvexAuth, useMutation } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { bestsToSync, MAX_SCORES_PER_SUBMIT, runsOf, submittableFor } from "../../../shared/games";
import { api } from "../../../convex/_generated/api";

const RETRY_MS = 60_000;

/**
 * Publishes game scores saved on this phone once it's online and someone is
 * signed in. Each run keeps its id across retries and the server keeps only
 * a person's best, so a resend after a dropped reply adds nothing. Runs
 * played signed out become the first person's to sign in, before they go.
 */
export const GameScoreSync = () => {
  const { isAuthenticated } = useConvexAuth();
  const offline = useOffline();
  const queue = useScoreQueue();
  const submit = useMutation(api.gameScores.submitScores);
  const sending = useRef(false);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [retry, setRetry] = useState(0);
  const runs = useBestRuns();
  const account = useServerBests();
  const tried = useRef(new Set<string>());

  const player = useGamePlayer();
  useEffect(() => setDoublesPlayer(player), [player]);

  useEffect(() => {
    if (!account) return;
    const missing = bestsToSync(runsOf(runs, account.email), account.bests, queue, Date.now(), tried.current);
    if (missing.length === 0) return;
    for (const run of missing) tried.current.add(run.runId);
    void queueRuns(missing);
  }, [runs, account, queue]);

  const email = account?.email ?? null;
  useEffect(() => {
    if (!isAuthenticated || offline || email === null || sending.current) return;
    if (queue.some((run) => run.account === undefined)) {
      // The queue changes when they're claimed, and this runs again to send them.
      void claimQueuedRuns(email);
      return;
    }
    const scores = submittableFor(queue, email).slice(0, MAX_SCORES_PER_SUBMIT);
    if (scores.length === 0) return;
    sending.current = true;
    submit({ scores })
      .then(({ accepted, rejected, coins }) => {
        notePaid(coins ?? []);
        return settleRuns([...accepted, ...rejected.map((r) => r.runId)]);
      })
      .then(
        () => {
          sending.current = false;
          // The queue may have changed while this was in flight; look again.
          setRetry((n) => n + 1);
        },
        () => {
          sending.current = false;
          retryTimer.current = setTimeout(() => setRetry((n) => n + 1), RETRY_MS);
        }
      );
  }, [isAuthenticated, offline, email, queue, submit, retry]);

  useEffect(
    () => () => {
      if (retryTimer.current !== undefined) clearTimeout(retryTimer.current);
    },
    []
  );

  return null;
};
