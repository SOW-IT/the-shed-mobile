import { useEffect, useState } from "react";

export const spacedOut = <T>(show: (value: T) => void, everyMs: number) => {
  let latest: T;
  let shownAt = -Infinity;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const showLatest = () => {
    timer = undefined;
    shownAt = performance.now();
    show(latest);
  };
  return {
    offer: (value: T) => {
      latest = value;
      if (timer !== undefined) return;
      const wait = shownAt + everyMs - performance.now();
      if (wait <= 0) showLatest();
      else timer = setTimeout(showLatest, wait);
    },
    stop: () => {
      clearTimeout(timer);
      timer = undefined;
    },
  };
};

export const useSpacedOut = (value: number, everyMs: number) => {
  const [shown, setShown] = useState(value);
  const [spacing] = useState(() => spacedOut(setShown, everyMs));
  useEffect(() => spacing.offer(value), [spacing, value]);
  useEffect(() => spacing.stop, [spacing]);
  return shown;
};
