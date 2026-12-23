// The World's heads-up display and menus, daylight in both themes. They live
// here rather than in src/world/palette.ts so the Games list, which loads at
// startup, can wear the same look without loading the World; the World's
// palette re-exports them. Lint allows colour literals in this file.

export const worldColours = {
  /** The 3D café table and its two woods, far apart in brightness. The same in both themes. */
  table3d: {
    square: "#CB9663",
    squareEdge: "#94623A",
    shadow: "#1E0F06",
    hover: "#FFF6DC",
    /** `lit`, `side` and `shade` are a side facing the light, across it, and away from it. */
    board: { top: "#B9814F", edge: "#D09A68", lit: "#A87244", side: "#7C4E2C", shade: "#653D20", hole: "#7C4E2C", floor: "#5E3A1F" },
    light: { top: "#FBE9C6", edge: "#FFF8E6", lit: "#F6DDAE", side: "#E0B679", shade: "#BC8A4E", hole: "#A97B45", floor: "#7E5730" },
    dark: { top: "#5B3522", edge: "#A87653", lit: "#75462E", side: "#45261A", shade: "#24120A", hole: "#1C0D07", floor: "#0B0503" },
    /** Stone in the café players' colours: clay for the first, slate for the second. */
    clay: { top: "#F2A07C", edge: "#FFD2BB", lit: "#E58A64", side: "#C9603A", shade: "#8F3E20", hole: "#8F3E20", floor: "#6B2C15" },
    slate: { top: "#3B6F64", edge: "#8CC0B2", lit: "#34655B", side: "#1D4A41", shade: "#0D2722", hole: "#0D2722", floor: "#071613" },
  },
  /** Chips and buttons over the garden: cream, forest and terracotta. */
  hud: {
    card: "#FFFEF8",
    cream: "#F5F3E3",
    forest: "#0F2523",
    primary: "#1D4A41",
    primarySoft: "#DCE8E0",
    accent: "#C9603A",
    accentSoft: "#F6E3D8",
    onAccent: "#FFFFFF",
    placeholder: "#7F8C85",
    chip: "rgba(29, 74, 65, 0.92)",
    chipRing: "#BCDCCD",
    nameBg: "rgba(255, 254, 248, 0.92)",
    npcBg: "#F6D365",
    scrim: "rgba(15, 37, 35, 0.35)",
  },
  /** The menus and panels: dark glass over the garden. */
  glass: {
    panel: "rgba(12, 30, 28, 0.84)",
    /** A panel on a phone, where nothing blurs what's behind it: solid, so labels under it don't show through. */
    panelSolid: "#0C1E1C",
    edge: "rgba(255, 255, 255, 0.16)",
    row: "rgba(255, 255, 255, 0.07)",
    rowPressed: "rgba(255, 255, 255, 0.16)",
    here: "rgba(201, 96, 58, 0.34)",
    text: "#F5F3E3",
    muted: "rgba(245, 243, 227, 0.68)",
    error: "#FFB4A6",
    scrim: "rgba(6, 16, 15, 0.32)",
    scrimDeep: "rgba(6, 16, 15, 0.55)",
  },
  gold: { light: "#F6D365", text: "#B07A10" },
  /** The garden's sky and lawn, behind the Games list outside the World. */
  sky: "#CDE9EC",
  lawn: "#80C68B",
  stripe: "#93D18B",
  /** Crossing's own few, over that lawn: its score bar's ink, its pills, and its Go back button (a ride-on mower's red). */
  crossing: {
    ink: "#1F3A33",
    pill: "rgba(15, 37, 35, 0.72)",
    pillText: "#F5F3E3",
    warn: "#C9603A",
    coin: "#F6C744",
    goBack: { bg: "#B8402F", text: "#FFFEF8", onDark: true },
  },
  /** Snakes' own few: its score bar's ink and its Go back button (the garden snake's teal). */
  snakes: {
    ink: "#1F3A33",
    goBack: { bg: "#2C7C8A", text: "#FFFEF8", onDark: true },
  },
  doubles: {
    ink: "#1F3A33",
    goBack: { bg: "#8A5A3A", text: "#FFFEF8", onDark: true },
    frame: "#9A6B4A",
    frameLip: "#6E462C",
    bed: "#7A4E31",
    slot: "#8C5E3E",
    slotEdge: "#6A4329",
    tiles: [
      { value: 2, bg: "#FFFEF8", lip: "#D8D2BE", text: "#1F3A33" },
      { value: 4, bg: "#DCE8E0", lip: "#B4C9BC", text: "#1F3A33" },
      { value: 8, bg: "#A8D58C", lip: "#84B46A", text: "#1F3A33" },
      { value: 16, bg: "#6DB46A", lip: "#4E8F57", text: "#FFFEF8" },
      { value: 32, bg: "#3B9FB0", lip: "#2C7C8A", text: "#FFFEF8" },
      { value: 64, bg: "#2C7C8A", lip: "#1F5E69", text: "#FFFEF8" },
      { value: 128, bg: "#F4A6B8", lip: "#D9849A", text: "#1F3A33" },
      { value: 256, bg: "#F08A6C", lip: "#C9684D", text: "#FFFEF8" },
      { value: 512, bg: "#C9603A", lip: "#9E4628", text: "#FFFEF8" },
      { value: 1024, bg: "#1D4A41", lip: "#0F2523", text: "#F6D365" },
      { value: 2048, bg: "#F6C744", lip: "#D99A2B", text: "#1F3A33" },
    ],
    beyond: { bg: "#0F2523", lip: "#06100F", text: "#F6D365" },
    shine: "rgba(255, 255, 255, 0.35)",
  },
  /** Stack's hay bales, the pallet under them, and its Go back button (the twine's brown). */
  stack: {
    ink: "#1F3A33",
    goBack: { bg: "#8A5A3A", text: "#FFFEF8", onDark: true },
    hay: "#E9C46A",
    hayLight: "#F4DC94",
    hayDark: "#C99A3B",
    twine: "#8A5A3A",
    pallet: "#9A6B4A",
    palletDark: "#6E462C",
    cloud: "#FFFEF8",
    perfect: "#FFFEF8",
    perfectBg: "rgba(29, 74, 65, 0.88)",
  },
  beat: {
    ink: "#FFFEF8",
    goBack: { bg: "#6B4BA8", text: "#FFFEF8", onDark: true },
    sky: "#1B2447",
    horizon: "#3B2F7A",
    lane: "rgba(18, 24, 54, 0.92)",
    laneAlt: "rgba(30, 38, 78, 0.92)",
    laneEdge: "rgba(255, 254, 248, 0.14)",
    line: "#FFFEF8",
    text: "#FFFEF8",
    muted: "#C5CCE6",
    panel: "#26315C",
    row: "#34416F",
    rowPressed: "#435287",
    perfect: "#F6D365",
    good: "#A8E6CF",
    miss: "#FFB3A7",
    lanes: ["#F6C744", "#F08A6C", "#5CC6D0", "#A8D58C"],
    lanesDark: ["#C4922A", "#B95B3F", "#35909A", "#74A358"],
  },
} as const;
