/** How long the same words aren't said again: about as long as a toast shows. */
export const SAME_WORDS_MS = 3000;

/** `say`, but quiet when it was given the same words under SAME_WORDS_MS ago: five quick taps that all fail say so once. */
export const sayOnce = (say: (text: string) => void) => {
  let last: { text: string; at: number } | null = null;
  return (text: string, now: number) => {
    if (last && last.text === text && now - last.at < SAME_WORDS_MS) return;
    last = { text, at: now };
    say(text);
  };
};
