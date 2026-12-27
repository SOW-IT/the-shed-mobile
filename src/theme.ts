import { Platform, TextStyle, useColorScheme, ViewStyle } from "react-native";

export const USE_NATIVE_DRIVER = Platform.OS !== "web";

const OVERLAY_OUT = 100;

export const durations = {
  overlayIn: 130,
  overlayOut: OVERLAY_OUT,
  sheetHandoff: OVERLAY_OUT + 80,
  screen: 220,
  fadeIn: 190,
} as const;

export const BOTTOM_TAB_HEIGHT = 50;

export const WIDE_SCREEN_MIN_WIDTH = 700;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  xxxl: 36,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 18,
  xl: 24,
  full: 999,
} as const;

export const fonts = {
  display: "FamiljenGrotesk-Bold",
  displaySemi: "FamiljenGrotesk-SemiBold",
} as const;

export const typography = {
  largeTitle: { fontFamily: fonts.display, fontSize: 32, lineHeight: 37, letterSpacing: -0.6 } as TextStyle,
  title: { fontFamily: fonts.display, fontSize: 22, lineHeight: 27, letterSpacing: -0.3 } as TextStyle,
  section: { fontFamily: fonts.display, fontSize: 18, lineHeight: 23, letterSpacing: -0.2 } as TextStyle,
  headline: { fontFamily: fonts.displaySemi, fontSize: 16.5, lineHeight: 21, letterSpacing: -0.1 } as TextStyle,
  body: { fontSize: 15, letterSpacing: -0.15, lineHeight: 21 } as TextStyle,
  caption: { fontSize: 13, letterSpacing: -0.05, lineHeight: 18 } as TextStyle,
  label: { fontSize: 13, fontWeight: "600", letterSpacing: -0.05 } as TextStyle,
  amount: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32, letterSpacing: -0.6 } as TextStyle,
} as const;

export interface AppTheme {
  dark: boolean;
  background: string;
  card: string;
  text: string;
  muted: string;
  faint: string;
  border: string;
  separator: string;
  inputBackground: string;
  primary: string;
  onPrimary: string;
  primarySoft: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  success: string;
  successSoft: string;
  danger: string;
  dangerSoft: string;
  dangerStrong: string;
  dangerStrongEdge: string;
  onDanger: string;
  warning: string;
  warningSoft: string;
  ghost: string;
  ghostText: string;
  overlay: string;
  /** The shade at a scrolled edge of a grid. */
  edgeShade: string;
  chip: Record<"PAID" | "DECLINED" | "default", { bg: string; fg: string }>;
  errorBackground: string;
  errorText: string;
  surfaceEdge: ViewStyle;
  shadowFloat: ViewStyle;
  devoCalendar: {
    neutral: { bg: string; text: string; subtext: string; border: string };
    zero: { bg: string; text: string; subtext: string; border: string };
    low: { bg: string; text: string; subtext: string; border: string };
    mid: { bg: string; text: string; subtext: string; border: string };
    high: { bg: string; text: string; subtext: string; border: string };
    full: { bg: string; text: string; subtext: string; border: string; glow: string };
  };
}

const hexToRgba = (hex: string, alpha: number): string => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

const shadowStyle = (
  color: string,
  opacity: number,
  radius: number,
  offsetY: number,
  elevation: number
): ViewStyle =>
  Platform.OS === "web"
    ? { boxShadow: `0px ${offsetY}px ${radius}px ${hexToRgba(color, opacity)}` }
    : {
        shadowColor: color,
        shadowOpacity: opacity,
        shadowRadius: radius,
        shadowOffset: { width: 0, height: offsetY },
        elevation,
      };

const lightShadowFloat = shadowStyle("#0F2523", 0.14, 24, 10, 8);
const darkShadowFloat = shadowStyle("#000000", 0.45, 24, 10, 8);

