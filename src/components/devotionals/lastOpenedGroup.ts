import { useSyncExternalStore } from "react";
import { storedValue } from "@/lib/deviceStorage";

export const lastOpenedGroup = storedValue<string | null>({
  key: "devotionals.lastGroup",
  initial: null,
  restore: (saved) => saved,
  serialize: (id) => id ?? "",
});

export const useLastOpenedGroup = () => useSyncExternalStore(lastOpenedGroup.subscribe, lastOpenedGroup.get, lastOpenedGroup.get);
