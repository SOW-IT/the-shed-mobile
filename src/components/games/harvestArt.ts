import { Asset } from "expo-asset";
import { Image } from "react-native";

export const HARVEST_SHEET = require("../../../assets/games/harvest/produce.png") as number;
export const HARVEST_GARDEN = require("../../../assets/games/harvest/garden.jpg") as number;

export const prefetchHarvestArt = () => Promise.all([HARVEST_SHEET, HARVEST_GARDEN].map((source) => Image.prefetch(Asset.fromModule(source).uri)));
