import { fixedColours } from "../../theme";

const { page } = fixedColours.games.hop;

/** Hop's sky by stage. Morning opens on the thin blue above the dawn valley. */
export const HOP_SKY = { ...page, morning: { ...page.morning, paper: page.clouds.grid } };
