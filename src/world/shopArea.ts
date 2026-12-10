import { createContext, useContext } from "react";
import { useWindowDimensions } from "react-native";

type Area = { width: number; height: number };

/** The box a shop opened over the field is drawn in: the field's own when it is turned a quarter turn, not the window's. */
export const ShopArea = createContext<Area | null>(null);

export const useShopArea = (): Area => {
  const window = useWindowDimensions();
  const area = useContext(ShopArea);
  return area ?? { width: window.width, height: window.height };
};

/** Called once a trade or an equip in a shop over the field has gone through, so the field's room reads the profile again. */
export const ShopTraded = createContext<(() => void) | null>(null);

export const useShopTraded = () => useContext(ShopTraded);
