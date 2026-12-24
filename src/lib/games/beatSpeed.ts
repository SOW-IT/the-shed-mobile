import { useSyncExternalStore } from "react";
import { clampSpeed, parseSpeed } from "./beatRoad";
import { BEAT } from "./beatTuning";
import { persisted } from "./persisted";

const speed = persisted<number>("games.beat.speed", parseSpeed, 1, String);

export const useBeatSpeed = (): number => useSyncExternalStore(speed.subscribe, speed.get, speed.get);

export const stepBeatSpeed = (steps: number): Promise<void> => speed.update((now) => clampSpeed(now + steps * BEAT.speedStep));

export const resetBeatSpeed = (): Promise<void> => speed.update(() => 1);
