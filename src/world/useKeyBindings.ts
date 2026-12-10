import { useSyncExternalStore } from "react";
import { currentBindings, subscribeBindings } from "./keyBindings";

export const useKeyBindings = () => useSyncExternalStore(subscribeBindings, currentBindings, currentBindings);
