import { useEffect, useLayoutEffect, useState } from "react";

export const spacedOut = (first: number, show: (value: number) => void, everyMs: number) => {
  let latest = first;
  let shown = first;
  let shownAt = -Infinity;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const showLatest = () => {
    timer = undefined;
    if (latest === shown) return;
    shown = latest;
    shownAt = performance.now();
    show(latest);
  };
  return {
    offer: (value: number) => {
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
  const [spacing] = useState(() => spacedOut(value, setShown, everyMs));
  useLayoutEffect(() => spacing.offer(value), [spacing, value]);
  useEffect(() => spacing.stop, [spacing]);
  return shown;
};
