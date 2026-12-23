/** One place on a loop: moved by `x` and `y`, turned by `turn` degrees, drawn `wide` times its width. */
export type LoopStep = { x?: number; y?: number; turn?: number; wide?: number };

/** `count` even steps round a loop, the last being the first again. */
export const loopSteps = (count: number, at: (share: number) => LoopStep): readonly LoopStep[] => Array.from({ length: count + 1 }, (_, i) => at(i / count));

/** Where a loop is, `share` of the way round: straight from one step to the next, as the native driver goes. */
export const loopAt = (steps: readonly LoopStep[], share: number): LoopStep => {
  const along = share * (steps.length - 1);
  const from = Math.min(Math.floor(along), steps.length - 2);
  const [a, b] = [steps[from], steps[from + 1]];
  const mix = (one = 0, other = 0) => one + (other - one) * (along - from);
  return { x: mix(a.x, b.x), y: mix(a.y, b.y), turn: mix(a.turn, b.turn), wide: mix(a.wide ?? 1, b.wide ?? 1) };
};
