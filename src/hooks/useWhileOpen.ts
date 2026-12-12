import { useCallback, useEffect, useRef } from "react";

/**
 * For a sheet that closes itself once its save is done. On a slow connection
 * someone can go back and open the sheet again for something else before the
 * first save answers, and that answer must not close what they're typing in
 * now. Call the result when a save starts: it wraps a callback so that it
 * runs only while the sheet is still open for the same thing. `opening` is
 * what the sheet is open for, and changes when it closes.
 */
export const useWhileOpen = (opening: unknown) => {
  const current = useRef({});
  useEffect(
    () => () => {
      current.current = {};
    },
    [opening]
  );
  return useCallback(() => {
    const started = current.current;
    return <Args extends unknown[]>(then: (...args: Args) => void) =>
      (...args: Args) => {
        if (current.current === started) then(...args);
      };
  }, []);
};