const light: AppTheme = {
  dark: false,
  background: "#F5F3E3",
  card: "#FFFEF8",
  text: "#0F2523",
  muted: "#56665E",
  faint: "#87938B",
  border: "#DCD9C4",
  separator: "#ECE9D8",
  inputBackground: "#F3F1E3",
  primary: "#1D4A41",
  onPrimary: "#F5F3E3",
  primarySoft: "#DCE8E0",
  accent: "#C9603A",
  accentSoft: "#F6E3D8",
  onAccent: "#FFFFFF",
  success: "#356B48",
  successSoft: "#DDEED6",
  danger: "#B03E37",
  dangerSoft: "#F5DED8",
  dangerStrong: "#B3261E",
  dangerStrongEdge: "#7A1712",
  onDanger: "#FFFFFF",
  warning: "#7F5612",
  warningSoft: "#F2E2B4",
  ghost: "#EAE8D8",
  ghostText: "#0F2523",
  overlay: "rgba(15, 37, 35, 0.45)",
  edgeShade: "rgba(15, 37, 35, 0.14)",
  chip: {
    PAID: { bg: "#E2F1DA", fg: "#2C5239" },
    DECLINED: { bg: "#F6DFD9", fg: "#9C3A23" },
    default: { bg: "#F6E8CD", fg: "#8A5E1A" },
  },
  errorBackground: "#F5DED8",
  errorText: "#7C3015",
  surfaceEdge: { borderWidth: 1, borderColor: "#E4E1CD" },
  shadowFloat: lightShadowFloat,
  devoCalendar: {
    neutral: { bg: "#F3F1E3", text: "#56665E", subtext: "#87938B", border: "#DCD9C4" },
    zero: { bg: "#F8D8D2", text: "#7B1F19", subtext: "#982B23", border: "#E9A99E" },
    low: { bg: "#F9E2CC", text: "#7A3610", subtext: "#964618", border: "#E9BC94" },
    mid: { bg: "#F5ECC2", text: "#5F4907", subtext: "#785D0E", border: "#DFCE82" },
    high: { bg: "#D9EED4", text: "#1B522D", subtext: "#2A6B3E", border: "#A8D5A0" },
    full: {
      bg: "#267346",
      text: "#FFFFFF",
      subtext: "#E4F7EA",
      border: "#1A5733",
      glow: "rgba(38, 115, 70, 0.28)",
    },
  },
};

const dark: AppTheme = {
  dark: true,
  background: "#0B1D1B",
  card: "#132A27",
  text: "#F5F3E3",
  muted: "#A6BAAF",
  // 4.5:1 on a card, as secondary text needs (it was 3.9).
  faint: "#809689",
  border: "#2A4842",
  separator: "#1F3A35",
  inputBackground: "#0F2421",
  primary: "#BCDCCD",
  onPrimary: "#0B1D1B",
  primarySoft: "#1F3E37",
  accent: "#E5AD66",
  accentSoft: "#3C3122",
  onAccent: "#0B1D1B",
  success: "#6FA983",
  successSoft: "#1E4634",
  danger: "#E08A63",
  dangerSoft: "#46251B",
  dangerStrong: "#8C1D18",
  dangerStrongEdge: "#E5574B",
  onDanger: "#FFF4F1",
  warning: "#E5AD66",
  warningSoft: "#4A3A1C",
  ghost: "#21403A",
  ghostText: "#F5F3E3",
  overlay: "rgba(0, 0, 0, 0.6)",
  edgeShade: "rgba(0, 0, 0, 0.5)",
  chip: {
    PAID: { bg: "#1E4634", fg: "#DDF0DC" },
    DECLINED: { bg: "#52281A", fg: "#F2D4C6" },
    default: { bg: "#4A3A1C", fg: "#F0DDB6" },
  },
  errorBackground: "#52281A",
  errorText: "#F2D4C6",
  surfaceEdge: { borderWidth: 1, borderColor: "#1F3A35" },
  shadowFloat: darkShadowFloat,
  devoCalendar: {
    neutral: { bg: "#19332F", text: "#A6BAAF", subtext: "#809689", border: "#2A4842" },
    zero: { bg: "#4F221D", text: "#FFD7D0", subtext: "#F5ADA2", border: "#803B33" },
    low: { bg: "#522F1B", text: "#FFE1C4", subtext: "#F4BD8E", border: "#854F2D" },
    mid: { bg: "#4A3F19", text: "#FAF0B8", subtext: "#E6D27B", border: "#7D6B2A" },
    high: { bg: "#1D4933", text: "#D9F5E1", subtext: "#A4DEB7", border: "#347553" },
    full: {
      bg: "#2E8555",
      text: "#FFFFFF",
      subtext: "#E4F7EA",
      border: "#6FD199",
      glow: "rgba(111, 209, 153, 0.34)",
    },
  },
};

