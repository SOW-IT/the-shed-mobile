const FRAME = 1 / 60;

export const evenFall = (pull: number, dt: number, frame = FRAME) => (pull * (frame - dt)) / 2;
