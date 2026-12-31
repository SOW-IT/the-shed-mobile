export const nextFrame = (run: (at: number) => void) => requestAnimationFrame(run);
export const dropFrame = (id: number) => cancelAnimationFrame(id);
export const startFreshPace = () => {};
