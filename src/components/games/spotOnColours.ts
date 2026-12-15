// Spot On's colours, the same in both themes: a deep night-blue for the
// turn, a scale from icy blue to warm orange, gold bands for the target, and
// a colour for each team. Kept beside the game, like Guess!'s.
export const spotOnColours = {
  play: "#1B2440",
  /** The clue-giver's secret screen: a different colour, so a glance says "don't look". */
  secret: "#3A1D5C",
  /** The pass screen, where the spot is still covered. */
  cover: "#0F5257",
  word: "#FFFFFF",
  hint: "rgba(255, 255, 255, 0.78)",
  faint: "rgba(255, 255, 255, 0.45)",
  chip: "rgba(0, 0, 0, 0.28)",
  card: "rgba(255, 255, 255, 0.08)",
  cold: "#46B3E6",
  warm: "#F4733D",
  /** The middle of the scale's bar, between cold and warm. */
  middle: "#B48CF0",
  coldTint: "rgba(70, 179, 230, 0.14)",
  warmTint: "rgba(244, 115, 61, 0.14)",
  /** The target's bands, 2, 3 and 4 points. */
  band2: "#FFE7A3",
  band3: "#FFC64A",
  band4: "#FF9500",
  onBand: "#3A2600",
  needle: "#FFFFFF",
  /** The needle's dark edge, so it shows on the palest band. */
  needleShade: "rgba(0, 0, 0, 0.45)",
  /** The dial's ring, its hub, and its face inside the rim. */
  bezel: "#0B1022",
  face: "#18214A",
  /** The cover over the face while the spot is hidden. */
  lid: "#0E4A4F",
  /** The scale's words on their solid coloured boxes. */
  onEnd: "#10192E",
  /** Lock it in's edge, and its edge after an early let-go. */
  holdEdge: "rgba(255, 198, 74, 0.55)",
  early: "#FF8A65",
  bandEdge: "rgba(58, 38, 0, 0.35)",
  tick: "rgba(22, 30, 58, 0.42)",
  shadow: "#000000",
  got: "#23864B",
  miss: "#C8611E",
  button: "#FFC64A",
  onButton: "#2A1C00",
  teams: ["#3C7DF0", "#E5486A"],
  /** Each team's screen behind its own guess or call. */
  teamDark: ["#173C8F", "#4F1428"],
  /** Behind the scale on every screen, so its ends stay crisp on any colour. */
  backdrop: "rgba(6, 10, 26, 0.38)",
  /** A player's row on the setup, by team: a wash of its colour, for either theme. */
  teamTint: ["rgba(60, 125, 240, 0.10)", "rgba(229, 72, 106, 0.10)"],
  leaderTint: "rgba(255, 198, 74, 0.14)",
  pillEdge: "rgba(255, 255, 255, 0.24)",
  /** A right left-or-right call. */
  right: "#7BE495",
  onTeam: "#FFFFFF",
} as const;
