import { useLocalSearchParams } from "expo-router";
import { GuessDeckPage } from "@/components/games/GuessDeckPage";

/** One deck of Guess!'s word library and its words. */
export default function GuessDeckScreen() {
  const { deck } = useLocalSearchParams<{ deck: string }>();
  return <GuessDeckPage key={deck} id={deck ?? ""} />;
}
