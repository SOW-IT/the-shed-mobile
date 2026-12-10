import { createContext, useContext } from "react";
import { useWindowDimensions } from "react-native";

/** `top` and `bottom`, when set, are where the panel starts and the room it leaves at the foot, in place of the ones the World passes. */
type Area = { width: number; height: number; top?: number; bottom?: number };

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
