import { styledName, type NameStyle } from "../../shared/names";
import { isPlainsMap } from "../../shared/plains";
import { isPlace, PLACE_TITLES } from "../../shared/world";
import { clock, lineText } from "./view";

/** "Garden", "Café"; a Plains map keeps its whole name ("The Plains 1"), as everywhere else. */
export const placeTag = (place: string | undefined) => {
  if (!place || !isPlace(place)) return "Elsewhere";
  return isPlainsMap(place) ? PLACE_TITLES[place] : PLACE_TITLES[place].replace(/^The /, "");
};

type Line = { at: number; name: string; text: string; here: boolean; place?: string; kind?: "join" | "leave" };

export const chatLineParts = (line: Line, { times, names, pending = false }: { times: boolean; names: NameStyle; pending?: boolean }) => ({
  time: times ? (pending ? "…" : clock(line.at)) : null,
  place: line.here ? null : placeTag(line.place),
  name: styledName(line.name, names),
  text: lineText(line),
});
