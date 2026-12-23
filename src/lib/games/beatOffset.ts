import { useSyncExternalStore } from "react";
import { clampOffset, parseOffset } from "./beatTiming";
import { persisted } from "./persisted";

const offset = persisted<number>("games.beat.offsetMs", parseOffset, 0, String);

export const useBeatOffset = (): number => useSyncExternalStore(offset.subscribe, offset.get, offset.get);

export const keepBeatOffset = (ms: number): Promise<boolean> => offset.commit(() => clampOffset(ms));

export const saveBeatOffset = (ms: number): Promise<void> => offset.update(() => clampOffset(ms));
