import { useCallback, useSyncExternalStore } from "react";
import { useReducedMotion } from "react-native-reanimated";
import { readStored, removeStored, storedValue, tryWriteStored } from "../lib/deviceStorage";
import { reduceMotionNow, subscribeReduceMotion } from "./reduceMotion";
import { NAME_STYLES, NAMES_SETTING_KEY, styledName, type NameStyle } from "../../shared/names";

const choice = <T extends string>(key: string, values: readonly T[], initial: T, save?: (key: string, value: string) => Promise<unknown>) => {
  const store = storedValue<T>({
    key,
    initial,
    restore: (saved) => (values.includes(saved as T) ? (saved as T) : null),
    serialize: (value) => value,
    save,
  });
  return { ...store, values, initial };
};

const OLD_NAME_KEYS = { players: "worldCardNames", chat: "worldChatNames" };

const namesFromOld = (players: string | null, chat: string | null): NameStyle | null => {
  if (NAME_STYLES.includes(players as NameStyle)) return players as NameStyle;
  if (chat === "initials") return "initials";
  if (chat === "first") return "short";
  return null;
};

const NAMES_KEY = NAMES_SETTING_KEY;

const namesChoice = () => {
  let saving = Promise.resolve(true);
  const save = (key: string, value: string) => (saving = saving.then(() => tryWriteStored(key, value)));
  const store = choice(NAMES_KEY, NAME_STYLES, "short", save);
  let checked = false;
  let picked = false;
  const set = (next: NameStyle) => {
    picked = true;
    store.set(next);
  };
  const carryOver = async () => {
    const [current, players, chat] = await Promise.all([readStored(NAMES_KEY), readStored(OLD_NAME_KEYS.players), readStored(OLD_NAME_KEYS.chat)]);
    const old = current === null && !picked ? namesFromOld(players, chat) : null;
    if (old) store.set(old);
    const saved = await saving;
    if (saved && (players !== null || chat !== null)) await Promise.all([removeStored(OLD_NAME_KEYS.players), removeStored(OLD_NAME_KEYS.chat)]);
  };
  const subscribe = (listener: () => void) => {
    if (!checked) {
      checked = true;
      void carryOver();
    }
    return store.subscribe(listener);
  };
  return { ...store, set, subscribe };
};

export const WORLD_SETTINGS = {
  chatTimes: choice("worldChatTimes", ["off", "on"] as const, "off"),
  pingMs: choice("worldPingMs", ["off", "on"] as const, "off"),
  motion: choice("worldMotion", ["auto", "full", "saver"] as const, "auto"),
  nameTags: choice("worldNameTags", ["all", "near"] as const, "all"),
  names: namesChoice(),
  // "auto": the bigger two-row hand, except on a short screen (an iPhone SE), where it's one row.
  mahjongRows: choice("worldMahjongRows", ["auto", "one", "two"] as const, "auto"),
  mahjongLabels: choice("worldMahjongLabels", ["on", "off"] as const, "off"),
  // "on" (the default since 3 Dec 2026): the table is always on its side (the phone turns, or the table is drawn turned for you to turn
  // it); "off" follows the phone. Only a value someone picked is stored, so whoever turned it off keeps it off.
  mahjongLandscape: choice("worldMahjongLandscape", ["off", "on"] as const, "on"),
  // Which way A's and C's discards face: "me" (the default since 3 Dec 2026), upright for you to read, or "owner", turned to their seats.
  mahjongSideTiles: choice("worldMahjongSideTiles", ["me", "owner"] as const, "me"),
  plainsMinimap: choice("worldPlainsMinimap", ["big", "small"] as const, "big"),
  plainsAutoLock: choice("worldPlainsAutoLock", ["on", "off"] as const, "on"),
  plainsCaveLight: choice("worldPlainsCaveLight", ["normal", "bright"] as const, "normal"),
  // The Mountains 3's lighting, to compare on one phone. Only the staging app offers it or listens to it.
  plainsLight: choice("worldPlainsLight", ["on", "off"] as const, "on"),
  // A faint ring round your own fighter at your class's basic attack reach: on for everyone unless turned off (Daniel, 20 Dec 2026).
  plainsReach: choice("worldPlainsReach", ["on", "off"] as const, "on"),
};

/** Screens shorter than this get the one-row hand unless the player picks two. */
const SHORT_SCREEN = 700;

export const handInTwoRows = (rows: WorldSettingValue<"mahjongRows">, screenHeight: number) => rows === "two" || (rows === "auto" && screenHeight >= SHORT_SCREEN);

export type WorldSettingKey = keyof typeof WORLD_SETTINGS;
export type WorldSettingValue<K extends WorldSettingKey> = (typeof WORLD_SETTINGS)[K]["values"][number];

export const useWorldSetting = <K extends WorldSettingKey>(key: K) => {
  const store = WORLD_SETTINGS[key];
  const value = useSyncExternalStore(store.subscribe, store.get, store.get) as WorldSettingValue<K>;
  return [value, store.set as (next: WorldSettingValue<K>) => void] as const;
};

export const saverOn = (motion: WorldSettingValue<"motion">, systemReduce: boolean) =>
  motion === "saver" || (motion === "auto" && systemReduce);

export const useBatterySaver = () => {
  const [motion] = useWorldSetting("motion");
  const atStart = useReducedMotion();
  const live = useSyncExternalStore(subscribeReduceMotion, reduceMotionNow, reduceMotionNow);
  return saverOn(motion, live ?? atStart);
};

export const useWorldName = () => {
  const [style] = useWorldSetting("names");
  return useCallback((name: string) => styledName(name, style), [style]);
};

const NEAR_TAG_RADIUS = 5;

export const tagShown = ({
  mode,
  me,
  distance,
  speaking,
}: {
  mode: WorldSettingValue<"nameTags">;
  me: boolean;
  distance: number | null;
  speaking: boolean;
}) => mode === "all" || me || speaking || (distance !== null && distance <= NEAR_TAG_RADIUS);
