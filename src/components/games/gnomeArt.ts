import { Asset } from "expo-asset";
import { Image, Platform } from "react-native";

export const GNOME_SHEET = require("../../../assets/images/arcade/gnome-sheet.png") as number;
export const GNOME_GARDEN = require("../../../assets/images/arcade/gnome-garden.jpg") as number;

export const prefetchGnomeArt = () =>
  Platform.OS === "web" ? Promise.all([GNOME_SHEET, GNOME_GARDEN].map((source) => Image.prefetch(Asset.fromModule(source).uri))) : Promise.resolve([]);