// Colours that are the same in both themes. Lint keeps colour literals in
// this file, so a colour that does change with the theme goes in AppTheme.
export const fixedColours = {
  /** Text and icons on a saturated fill: a badge, a tag, a filled action. */
  onColour: "#ffffff",
  shadow: "#000000",
  /** Behind the nav drawer, faded in with its own opacity. */
  backdrop: "#000000",
  /** The unread-messages badge, white with a grey edge. */
  messageBadge: { bg: "#ffffff", border: "#cccccc", text: "#333333" },
  /** Scanners need dark modules on a light ground, whatever the theme. */
  qr: { light: "#ffffff", dark: "#000000" },
  spotifyGreen: "#1DB954",
  /** The offline games draw their own scenes, the same in both themes. */
  games: {
    cafe: {
      light: {
        sheet: "#FBF7EC",
        sheetEdge: "#DFD4BC",
        shadow: "rgba(15, 37, 35, 0.24)",
        scrim: "rgba(15, 37, 35, 0.35)",
        handle: "#D7CCB3",
        text: "#0F2523",
        muted: "#5C6B63",
        faint: "#8C826E",
        secs: "#6B6558",
        tile: "#F3EBDA",
        tileEdge: "#E4D7BC",
        tilePressed: "#EADFC8",
        decline: "#EAE4D3",
        declineText: "#4D5E56",
        pill: "#EFE7D5",
        pillText: "#5C6B63",
        close: "#ECE4D1",
        activeBg: "#F4E9D7",
        activeEdge: "rgba(201, 96, 58, 0.32)",
        secPill: "#F4E6D4",
        secPillText: "#A84D2C",
        lowTime: "#E8962E",
        track: "#E8DFCA",
        scoreBg: "rgba(15, 37, 35, 0.08)",
        endCard: "#F4EDE0",
        endEdge: "#E2D6BE",
        endWin: "#FDF4D7",
        endWinEdge: "#E7CF86",
        primary: "#C9603A",
        onPrimary: "#FFFFFF",
        secondary: "#E7DFCE",
        onSecondary: "#0F2523",
        avatarEdge: "#E2D7BE",
        avatarBg: "#F5F3E3",
        rim: "#9A6B4A",
        wood: "#C2905A",
        woodTop: "#D6AA76",
        hole: "#F3EBD8",
        holeShadow: "#9A6B4A",
        tttBoard: "#EBDDC0",
        tttTile: "#FBF7EC",
        tttTileEdge: "#DFCFAF",
        tttWin: "#FDF0BE",
        linen: "#FBF6E8",
        emptyEdge: "rgba(138, 90, 58, 0.22)",
        peg: "#6E462C",
        glint: "#E9C79B",
        fiveWood: "#DCB880",
        fiveWoodTop: "#E6C999",
        fiveGrid: "rgba(42, 32, 26, 0.44)",
        win: "#F6D365",
        crest: "#8A5E1A",
        last: "#FFFEF8",
        pressed: "rgba(15, 37, 35, 0.06)",
        a: { fill: "#C9603A", shade: "#9C4323", hi: "#ED9675", mark: "rgba(255, 254, 248, 0.78)", box: "#F6DFD2", turn: "#C9603A", tint: "#FCE8DC", onTint: "#9C4323", glow: "#FF6A2B" },
        b: { fill: "#1D4A41", shade: "#12322B", hi: "#4D887C", mark: "rgba(220, 232, 224, 0.86)", box: "#D7E8DF", turn: "#1D4A41", tint: "#DCEFE6", onTint: "#1D4A41", glow: "#1FB089" },
      },
      dark: {
        sheet: "#142622",
        sheetEdge: "#2B4740",
        shadow: "rgba(0, 0, 0, 0.45)",
        scrim: "rgba(6, 16, 15, 0.48)",
        handle: "#2D4A43",
        text: "#F5F3E3",
        muted: "#9FB5AC",
        faint: "#8FA69C",
        secs: "#A6BAAF",
        tile: "#1C332D",
        tileEdge: "#2B4740",
        tilePressed: "#24403A",
        decline: "#1F3832",
        declineText: "#C9D6CF",
        pill: "#1F3832",
        pillText: "#9FB5AC",
        close: "#1F3832",
        activeBg: "#1F3630",
        activeEdge: "rgba(224, 113, 79, 0.42)",
        secPill: "#3A2A20",
        secPillText: "#F09474",
        lowTime: "#F5A947",
        track: "#223B35",
        scoreBg: "rgba(245, 243, 227, 0.1)",
        endCard: "#1A2F2A",
        endEdge: "#2B4740",
        endWin: "#2E2A1A",
        endWinEdge: "#7A6630",
        primary: "#C9603A",
        onPrimary: "#FFFFFF",
        secondary: "#24403A",
        onSecondary: "#F5F3E3",
        avatarEdge: "#34534B",
        avatarBg: "#DCE8E0",
        rim: "#7B563A",
        wood: "#3E2C1E",
        woodTop: "#563E2C",
        hole: "#261B12",
        holeShadow: "#130D09",
        tttBoard: "#4A3626",
        tttTile: "#2A201A",
        tttTileEdge: "#3A2A20",
        tttWin: "#4A3F1C",
        linen: "#2A201A",
        emptyEdge: "rgba(233, 199, 155, 0.2)",
        peg: "#E9C79B",
        glint: "#FFFEF8",
        fiveWood: "#4A3626",
        fiveWoodTop: "#563E2C",
        fiveGrid: "rgba(233, 199, 155, 0.4)",
        win: "#F6D365",
        crest: "#8A5E1A",
        last: "#FFFEF8",
        pressed: "rgba(245, 243, 227, 0.06)",
        a: { fill: "#E0714F", shade: "#B44B2B", hi: "#F7A68A", mark: "rgba(255, 254, 248, 0.78)", box: "rgba(224, 113, 79, 0.28)", turn: "#F09474", tint: "#40251A", onTint: "#F7A68A", glow: "#FF8A5C" },
        b: { fill: "#8BC9BE", shade: "#5D9E93", hi: "#D2F2EC", mark: "rgba(12, 30, 28, 0.65)", box: "rgba(139, 201, 190, 0.24)", turn: "#8BC9BE", tint: "#123F36", onTint: "#A9DED4", glow: "#5FE0C6" },
      },
    },
    text: "#ffffff",
    scrim: "rgba(8, 14, 20, 0.62)",
    panel: "rgba(8, 14, 20, 0.82)",
    card: "#121A23",
    cardEdge: "#2E3A48",
    button: { bg: "#BCDCCD", text: "#0B1D1B", onDark: false },
    buttonGhost: { bg: "#2E3A48", text: "#ffffff", onDark: true },
    /** A character's face while its drawing loads. */
    loadingFace: "rgba(255, 255, 255, 0.18)",
    letterbox: "#000000",
    coin: { face: "#F8D25C", rim: "#B8860B", mark: "#9A6B08", text: "#F6D365", chip: "rgba(248, 210, 92, 0.16)" },
    /** The podium over a leaderboard: gold, silver and bronze steps, the same in both themes. */
    podium: {
      steps: ["#F6D365", "#D5DBE0", "#E3A877"],
      edges: ["#C99A1C", "#9AA4AD", "#B06E3C"],
      number: "#0F2523",
      spark: "#F6B93B",
      shadow: "rgba(15, 37, 35, 0.22)",
      face: "#DCE8E0",
      faceText: "#1D4A41",
    },
    shooter: {
      sky: "#0E1B3D",
      star: "#C9D6FF",
      plane: "#F5F3E3",
      wing: "#BCDCCD",
      core: "#FF4D6D",
      shot: "#9BF6FF",
      enemy: "#E08A63",
      enemyFast: "#F5D042",
      enemyBig: "#C9603A",
      enemyGiant: "#9B3D78",
      enemyGiantRim: "#5E1F47",
      enemyEye: "#2B1B3F",
      bullet: "#FF5C8A",
      bulletCore: "#ffffff",
      /** The game-over card's Go back button: night sky and laser blue. */
      goBack: { bg: "#22346B", text: "#9BF6FF", onDark: true },
    },
    runner: {
      sky: "#2B1B3F",
      moon: "#F6E3D8",
      hill: "#3F2A55",
      ground: "#1E1430",
      groundLine: "#E5AD66",
      rock: "#8C6BA8",
      rockEdge: "#5B3A7A",
      beam: "#F2B84B",
      beamEdge: "#B07A1C",
      bar: "#F0782E",
      barEdge: "#8A3A0C",
      barStripe: "#2B1B3F",
      tall: "#A487BE",
      log: "#7A5532",
      logEdge: "#4E351F",
      vine: "#3E6B3A",
      leaf: "#6FA05A",
      cloak: "#FF6F59",
      cloakDark: "#D9503F",
      trim: "#FFF1E6",
      rim: "#FFE2D6",
      face: "#1A0F2E",
      eyes: "#9BF6FF",
      /** The game-over card's Go back button: the hills and a gold beam. */
      goBack: { bg: "#3F2A55", text: "#F2B84B", onDark: true },
    },
    flappy: {
      cloud: "#EAF7F6",
      /** The pipes go from green through burnt orange to purple as a run gets on. */
      pipe: "#4E9A5E",
      pipeSunset: "#C8581C",
      pipeNight: "#9A6FD6",
      pipeShadow: "#123020",
      ground: "#D9C38C",
      groundSunset: "#C9925E",
      groundNight: "#3B3326",
      grass: "#7FA650",
      grassSunset: "#7E8A44",
      grassNight: "#34522F",
      bird: "#F2B84B",
      wing: "#E5AD66",
      beak: "#C9603A",
      eye: "#0F2523",
      eyeWhite: "#ffffff",
      /** The game-over card's Go back button: a pipe. */
      goBack: { bg: "#3D7A48", text: "#ffffff", onDark: true },
    },
    glider: {
      /** The sky through the day, from sunrise (0) to nightfall (1). */
      sky: [
        [0, "#F4C7A8"],
        [0.14, "#97D1E4"],
        [0.6, "#97D1E4"],
        [0.78, "#F1C36E"],
        [0.91, "#E57A5E"],
        [1, "#232B4A"],
      ],
      sun: "#FFE9A8",
      sunset: "#FF8F5A",
      star: "#FFF6DE",
      farHill: "#5E8F86",
      nearHill: "#3F7468",
      ground: "#2F6B57",
      grass: "#8CCB72",
      /** Curated Tiny Wings-inspired island palettes (never repeated; Day 13+ proceeds procedurally). */
      palettes: [
        { farHill: "#5E8F86", nearHill: "#3F7468", ground: "#2F6B57", grass: "#8CCB72" },
        { farHill: "#D4856A", nearHill: "#B8624B", ground: "#943E32", grass: "#FFB35C" },
        { farHill: "#8C78B8", nearHill: "#6E589E", ground: "#4C387A", grass: "#B6A4F2" },
        { farHill: "#4B97A8", nearHill: "#2E7B8F", ground: "#1A5B70", grass: "#64DBD2" },
        { farHill: "#C99F53", nearHill: "#AD7E34", ground: "#87581D", grass: "#F5D25B" },
        { farHill: "#B8678C", nearHill: "#99486E", ground: "#752B51", grass: "#F28EC0" },
        { farHill: "#6BA37A", nearHill: "#4B855C", ground: "#2F6642", grass: "#B7E86B" },
        { farHill: "#D9758B", nearHill: "#BF526B", ground: "#96324B", grass: "#FFA3B8" },
        { farHill: "#5A80B8", nearHill: "#3D629C", ground: "#254478", grass: "#7EC2FF" },
        { farHill: "#C97D4B", nearHill: "#AD5E31", ground: "#853E1B", grass: "#FFBA6E" },
        { farHill: "#5AA69A", nearHill: "#3A877B", ground: "#21635A", grass: "#87F0D6" },
        { farHill: "#B35E5E", nearHill: "#944040", ground: "#6E262A", grass: "#FF8A75" },
      ],
      cloud: "rgba(255, 252, 245, 0.86)",
      cloudShade: "rgba(220, 232, 242, 0.55)",
      fever: "#FFD147",
      feverGlow: "rgba(255, 209, 71, 0.42)",
      // Dark enough for the white 12pt label (5.0:1).
      feverPillBg: "#B45309",
      doubleFever: "#C084FC",
      doubleFeverGlow: "rgba(168, 85, 247, 0.50)",
      doubleFeverPillBg: "#7C3AED",
      feverPipEmpty: "rgba(255, 255, 255, 0.35)",
      cloudText: "#E8F7FF",
      night: "#0C1230",
      ink: "#14303A",
      bird: "#2A8E86",
      belly: "#F4EAD2",
      wing: "#1C655F",
      beak: "#F2A541",
      cheek: "#F28C7A",
      scarf: "#BCDCCD",
      eye: "#0F2523",
      eyeWhite: "#ffffff",
      pole: "#F4EAD2",
      flag: "#FF6F59",
      track: "rgba(8, 14, 20, 0.35)",
      trackNight: "rgba(255, 255, 255, 0.22)",
      trackFill: "#FFE9A8",
      perfect: "#FFE9A8",
      rough: "#FFB4A3",
      label: "#ffffff",
      shadow: "rgba(0, 0, 0, 0.4)",
      /** The game-over card's Go back button: the bird's wing and belly. */
      goBack: { bg: "#1C655F", text: "#F4EAD2", onDark: true },
    },
    /** Hop's sketchbook page: a wash that turns from morning to a chalk night as you climb. */
    hop: {
      page: {
        morning: { paper: "#F5F3E3", grid: "#E2DECB", margin: "#D9826A", ink: "#2B2A26", mark: "#8C7B63", sketch: "#B9B29C" },
        clouds: { paper: "#D7EAF2", grid: "#BDD8E4", margin: "#D9826A", ink: "#22313A", mark: "#5E7C8C", sketch: "#FFFFFF" },
        dusk: { paper: "#F2CBA4", grid: "#E3B38A", margin: "#B85A3E", ink: "#3A2418", mark: "#8E5A3A", sketch: "#FBE3C4" },
        night: { paper: "#1D2742", grid: "#33405F", margin: "#C9715A", ink: "#F3EFE0", mark: "#C8CCDD", sketch: "#F3EFE0" },
        /** Past 10,000: a deep teal page with chalk aurora ribbons. */
        aurora: { paper: "#0F2B33", grid: "#21454C", margin: "#D98A6E", ink: "#EAF6EE", mark: "#A8D5C6", sketch: "#E6F4EC" },
      },
      /** The aurora's two chalk ribbons. */
      auroraRibbons: ["#7FDDB5", "#B79BEA"],
      /** Outside the board: the same wash, darker, so it can't pass for page. */
      outside: "#000000",
      outsideShare: 0.12,
      normal: "#8DBF8B",
      /**
       * Moving platforms, and their tracks, by speed: slow blue, then violet,
       * then a fast red-orange. Mid tones with the inked edge, so each reads
       * on every page, night and aurora too.
       */
      moving: "#7D9CC4",
      movingMid: "#A47FCB",
      movingFast: "#E0674A",
      track: "#7D9CC4",
      breakable: "#B98A5E",
      crack: "#5B3B22",
      oneBounce: "#EDEBDF",
      spring: "#C9CED6",
      springBase: "#7A8592",
      outline: "#2B2A26",
      best: "#C2473A",
      bestBadge: "#FFF4D6",
      /** Original, the Doodle Hopper. */
      hopper: "#9CC59A",
      hopperBelly: "#D7E9C9",
      hopperInk: "#25352A",
      eyeWhite: "#FFFFFF",
      pupil: "#25352A",
      propeller: "#F2B84B",
      propellerCap: "#D9503F",
      jetpack: "#8A97A6",
      jetpackStrap: "#4B5563",
      flame: "#FF8F3A",
      flameCore: "#FFE08A",
      sparkle: "#FFE08A",
      /** The game-over card's Go back button: a sage platform with an inked edge. */
      goBack: { bg: "#3F6B4A", text: "#F5F3E3", onDark: true },
    },
    /** Garden Dash: the World's garden. Its scene's own colours are the World's (src/world/palette.ts). */
    chase: {
      /** The run's sky, behind the board on a wide screen. */
      sky: "#CDE9EC",
      /** The score bar's text, on that sky: the Garden's ink. */
      ink: "#1F3A33",
      /** The coins and warning pills over the board. */
      pill: "rgba(15, 37, 35, 0.72)",
      pillText: "#F5F3E3",
      warn: "#C9603A",
      coin: "#F6C744",
      /** The turn cue over the board: cream, and the turn zone's yellow at the clean moment. */
      cue: "#FFFEF8",
      cueClean: "#F6D365",
      cueInk: "#1D4A41",
      /** A clean turn's flash over the board. */
      flash: "#FFF6CF",
      /** The turn zone's colours on the start card's how-to, warm to the perfect green. */
      zone: ["#F7E7A6", "#F2C14E", "#7CC46A"],
      /** The game-over card's Go back button: a hedge with the Garden's cream. */
      goBack: { bg: "#1D4A41", text: "#F5F3E3", onDark: true },
    },
    /** Slicer: the World's garden sky. Its board's own colours are the World's (src/world/palette.ts). */
    slicer: {
      /** Behind the board on a wide screen, and the board's sky. */
      sky: "#CDE9EC",
      /** The score bar's text, on that sky: the Garden's ink. */
      ink: "#1F3A33",
      /** The game-over card's Go back button: a ripe tomato with the Garden's cream. */
      goBack: { bg: "#B8473A", text: "#FFFEF8", onDark: true },
    },
  },
} as const;

export const useAppTheme = (): AppTheme => {
  const scheme = useColorScheme();
  const prefersDark =
    scheme === "dark" ||
    (scheme === null &&
      Platform.OS === "web" &&
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-color-scheme: dark)")?.matches);
  return prefersDark ? dark : light;
};
