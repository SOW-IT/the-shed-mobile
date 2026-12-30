import { useCallback, useEffect, useState } from "react";

export type LazyStage<S> = { loaded: S | null; load: () => Promise<S> };

export const lazyStage = <S extends object>(fetchStage: () => Promise<S>): LazyStage<S> => {
  let pending: Promise<S> | null = null;
  const lazy: LazyStage<S> = {
    loaded: null,
    load: () =>
      (pending ??= fetchStage().then(
        (stage) => (lazy.loaded = stage),
        (error: unknown) => {
          pending = null;
          throw error;
        }
      )),
  };
  return lazy;
};

export const useLazyStage = <S extends object>(lazy: LazyStage<S>) => {
  const [held, setHeld] = useState<{ lazy: LazyStage<S>; stage: S } | null>(() => (lazy.loaded === null ? null : { lazy, stage: lazy.loaded }));
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const stage = held?.lazy === lazy ? held.stage : null;
  useEffect(() => {
    if (stage !== null) return;
    let live = true;
    lazy.load().then(
      (loaded) => live && setHeld({ lazy, stage: loaded }),
      () => live && setFailed(true)
    );
    return () => {
      live = false;
    };
  }, [lazy, stage, attempt]);
  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((n) => n + 1);
  }, []);
  return { stage, failed, retry };
};
