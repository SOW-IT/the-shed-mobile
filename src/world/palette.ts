// The Garden's colours (style C). The garden is daylight in both themes, like
// the offline games' scenes, so these don't follow the app theme. Lint allows
// colour literals in this file only, under src/world.

import { customRgb, lookPart, type Look } from "../../shared/world";
import { worldColours } from "../worldColours";

export const garden = {
  sky: worldColours.sky,
  skyLow: "#DDF0EA",
  ink: "#1F3A33",
  shadow: "rgba(31, 58, 51, 0.2)",
  lawn: worldColours.lawn,
  stripe: worldColours.stripe,
  pave: "#F1E6CC",
  stone: "#EADCBD",
  bathStone: "#E7DCC4",
  bathTop: "#EFE6D2",
  water: "#9AD4E2",
  ripple: "rgba(255, 255, 255, 0.55)",
  farHill: "#A4D8BE",
  nearHill: "#77BFA1",
  sandstone: "#C69464",
  pond: "#369BA8",
  shallows: "#69DAD2",
  pool: "#297E96",
  glint: "#E1FFF5",
  pondRim: "#E7DCC4",
  pad: "#5FA066",
  hedge: "#43956A",
  wood: "#B7845E",
  trunk: "#9A6B4A",
  canopy: "#31856B",
  canopyLight: "#87CC69",
  leaves: "#7DBF6C",
  blooms: ["#F4A6B8", "#F6D365", "#FFFFFF", "#F08A6C"],
  blanketA: "#C9603A",
  blanketB: "#FFFEF8",
  basket: "#D9A35F",
  sign: "#1D4A41",
  signText: "#F5F3E3",
  noticePaper: "#FFFEF8",
  noticeHeader: "#C9603A",
  noticeGrid: "#D8D2BE",
  cork: "#C99A62",
  corkFrame: "#8A5A3A",
  notes: ["#FFFEF8", "#FFF1B8", "#F6E3D8", "#DCE8E0"],
  highlight: "#F6D365",
  highlightGlow: "rgba(246, 211, 101, 0.35)",
  arcade: "#1D4A41",
  arcadeTrim: "#C9603A",
  arcadeScreen: "#49DAD2",
  /** The garden table's chairs: painted the picnic blanket's red, with wooden legs. */
  chair: "#C9603A",
  chairLeg: "#9A6B4A",
  ring: "#FFFEF8",
  markerPetal: "#F4A6B8",
  markerMiddle: "#F6D365",
  markerPin: "#C9603A",
  butterflies: ["#F6D365", "#F4A6B8", "#FFFFFF"],
} as const;

export const places = {
  padRim: "#1F3A33",
  padFill: "#FFF1B8",
  padLabel: "rgba(29, 74, 65, 0.92)",
  padLabelText: "#F5F3E3",
  chapel: {
    sky: "#EFE2C8",
    floor: "#D7B98A",
    carpet: "#B8473A",
    carpetEdge: "#E9C46A",
    stage: "#C49A68",
    wall: "#F3E9D2",
    wood: "#8A5A3A",
    woodDark: "#5E3A26",
    cloth: "#FFFEF8",
    glass: ["#7FB8E6", "#F4A6B8", "#F6D365", "#8FCB9B"],
    candle: "#FFFEF8",
    flame: "#F6A93B",
    piano: "#2B2A33",
    keys: "#FFFEF8",
  },
  campfire: {
    sky: "#1D2A4A",
    grass: "#3F6B52",
    dirt: "#7A6248",
    stone: "#9AA3A8",
    log: "#8A5A3A",
    logEnd: "#D9B98C",
    flame: "#F0703A",
    flameHot: "#F6D365",
    pine: "#2E5B46",
    pineLight: "#3A6E55",
    trunk: "#5E3A26",
    tentA: "#E0714F",
    tentB: "#5B8DB8",
    tentDoor: "#22303F",
    lantern: "#F6D365",
    smoke: "#C9CED6",
  },
  cafe: {
    sky: "#F2E4D0",
    floor: "#D9B48A",
    rug: "#B8473A",
    rugInner: "#E9C46A",
    wall: "#F6ECDC",
    board: "#1D4A41",
    chalk: "#F5F3E3",
    window: "#BFE3EE",
    counter: "#8A5A3A",
    counterTop: "#F1E6CC",
    steel: "#AEB6BC",
    cup: "#FFFEF8",
    cake: "#F4A6B8",
    table: "#F1E6CC",
    leg: "#5E6B66",
    stool: "#C9603A",
    couch: "#5B8DB8",
    pot: "#C9603A",
    plant: "#5FA066",
    felt: "#2F7A55",
    feltEdge: "#7A4A2C",
    tile: "#FFFEF8",
    tileBack: "#3E8E6A",
  },
  home: {
    sky: "#EFE6D6",
    floor: "#C99A6B",
    mat: "#B8473A",
    window: "#BFE3EE",
    frame: "#F6D365",
    door: "#8A5A3A",
  },
  beach: {
    sky: "#BFE6F2",
    sand: "#F3E2B3",
    wet: "#DCC592",
    sea: "#5DB3CF",
    shallow: "#8DD3E3",
    foam: "#FFFFFF",
    plank: "#C89B6B",
    plankDark: "#B7895A",
    umbrella: "#E0514F",
    umbrellaStripe: "#FFFEF8",
    pole: "#F5F3E3",
    towel: "#5B8DB8",
    towelStripe: "#FFFEF8",
    castle: "#E6CB8C",
    flag: "#E0514F",
    post: "#F5F3E3",
    net: "#FFFEF8",
    ball: "#F6D365",
    ballRed: "#E0514F",
    ballBlue: "#4A8FD1",
    ballWhite: "#FFFEF8",
    palmTrunk: "#9A6B4A",
    palm: "#4F9A5E",
    palmLight: "#67B372",
    rock: "#9AA3A8",
  },
  library: {
    sky: "#EDE3D0",
    floor: "#B98A5E",
    wall: "#EFE4CE",
    rug: "#2F5D50",
    rugInner: "#B8473A",
    rugCentre: "#E9C46A",
    runner: "#2F5D50",
    runnerEdge: "#E9C46A",
    shelf: "#6E4630",
    shelfDark: "#4E3022",
    books: ["#B8473A", "#2F5D50", "#E9C46A", "#5B8DB8", "#F1E6CC", "#8A5A3A", "#C9603A"],
    table: "#8A5A3A",
    tableTop: "#6E4630",
    chair: "#5E3A26",
    armchair: "#7A3B3B",
    armchairLight: "#934A48",
    lampShade: "#F6D365",
    deskLamp: "#2F6B4F",
    brass: "#C9A24A",
    window: "#BFE3EE",
    clock: "#FFFEF8",
    globe: "#5B8DB8",
    globeLand: "#8FCB9B",
    paper: "#FFFEF8",
  },
  backyard: {
    sky: "#CDE9EC",
    grass: "#A8D58C",
    path: "#E3D2AE",
    soil: "#8A6244",
    soilDark: "#6E4B34",
    furrow: "#7A553B",
    locked: "#C3DFA8",
    fence: "#D9B98C",
    fenceDark: "#B7845E",
    shed: "#5B8DB8",
    roof: "#B8473A",
    door: "#F1E6CC",
    barrel: "#8A5A3A",
    barrelBand: "#5E6B66",
    water: "#9AD4E2",
    coopWall: "#E9CD97",
    coopRoof: "#B8473A",
    coopDoor: "#5B4636",
    coopGround: "#D9C48F",
    barnWall: "#C8513F",
    barnRoof: "#6B5B53",
    barnTrim: "#FFF6E6",
    barnGround: "#93C47A",
    straw: "#F1DC97",
    hay: "#E7C35E",
    trough: "#8A6244",
  },
} as const;

export const animals = {
  chick: "#F6D365",
  chickWing: "#EDC24A",
  pullet: "#E9C89A",
  pulletWing: "#D7A877",
  hen: "#FFF9EE",
  henWing: "#EFE2CC",
  comb: "#E0514F",
  beak: "#F0A23B",
  legs: "#E9A23B",
  calf: "#C99A6B",
  cow: "#FFFDF7",
  spot: "#3A3433",
  youngSpot: "#8A5A3A",
  cowLeg: "#5B4C46",
  udder: "#F2A7A0",
  muzzle: "#F4C1B8",
  horn: "#EFE3C4",
  badge: "#FFFEF8",
  bowl: "#B9C2C4",
  egg: "#FFF6E6",
  nest: "#B7845E",
  milk: "#FFFFFF",
  cap: "#4A9FD1",
  hay: "#E7C35E",
  hayBand: "#B7845E",
  grain: "#F1D27A",
  tag: "#F6D365",
  frail: "#9AA0A0",
  namePill: "rgba(255, 254, 248, 0.86)",
  nameText: "#1D4A41",
} as const;

export const farm = {
  leaf: "#5FA066",
  leafLight: "#7EC277",
  stem: "#4A8A55",
  mound: "#7A553B",
  seed: "#E9D3A6",
  wilt: "#9A7B4A",
  dead: "#9AA0A0",
  deadDark: "#7D8282",
  drop: "#4A9FD1",
  dropLight: "#BFE3F5",
  sparkle: "#F6D365",
  can: "#5B8DB8",
  canDark: "#41698C",
  tag: "rgba(29, 74, 65, 0.92)",
  tagText: "#F5F3E3",
  card: "#FFF9EE",
  cardMuted: "#5E6B66",
  cardTrack: "#E6DEC8",
  cardBadgeBg: "#F1E6CC",
  cardTones: {
    good: { accent: "#5FA066", pillBg: "#DFF0DF", pillText: "#1D4A41", bar: "#5FA066" },
    ready: { accent: "#E9A23B", pillBg: "#FFF0BF", pillText: "#7A4A0B", bar: "#E9A23B" },
    water: { accent: "#4A9FD1", pillBg: "#D8EFFA", pillText: "#1B557A", bar: "#4A9FD1" },
    warn: { accent: "#C9603A", pillBg: "#F9E2D8", pillText: "#8C3719", bar: "#C9603A" },
    muted: { accent: "#8A8F98", pillBg: "#E6E8EB", pillText: "#4B5259", bar: "#8A8F98" },
  },
  petal: "#FFFEF8",
  bloom: "#F6D365",
  bloomDeep: "#E9A23B",
  wet: "rgba(46, 30, 20, 0.35)",
  dust: "#C7A37E",
  seeds: {
    lettuce: "#4A3B2C",
    carrot: "#C9A36A",
    strawberry: "#E9C64B",
    tomato: "#F1E6C8",
    pumpkin: "#F3E7C4",
    watermelon: "#1E1A1A",
  },
  seedRim: "#D8C79A",
  dish: "#E9D9B4",
  seedShine: "#FFFFFF",
  crops: {
    lettuce: { fruit: "#8FCB6B", light: "#B9E08F", dark: "#5FA066" },
    carrot: { fruit: "#F0883A", light: "#F6B06A", dark: "#C9603A" },
    strawberry: { fruit: "#E0514F", light: "#F48A86", dark: "#B23A3A" },
    tomato: { fruit: "#E8473A", light: "#F47F6C", dark: "#B8473A" },
    pumpkin: { fruit: "#F08A3C", light: "#F6B26B", dark: "#C9682A" },
    watermelon: { fruit: "#4F9A5E", light: "#7EC277", dark: "#2E6B40" },
  },
} as const;

// Choices grow by appending, so a saved index keeps its colour.
export const people = {
  // Then porcelain, golden, deep brown and the deepest.
  skins: ["#F0C7A5", "#F6D9C2", "#B27B58", "#F2CDAE", "#C9926C", "#EFCBA9", "#8D5A3B", "#5E3A26", "#FCE9DE", "#DDAA80", "#734730", "#42291B"],
  // Then pink, blue and platinum.
  hairColours: ["#3A2A20", "#D49A5A", "#1C1714", "#7A4A2C", "#2A201A", "#141414", "#E8C77A", "#B8473A", "#8A8F98", "#E896B4", "#5E86C2", "#ECE6D8"],
  // Tops. Then red, coral, orange, mustard, lime, teal, sky, navy, royal blue,
  // purple, plum, burgundy, grey and black.
  shirts: [
    "#C9603A", "#F6E3D8", "#BCDCCD", "#F4A6B8", "#9DC5E0", "#D9CDEE", "#F6D365", "#A9D8A6", "#1D4A41", "#FFFEF8",
    "#D9473A", "#F08A6C", "#F0A04B", "#E2B23E", "#B5D86A", "#3E9A9A", "#7EC8E8", "#2E3F5E", "#3A64B8", "#8A5CC2",
    "#7A3A5C", "#8E2E3E", "#9AA3A8", "#26302E",
  ],
  hats: {
    cap: "#C9603A",
    beanie: "#9DC5E0",
    pompom: "#FFFEF8",
    sunHat: "#F1D9A6",
    band: "#C9603A",
    // Worn in the favourite colour; these until one is picked.
    beret: "#B8473A",
    bow: "#F4A6B8",
    headband: "#9DC5E0",
    party: "#9DC5E0",
    crown: "#F6C744",
  },
  denim: "#5B7FA6",
  drawstring: "#FFFEF8",
  backpack: "#E5AD66",
  backpackStrap: "#8A5A2C",
  scarf: "#B8473A",
  glasses: "#1F2A28",
  clearRim: "#D9E4E6",
  clearLens: "rgba(255, 255, 255, 0.18)",
  tieDye: "#E0514F",
  // The sailor top's collar and neckerchief, and the Hawaiian shirt's flowers.
  sailor: "#2E3F5E",
  sailorStripe: "#FFFEF8",
  neckerchief: "#D9473A",
  hibiscus: ["#FFFEF8", "#F6D365", "#F08A6C"],
  shades: "#26302E",
  collar: "#FFFEF8",
  plaid: "#E8893A",
  headphones: "#3F4A46",
  pearl: "#FFFEF8",
  mole: "#5A3B2C",
  // Bottoms: denim, charcoal, khaki, navy, brown, cream, olive and pink, then
  // black, white, grey, burgundy, teal, mustard, lilac and sky.
  pants: [
    "#5B7FA6", "#3F4A46", "#C9B48A", "#2E3F5E", "#7A5238", "#F1ECE0", "#6E7F4E", "#E8A0B8",
    "#26302E", "#FFFEF8", "#9AA3A8", "#8E2E3E", "#3E8A8A", "#D9A83E", "#B9A3E3", "#9DC5E0",
  ],
  // Makeup, after "None": lilac, peach, teal, gold and rose eyeshadow, and
  // rose, red, coral, plum and pink lipstick.
  eyeshadow: ["#B9A3E3", "#F2B48C", "#6FC1B8", "#E2C36A", "#E89AAE"],
  lipstick: ["#D46A7E", "#C9302C", "#EE7B62", "#8A3A5C", "#F08FB4"],
  tongue: "#E8828A",
  mouth: "#7A2E2A",
  tear: "#8DCFE0",
  freckle: "#B07A5A",
  // Eye colours: dark, brown, blue, green, hazel, grey.
  eyeColours: ["#1F2A28", "#6B4226", "#3A6EA5", "#3E7D4F", "#8A6A2F", "#5F6B73"],
  // Favourite colours, worn as shoes. The first is the shoes everyone had
  // before, then red, orange, yellow, lime, green, sky, blue, purple, pink,
  // brown and white, then teal, coral, navy, lilac, black and gold.
  backdrops: ["#BFE3DA", "#BFD9F0", "#F6D2BC", "#F3E3A6", "#D9CCEF", "#F2C4D0", "#C9DDB5", "#E6D5BC", "#9FB4C2", "#F0A99A"],
  favourites: [
    "#3F4A46", "#D9473A", "#F08A3C", "#F6CF45", "#A6D65A", "#3E9A5A", "#7EC8E8", "#3A64B8", "#8A5CC2", "#F08FB4", "#8A5A3A", "#F5F3EC",
    "#3E9A9A", "#F08A6C", "#2E3F5E", "#B9A3E3", "#26302E", "#E2B23E",
  ],
  eye: "#1F2A28",
  eyeShine: "#FFFFFF",
  cheek: "#F4A0A0",
} as const;

/**
 * Garden Dash: the garden's own colours, plus a sunset and a night for long
 * runs, the stream you jump, the picket fences and the coins.
 */
/** Crossing: the garden's vehicles, its water and its train. The lawn, paths and trees are the Garden's own. */
export const crossing = {
  lawnEdge: "rgba(31, 58, 51, 0.1)",
  pathEdge: "#D9C9A3",
  pathDash: "#FFFEF8",
  water: "#7FC6DA",
  waterDeep: "#6BB6CC",
  foam: "rgba(255, 255, 255, 0.6)",
  plank: "#C99A62",
  plankSeam: "#9A6B4A",
  log: "#9A6B4A",
  logEnd: "#D9A35F",
  padLight: "#7DBF6C",
  gravel: "#D8CCB0",
  sleeper: "#9A6B4A",
  rail: "#4B5A55",
  lampOff: "#6E4A3A",
  lampOn: "#FF6A2B",
  lampGlow: "rgba(255, 106, 43, 0.22)",
  post: "#FFFEF8",
  rock: "#B9B6A8",
  rockLight: "#D6D3C7",
  pot: "#C9603A",
  soil: "#6E462C",
  tyre: "#2E3B37",
  hub: "#D8D2BE",
  glass: "#BFE3EC",
  straw: "#E9C46A",
  skin: "#E8B48A",
  mower: "#D8503F",
  mowerSeat: "#3F5A52",
  tractor: "#4E9A5B",
  tractorCab: "#F5EBD2",
  trailer: "#B7845E",
  hay: "#E9C46A",
  excavator: "#F2B84B",
  excavatorArm: "#D99A2B",
  tracks: "#3F4A46",
  bucket: "#8A97A6",
  cart: "#7FA98A",
  ute: "#F5EBD2",
  uteTray: "#D9826A",
  engine: "#1D4A41",
  engineTrim: "#C9603A",
  funnel: "#2E3B37",
  wagon: "#B7845E",
  coin: "#F6C744",
  coinShine: "#FFE9A8",
  star: "#F6D365",
  splash: "#FFFFFF",
  bubble: "#FFFEF8",
  bubbleText: "#1F3A33",
  tagText: "#1F3A33",
} as const;

/**
 * Snakes: the garden snake, the hedge round its patch of lawn, the golden
 * pumpkin, the snail and the obstacles. The lawn and the produce are the
 * Garden's own (garden, farm.crops).
 */
export const snakes = {
  lawn: worldColours.lawn,
  lawnAlt: "#A1D184",
  body: "#3B9FB0",
  bodyLight: "#6FC0CC",
  belly: "#B5E3E8",
  eye: "#FFFEF8",
  pupil: "#1F3A33",
  tongue: "#E0514F",
  cheek: "rgba(244, 166, 184, 0.75)",
  hedge: "#4E8F57",
  hedgeLight: "#64A86B",
  hedgeDark: "#3B7445",
  hedgeShine: "rgba(255, 255, 255, 0.16)",
  golden: "#F6C744",
  goldenLight: "#FFE9A8",
  goldenDark: "#D99A2B",
  sparkle: "#FFFFFF",
  shell: "#C9894A",
  shellLight: "#E9B77A",
  snail: "#CFC6AE",
  rock: "#B9B6A8",
  rockLight: "#D6D3C7",
  rockDark: "#8F8C80",
  pot: "#C9603A",
  potRim: "#E07A50",
  soil: "#6E462C",
  plant: "#5FA066",
  straw: "#E9C46A",
  post: "#9A6B4A",
  coat: "#5B7FA6",
  hat: "#D9A35F",
  face: "#F1D9A6",
  bloom: ["#F4A6B8", "#F6D365", "#FFFFFF", "#F08A6C"],
  nice: "#FFFEF8",
  niceEdge: "#B07A10",
} as const;

export const chase = {
  duskSky: "#F1B98A",
  nightSky: "#232B4A",
  /** Over the whole scene: a warm wash at sunset, then the night's blue. */
  duskWash: "rgba(240, 138, 108, 0.14)",
  nightWash: "rgba(16, 24, 56, 0.5)",
  /** A stream: deep blue with a lighter channel and white water, between dark earth banks with pale lips. */
  stream: "#3E9BD0",
  streamDeep: "#1F6FA6",
  streamFoam: "#F4FBFF",
  bank: "#5A4630",
  bankLip: "#EFE6CF",
  picket: "#FFFEF8",
  coin: "#F6C744",
  coinShine: "#FFE9A8",
  /** The turn zone painted on the path before a corner, its clean stretch nearest the corner, and the arrows on both. */
  /** The turn zone's paving warms toward this as you near the corner; the perfect stretch is green, and darker, so it reads without colour too. */
  zoneWarm: "#F2C14E",
  clean: "#7CC46A",
  cleanAlt: "#69B457",
  /** A pit: the dark of it, its far wall of earth, and the rope round it. */
  pit: "#3A2B25",
  pitWall: "#7A5540",
  rope: "#C9603A",
  /** A junction's stone gate posts, and the shed's wall, roof and door at a corner. */
  post: "#E7DCC4",
  /** The stone garden wall and the terrace's fence at the path's sides, darker than the paving between them. */
  stoneWall: "#C6C0B0",
  /** A low box hedge between the tall ones, and the white rose arches over the path, with their leaves and roses. */
  boxHedge: "#4E8E57",
  /** The Forest: its packed-earth path, the floor beyond, the undergrowth at the sides, ferns, berries, pines and logs. */
  forestPath: "#D8C29C",
  forestTile: "#CBB28A",
  forestFloor: "#6E9F5C",
  undergrowth: "#3F7A4A",
  fern: "#5E8F45",
  berries: ["#C94F6D", "#7B4FA0", "#F2EEE4"],
  pine: "#2F6B45",
  pineLight: "#3E8455",
  log: "#8A5A3A",
  logEnd: "#D9B98A",
  /** The Farm: its gravel path, the paddocks, the rails, hay, the trough, the mud, the barn, cows and chickens. */
  farmPath: "#E5D3A4",
  farmTile: "#D9C590",
  paddock: "#B4D27C",
  rail: "#A8774F",
  hay: "#E2BE5C",
  hayLight: "#EED27E",
  trough: "#8E9AA0",
  barn: "#C0533C",
  barnRoof: "#7A3B2E",
  cowWhite: "#FBFAF5",
  cowPatch: "#2D2A28",
  cowNose: "#F2B7B0",
  chicken: "#FFFDF6",
  comb: "#D8433A",
  arch: "#FFFDF4",
  /**
   * What you jump and what you slide under: a red pole, rim or bar no
   * scenery uses, a log darker than any path, the shadow a jump casts on
   * the path, the banner that fills a slide's arch above the bar, and the
   * light on the path in the gap under it.
   */
  jumpRail: "#D8433A",
  jumpLog: "#6B4128",
  obstacleShadow: "rgba(40, 28, 18, 0.32)",
  slideBanner: "rgba(255, 250, 236, 0.72)",
  slideGap: "rgba(255, 244, 196, 0.75)",
  archLeaf: "#5B9E5F",
  archRose: "#E8829B",
  terraceFence: "#B7845E",
  cloud: "rgba(255, 255, 255, 0.85)",
  shedWall: "#F3E9D2",
  shedRoof: "#C9603A",
  shedDoor: "#8A5A3A",
  shedWindow: "#BFE3EE",
  /** The line of far trees along the horizon. */
  treeline: "#8CC28A",
  /** A chaser's name, over their head. */
  tagText: "#1F3A33",
} as const;

/**
 * Slicer: the Garden's sky, hedge and lawn, its crops in the farm's own
 * colours (farm.crops), what's inside each when it's cut, Josh K.'s
 * watering can, the golden pumpkin, a beehive and Josh's garden gnome.
 */
export const slicer = {
  /**
   * All sky, edge to edge (staging feedback: no ground): a soft gradient,
   * from a deeper blue overhead to the Garden's pale horizon, in bands.
   */
  sky: garden.sky,
  /**
   * The same as fixedColours.games.slicer.sky in theme.ts, the colour
   * behind the score bar, so the bar and the sky meet unseen now the sky
   * starts below the bar.
   */
  skyTop: "#CDE9EC",
  skyHorizon: "#E6F4EE",
  skyLow: garden.skyLow,
  cloud: "rgba(255, 255, 255, 0.82)",
  cloudFar: "rgba(255, 255, 255, 0.5)",
  cloudShade: "rgba(178, 208, 222, 0.45)",
  /** Far-off treetops on the horizon: pale, so they read as distance, not a floor. */
  treesFar: "rgba(126, 194, 119, 0.22)",
  treesNear: "rgba(95, 160, 102, 0.26)",
  ink: garden.ink,
  stem: farm.stem,
  leaf: farm.leaf,
  leafLight: farm.leafLight,
  /** Each piece's skin, its light and dark, and its inside (and juice) once cut. */
  produce: {
    lettuce: { ...farm.crops.lettuce, flesh: "#DDF2B8" },
    tomato: { ...farm.crops.tomato, flesh: "#F47F6C" },
    carrot: { ...farm.crops.carrot, flesh: "#F6B06A" },
    strawberry: { ...farm.crops.strawberry, flesh: "#F7B3B0" },
    pumpkin: { ...farm.crops.pumpkin, flesh: "#F9D29A" },
    watermelon: { ...farm.crops.watermelon, flesh: "#F2626B" },
    golden: { fruit: "#F6C744", light: "#FFE9A8", dark: "#C9962A", flesh: "#FFF1B8" },
    can: { fruit: farm.can, light: "#8FB8DA", dark: farm.canDark, flesh: farm.dropLight },
    // A dark honey-brown skep: no piece of produce is brown (the old honey yellow was too like the golden pumpkin).
    hive: { fruit: "#8A5A2B", light: "#B07A43", dark: "#4A2C16", flesh: "#F6D365" },
    gnome: { fruit: "#3E6FB0", light: "#6B93C9", dark: "#2B4F80", flesh: "#F0C7A5" },
  },
  seeds: "#FFF6C9",
  melonSeed: "#2A1F1F",
  stripe1: "#2E6B40",
  hiveDoor: "#24150B",
  beeWing: "rgba(255, 255, 255, 0.85)",
  bee: "#2B2A26",
  beeBand: "#F6D365",
  gnomeHat: "#D9503F",
  gnomeBeard: "#FFFEF8",
  gnomeSkin: "#F0C7A5",
  sparkle: "#FFF6C9",
  /** The blade: a bright cream streak with a soft green edge. */
  blade: "#FFFEF8",
  bladeEdge: "rgba(126, 194, 119, 0.55)",
  /** The lives: a sprout, and one that's wilted. */
  life: farm.leafLight,
  lifeLost: "rgba(31, 58, 51, 0.25)",
  lifeRing: "rgba(255, 254, 248, 0.85)",
  callout: {
    combo: { bg: "#1D4A41", text: "#F5F3E3" },
    golden: { bg: "#B07A10", text: "#FFFEF8" },
    frenzy: { bg: "#41698C", text: "#FFFEF8" },
    hazard: { bg: "#C9603A", text: "#FFFFFF" },
    miss: { bg: "rgba(31, 58, 51, 0.72)", text: "#F5F3E3" },
  },
} as const;

/** The heads-up display over the garden: cream, forest and terracotta. */
export const hud = worldColours.hud;

/** The notice board's panel: a cork board in a wooden frame, papers pinned on. */
export const board = {
  frame: "#8A5A3A",
  frameDark: "#5E3A26",
  frameLight: "#B7845E",
  cork: "#C99A62",
  speck: "rgba(94, 58, 38, 0.22)",
  ink: "#1F3A33",
  muted: "rgba(31, 58, 51, 0.62)",
  paper: "#FFFEF8",
  notice: "#FFF1B8",
  unread: "#F6E3D8",
  pins: ["#C9603A", "#5B8DB8", "#5FA066", "#F6D365"],
  pinShine: "rgba(255, 255, 255, 0.6)",
  tag: "#C9603A",
  onTag: "#FFFFFF",
  plaque: "#F5F3E3",
  scrim: "rgba(6, 16, 15, 0.45)",
  drop: "#000000",
  pinEdge: "rgba(0, 0, 0, 0.25)",
  space: "rgba(255, 254, 248, 0.35)",
  line: "rgba(31, 58, 51, 0.25)",
} as const;

export const glass = worldColours.glass;

export const home = {
  rug: "#5B8DB8",
  rugInner: "#F6D365",
  pot: "#C9603A",
  leaf: "#5FA066",
  leafLight: "#7DBB7F",
  metal: "#5E6B66",
  shade: "#F6E3B4",
  wood: "#C89B6B",
  woodDark: "#8A5A3A",
  cup: "#FFFEF8",
  books: ["#B8473A", "#5B8DB8", "#F6D365", "#5FA066", "#D9CDEE"],
  screen: "#22303F",
  tvFrame: "#26302E",
  sofa: "#C9603A",
  sofaDark: "#A84E2E",
  cushion: "#F6D365",
  brick: "#B8604A",
  mantel: "#F1E6CC",
  flame: "#F0703A",
  flameHot: "#F6D365",
  sheet: "#FFFEF8",
  blanket: "#9DC5E0",
  pillow: "#F6E3D8",
  beanbag: "#D9CDEE",
} as const;

export const gold = worldColours.gold;

/**
 * The Plains menu, the Garden's Skills window and the World's Settings panel: dark glass with 1-point hairlines, soft
 * rounded cards inside it, gold to spend (Daniel, 19 Dec 2026: "I like glass A and a bit of B soft cards elements").
 */
export const menu = {
  card: "rgba(14, 32, 30, 0.97)",
  edge: "rgba(255, 255, 255, 0.14)",
  hairline: "rgba(255, 255, 255, 0.09)",
  /** The skill tree's board, a shade lighter than the card. */
  well: "rgba(255, 255, 255, 0.04)",
  /** A soft card inside the glass: a settings row, the skill detail. */
  soft: "rgba(255, 255, 255, 0.07)",
  /** The open tab, the close button, a pressed row. */
  raised: "rgba(255, 255, 255, 0.12)",
  ink: worldColours.glass.text,
  muted: worldColours.glass.muted,
  faint: "rgba(245, 243, 227, 0.35)",
  green: "#8FCB9B",
  greenFill: "rgba(143, 203, 155, 0.26)",
  goldFill: "rgba(246, 211, 101, 0.1)",
  onGold: "#0F2523",
  shadow: "#000000",
} as const;

export const wallpapers = {
  plain: { base: "#F6ECDC", accent: "#F6ECDC", pattern: "plain" },
  mint: { base: "#D8EFE2", accent: "#A9D8BC", pattern: "stripes" },
  rose: { base: "#F8E1E6", accent: "#E89AAE", pattern: "dots" },
  sky: { base: "#CFE8F5", accent: "#FFFFFF", pattern: "dots" },
  sunset: { base: "#F8D9B8", accent: "#E9946A", pattern: "stripes" },
  lavender: { base: "#E6DDF4", accent: "#C4B2E4", pattern: "check" },
  forest: { base: "#2F5A4A", accent: "#3D6E5B", pattern: "stripes" },
  stars: { base: "#22305A", accent: "#F6D365", pattern: "stars" },
  lemon: { base: "#FBF1BE", accent: "#F2D86A", pattern: "check" },
} as const;

export const signal = {
  good: "#4CD07D",
  fair: "#F2B134",
  poor: "#EF5B45",
  offOnGlass: "rgba(245, 243, 227, 0.22)",
  offOnCard: "rgba(15, 37, 35, 0.18)",
} as const;

export const signalColour = (bars: number) => (bars >= 3 ? signal.good : bars === 2 ? signal.fair : signal.poor);

export const chatLog = {
  backing: "rgba(10, 14, 13, 0.38)",
  fade: "rgba(10, 14, 13, 0.85)",
  text: "#FFFFFF",
  shadow: "rgba(20, 20, 20, 0.85)",
  time: "#D4D4D4",
  me: "#FFFF55",
  place: "#7FF6FF",
  name: "#FFFFFF",
  status: "#E0E0E0",
  system: "#FFFF55",
} as const;

const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);

export const mix = (from: string, to: string, k: number): string => {
  const step = (i: number) => Math.round(channel(from, i) + (channel(to, i) - channel(from, i)) * k).toString(16).padStart(2, "0");
  return `#${step(0)}${step(1)}${step(2)}`;
};

const lightness = (hex: string) => 0.2126 * channel(hex, 0) + 0.7152 * channel(hex, 1) + 0.0722 * channel(hex, 2);

/** Whether a colour is pale enough that something on it should be dark. */
export const isLight = (hex: string) => lightness(hex) > 200;

export const lightToDark = (colours: readonly string[]): number[] =>
  colours.map((_, i) => i).sort((a, b) => lightness(colours[b]) - lightness(colours[a]));

const SHADE_CACHE_MAX = 512;
const shadeCache = new Map<string, string>();

/**
 * A colour mixed toward white (amount > 0) or black (amount < 0): the steps
 * of the toon ramp on a face or a ball.
 */
export const shade = (hex: string, amount: number): string => {
  const key = `${hex}:${amount}`;
  const cached = shadeCache.get(key);
  if (cached !== undefined) return cached;
  const target = amount > 0 ? 255 : 0;
  const k = Math.min(1, Math.abs(amount));
  const r = Math.round(channel(hex, 0) + (target - channel(hex, 0)) * k).toString(16).padStart(2, "0");
  const g = Math.round(channel(hex, 1) + (target - channel(hex, 1)) * k).toString(16).padStart(2, "0");
  const b = Math.round(channel(hex, 2) + (target - channel(hex, 2)) * k).toString(16).padStart(2, "0");
  const result = `#${r}${g}${b}`;
  if (shadeCache.size >= SHADE_CACHE_MAX) shadeCache.clear();
  shadeCache.set(key, result);
  return result;
};

/** A mahjong bot's face: a screen with glowing eyes. The same in both themes, like the World. */
export const botFace = { head: "#8FB7C9", face: "#21343D", eye: "#9BF0E1", edge: "#F5F3E3", antenna: "#F6D365" };

/** The mahjong table: felt, wood, ivory tiles, and each suit's ink. The same in both themes. */
export const mahjong = {
  felt: "#1F5E45",
  feltLight: "#2B7556",
  feltDark: "#163F30",
  rail: "#6B3F24",
  tile: "#FFFDF4",
  tileEdge: "#D9CFB4",
  tileSide: "#E9C46A",
  back: "#2F8F68",
  backEdge: "#1E6A4C",
  dots: "#2563B8",
  bamboo: "#1E7F45",
  characters: "#C0392B",
  honour: "#1F2A2E",
  flower: "#8E44AD",
  lit: "#F6D365",
  litSoft: "rgba(246, 211, 101, 0.35)",
  text: "#F5F3E3",
  muted: "rgba(245, 243, 227, 0.7)",
  chip: "rgba(0, 0, 0, 0.28)",
  /** Pong, Chow and Kong floating over your discards: a vermilion that stands out from the felt and the ivory tiles (white text on it is 5.9:1). */
  claimChip: "rgba(178, 54, 14, 0.94)",
  claimChipEdge: "#FFB38A",
  /** Pass: greyed out, so it reads as the quiet choice, but still legible (its text is 8:1). */
  passChip: "rgba(46, 52, 50, 0.82)",
  passChipEdge: "rgba(245, 243, 227, 0.32)",
  passText: "#D3D7D1",
  /** The timer's backing: the disc inside the turn's ring. */
  timerBacking: "rgba(0, 0, 0, 0.55)",
  /** The ring's track, behind what's left. */
  timerTrack: "rgba(245, 243, 227, 0.18)",
  /** The ring and its number with a quarter of the time left or less: a red that reads on the dark disc (5.3:1). */
  timerLow: "#FF5A4E",
  win: "#F6D365",
  lose: "#FFB4A6",
  gain: "#9BF0B4",
  shout: "#FFFFFF",
  shoutEdge: "#C9603A",
  face: "#FCFCFA",
  faceEdge: "#D8D8D2",
  faceSide: "#C9CCC4",
  backOrange: "#F08419",
  backOrangeEdge: "#C2620A",
  inkBlue: "#2B2FA8",
  inkGreen: "#1F6B45",
  inkRed: "#C8193C",
};

/** 0xRRGGBB as "#rrggbb". */
export const rgbHex = (rgb: number): string => `#${(Math.round(rgb) & 0xffffff).toString(16).padStart(6, "0")}`;

/** "#rrggbb" as 0xRRGGBB. */
export const hexRgb = (hex: string): number => parseInt(hex.slice(1, 7), 16);

/** The top's colour: a custom one, or one of the palette's. */
export const shirtColour = (look: Look): string => {
  const custom = customRgb(look.shirt);
  return custom !== null ? rgbHex(custom) : (people.shirts[look.shirt] ?? people.shirts[0]);
};

/** The bottoms' colour: a custom one, or one of the palette's. */
export const pantsColour = (look: Look): string => {
  const custom = customRgb(look.pantsColour);
  return custom !== null ? rgbHex(custom) : (people.pants[lookPart(look, "pantsColour")] ?? people.pants[0]);
};

/** The favourite colour, or null before one is picked (the first swatch). */
export const favouriteColour = (look: Look): string | null => {
  const custom = customRgb(look.favourite);
  if (custom !== null) return rgbHex(custom);
  const pick = lookPart(look, "favourite");
  return pick > 0 ? (people.favourites[pick] ?? null) : null;
};

export const plains = {
  hp: "#E0514F",
  /** What a cave's dark is tinted with: the edge colour in light-edge.png (scripts/plains-cave-art.mjs). */
  dark: "#0D1026",
  darkEyes: "#FFF3A6",
  /** A glow-worm's light, its puddle and its tail. */
  glow: "#7FF0D8",
  fencePost: "#B98A5E",
  fenceRail: "#D6AE7E",
  mate: "#1F6FC4",
  mateTag: "rgba(214, 234, 255, 0.92)",
  leader: "#E8B83A",
  exp: "#F6D365",
  portal: "#5B8DB8",
  portalGlow: "rgba(120, 178, 232, 0.5)",
  portalCore: "#CDEBFF",
  glass: "rgba(31, 58, 51, 0.5)",
  previewGround: "rgba(143, 203, 155, 0.32)",
  ring: "rgba(255, 254, 248, 0.7)",
  rim: "rgba(255, 254, 248, 0.9)",
  knob: "rgba(255, 254, 248, 0.85)",
  well: "rgba(31, 58, 51, 0.22)",
  track: "rgba(31, 58, 51, 0.45)",
  monsterTrack: "#243438",
  glassDeep: "rgba(14, 43, 47, 0.87)",
  glassLight: "rgba(129, 235, 218, 0.65)",
  keyWell: "rgba(14, 43, 47, 0.58)",
  hpShine: "#FFABA0",
  /** The part of your own HP bar a hit just took, kept faded for a moment before it drains. */
  hpLost: "rgba(255, 171, 160, 0.55)",
  expShine: "#FFF5B1",
  labelLight: "#FFF8DE",
  attack: "rgba(196, 72, 40, 0.95)",
  cancelFill: "rgba(214, 40, 40, 0.8)",
  cancelRim: "#FF7A7A",
  pill: "rgba(31, 58, 51, 0.72)",
  textShadow: "rgba(31, 58, 51, 0.8)",
  damageShadow: "rgba(31, 58, 51, 0.6)",
  hurt: "#FFB4A8",
  /** A scorpion's poison ticking: smaller green numbers. */
  poison: "#9BE36A",
  /** A hit a shell took some of (the crystal crab, the boulder bug curled up). */
  shellHit: "#B7BCC6",
  grip: "#5E3A26",
  /** Leather, bronze, iron, steel, mithril (Lv. 15), gilded (Lv. 20), runed (Lv. 30), obsidian (Lv. 40), dragonscale (Lv. 50), sunforged (Lv. 60), crystal (the Crystal helmet, Lv. 65: a pale cyan), railsteel (Lv. 70: a blued steel), engineer's (the Engineer's plate, Lv. 75: a soot-black iron). */
  tierMetal: ["#8A5A3A", "#B87333", "#8C969E", "#D6DEE4", "#8FD3E8", "#E8B83A", "#8A5FD1", "#4A4360", "#C0453A", "#F2B632", "#BFF4F7", "#4F6F8F", "#2B2724"],
  tunic: "#B89B72",
  blades: [
    { blade: "#D9E6EE", guard: "#8A5A3A" },
    { blade: "#D59A5C", guard: "#7A4A2A" },
    { blade: "#A3ADB5", guard: "#4F5A62" },
    { blade: "#F4F9FC", guard: "#E8B83A" },
  ],
  better: "#7DD87F",
  potions: { "red-potion": "#E0514F", "greater-potion": "#F08A2C", "mega-potion": "#F6F1E4", "blue-potion": "#4F8FE0", elixir: "#3FBF9F", "grand-elixir": "#9B5FD6" },
  cork: "#C49A6C",
  goldCork: "#E8B83A",
  glassShine: "rgba(255, 254, 248, 0.55)",
  heal: "#9BE89D",
  healMist: "rgba(110, 226, 128, 0.32)",
  healRim: "#3FCB5C",
  healCore: "#E4FFE0",
  leaf: "#4E9B5A",
  leafLight: "#7CC27A",
  trunk: "#8A5A3B",
  drinkAura: {
    "red-potion": { ring: "#E0514F", glow: "rgba(224, 81, 79, 0.22)", spark: "#E0514F" },
    "greater-potion": { ring: "#F08A2C", glow: "rgba(240, 138, 44, 0.22)", spark: "#F08A2C" },
    "mega-potion": { ring: "#E8B83A", glow: "rgba(246, 241, 228, 0.35)", spark: "#F6F1E4" },
    "blue-potion": { ring: "#4F8FE0", glow: "rgba(79, 143, 224, 0.22)", spark: "#4F8FE0" },
    elixir: { ring: "#3FBF9F", glow: "rgba(63, 191, 159, 0.25)", spark: "#BFF5E6" },
    "grand-elixir": { ring: "#9B5FD6", glow: "rgba(155, 95, 214, 0.25)", spark: "#E8B83A" },
  },
  confirmScrim: "rgba(0, 0, 0, 0.45)",
  skillBoard: "#16362F",
  skillBoardEdge: "#0F2523",
  skillTile: "#2A5E52",
  skillTileLocked: "#203F38",
  skillTileMax: "#4A3A12",
  skillEdge: "rgba(245, 243, 227, 0.22)",
  skillLine: "rgba(245, 243, 227, 0.18)",
  skillLineOn: "#8FCB9B",
  skillBadge: "#0F2523",
  skillUp: "#2E7D4F",
  skillGlow: "rgba(246, 211, 101, 0.45)",
  fountainRing: "rgba(155, 232, 157, 0.35)",
  fountainRingOn: "rgba(155, 232, 157, 0.75)",
  // Your attack range ring: thin and faint, so it reads on grass, sand, snow and cave floor without hiding anything.
  reachRing: "rgba(255, 255, 255, 0.32)",
  reachFill: "rgba(255, 255, 255, 0.04)",
  mapGround: "#CFE7B9",
  mapPath: "#E9D9A8",
  mapEdge: "rgba(31, 58, 51, 0.25)",
  gardenSpot: "#7FB77E",
  fieldSpot: "#A8D58C",
  forestSpot: "#3F7D4E",
  forestGround: "#A9CF95",
  beachGround: "#F3E3B5",
  beachSpot: "#E8C77A",
  highlandsGround: "#D8E3B0",
  highlandsSpot: "#8DA35B",
  ruinsGround: "#DDD8CE",
  ruinsSpot: "#9A9387",
  outpostSpot: "#F2B33D",
  mountainsSpot: "#7E93A3",
  desertSpot: "#D39A45",
  cavernsSpot: "#7FD3DE",
  /** The Mountains 3's light (moodLight.ts): each kind of light, the low sun on an edge, and the air at the back. */
  moodTints: { ember: "#FF8420", arcane: "#B583FF", holy: "#FFE08A", frost: "#7FE4FF", heal: "#7DF0A0" },
  moodSun: "#FFDCA0",
  moodAir: "#7C9FD4",
  moodGround: "#6B7FA0",
  /** Behind a level or a name there: its white fur and bright pools are too near a white letter. */
  moodPlate: "rgba(18, 30, 54, 0.82)",
  /** A warning's two lines there: whatever the ground's lightness, one of them is at least 3 to 1 against it (moodLight.test.ts). */
  warnLight: "#FFE3DC",
  warnDeep: "#6E0F1A",
  warnFill: "rgba(224, 56, 54, 0.42)",
  metroSpot: "#E9C46A",
  tooLow: "#E0514F",
  tuft: "#5E9E4E",
  tuftLight: "#7DBA62",
  frostTuft: "#7387AB",
  frostTuftLight: "#C3D6F4",
  stem: "#4E8A44",
  petals: ["#F49AC1", "#F6D365", "#FFFFFF", "#B9A6F0"],
  flowerHeart: "#F2B33D",
  wings: ["#F7A35C", "#9FD3F2", "#F49AC1", "#FFF3A8"],
  body: "#3B3A36",
  cloudShadow: "rgba(19, 56, 81, 0.08)",
  bird: "rgba(31, 58, 51, 0.7)",
  flake: "rgba(255, 255, 255, 0.85)",
  deepSnow: "rgba(250, 252, 253, 0.78)",
  deepSnowEdge: "rgba(142, 157, 168, 0.45)",
  trail: "#F4FAFF",
  lock: "#FFD43B",
  lockGlow: "rgba(255, 196, 62, 0.18)",
  burst: "#FFE58A",
  burstGlow: "rgba(255, 229, 138, 0.55)",
  burstCore: "rgba(255, 252, 230, 0.9)",
  markGold: "#F2B33D",
  markGrey: "#9AA3A0",
  signPost: "#8A5A3A",
  signBoard: "#E9D9A8",
  dash: "#7FCBFF",
  dashCore: "#E3F5FF",
  pierce: "#FFD36B",
  pierceCore: "#FFF6D8",
  heavyTrail: "#FFC27A",
  charge: "#FFE58A",
  cooldown: "rgba(16, 28, 24, 0.62)",
  skillReady: "#FFE08A",
  skillLit: "rgba(127, 203, 255, 0.35)",
  jobBadges: {
    mage: "#4E6CD4",
    archer: "#2E8B57",
    rogue: "#7D4E8C",
    warrior: "#C8433A",
  },
  stompRing: "#E0514F",
  stompFill: "rgba(224, 81, 79, 0.28)",
  /** The Metro's signals: green while the line is clear, red from a train's warning until it has passed. */
  signalGreen: "#5FD068",
  signalRed: "#FF4B3E",
  signalPost: "#2E3340",
  /** A Metro 4 lever's knob while its points aren't set. */
  leverKnob: "#E8B83A",
  bossBannerBg: "rgba(24, 34, 30, 0.88)",
  bossBannerRim: "#F6D365",
  bossDot: "#F6D365",
  claw: "#B57CFF",
  clawCore: "#F1E4FF",
  fire: "#FF7A1A",
  fireEmber: "#E64617",
  fireGlow: "#FFB347",
  fireCore: "#FFF2B8",
  fireFill: "rgba(255, 122, 26, 0.22)",
  fireSmoke: "rgba(44, 30, 22, 0.45)",
  arrowShaft: "#8A5A3A",
  arrowGlow: "#FFF3C4",
  healRing: "rgba(155, 232, 157, 0.9)",
  healFill: "rgba(155, 232, 157, 0.22)",
  sanctuaryFill: "rgba(155, 232, 157, 0.16)",
  wormFill: "rgba(58, 28, 110, 0.5)",
  wormEdge: "#8E5CE6",
  wormCore: "#1C0E38",
  novaFill: "rgba(181, 124, 255, 0.26)",
  lightFill: "rgba(255, 244, 200, 0.3)",
  shieldGlow: "rgba(255, 240, 180, 0.22)",
  shieldEdge: "#FFE9A8",
  shieldShine: "rgba(255, 255, 255, 0.45)",
  stormFill: "rgba(118, 140, 196, 0.26)",
  stormShade: "rgba(52, 66, 112, 0.3)",
  stormEdge: "rgba(168, 190, 240, 0.9)",
  starFill: "rgba(255, 222, 130, 0.22)",
  starMark: "rgba(255, 205, 96, 0.95)",
  starGlow: "#FFD76E",
  starCore: "#FFF8DC",
  /** The Mage's Meteor Orb and Meteor Shower: a Falling Star's fall, burning. */
  meteorGlow: "#FF9548",
  /** Arcane Orb's orb, and the bursts of Orb Explosion and Chain Reaction. */
  orbCore: "#F3E6FF",
  orbGlow: "rgba(176, 120, 255, 0.55)",
  // The Archer's Hawk Companion: the gold eye of Scout Hawk's and Eagle Eye's mark, and the ring a companion hawk wears.
  spotEye: "#F2C230",
  spotEdge: "#7A5A12",
  spotBack: "rgba(20, 16, 4, 0.35)",
  hawkBand: "#2F8F4E",
  /** The dark smudge under a Rogue's shadow (Shadow Clone). */
  shadowSmudge: "#2A1838",
  orbTrail: "rgba(176, 120, 255, 0.25)",
  pinFill: "rgba(255, 236, 170, 0.14)",
  pinEdge: "#F2D58A",
  smokeFill: "rgba(178, 184, 196, 0.62)",
  smokeShade: "rgba(112, 118, 134, 0.5)",
  smokeEdge: "rgba(238, 240, 246, 0.75)",
  primedGlow: "rgba(176, 120, 255, 0.55)",
  primedCore: "#EBDDFF",
  bladeArc: "rgba(220, 230, 245, 0.85)",
  bladeGlow: "rgba(170, 190, 230, 0.35)",
  /** Under Blade Storm's sweeps, so the pale steel reads on light grass. */
  bladeShadow: "rgba(44, 58, 96, 0.55)",
  rainZone: "rgba(255, 236, 170, 0.22)",
  rainEdge: "rgba(255, 220, 130, 0.85)",
  rainShade: "rgba(104, 72, 18, 0.75)",
  knife: "#E4ECF2",
  cleaveFill: "rgba(255, 194, 122, 0.3)",
  cleaveEdge: "#FFC27A",
  shockEdge: "rgba(120, 54, 24, 0.85)",
  wallGlow: "rgba(170, 205, 240, 0.35)",
  wallEdge: "#BFD8F0",
  /** Fortress: a heavier steel-and-gold shell, and the ring at the feet that says nothing moves them. */
  fortressGlow: "rgba(150, 160, 178, 0.42)",
  fortressEdge: "#E8C25A",
  fortressRoot: "rgba(90, 96, 112, 0.55)",
  /** Crushing Blow's crack in the ground and its flash. */
  crushCrack: "rgba(64, 36, 18, 0.9)",
  crushFlash: "#FFF1C4",
  /** War Cry's shout. */
  warCry: "#FF7A3D",
  warCryShade: "rgba(120, 30, 10, 0.55)",
  /** A stunned monster's stars. */
  dazeStar: "#FFE066",
  /** A track cricket's chirp: short arcs either side of it, over its back. */
  chirp: "#F4FFE0",
  /** A train's doors between Metro maps: the frame, the carriage behind, each door and its window. */
  doorFrame: "#2E3A44",
  doorInside: "#11181F",
  door: "#B9C6CF",
  doorEdge: "#5C6B76",
  doorWindow: "#8FD0F0",
  // The dark edge round each star, so it reads over grass and sky alike.
  dazeEdge: "#5B4500",
  dazeCore: "#FFFBE6",
  crit: "#FFD43B",
  critCore: "#FFF8D6",
  blink: "#B57CFF",
  blinkCore: "#F1E4FF",
  /** The Mage's layer 3: Claw Barrage's last claw, Singularity's darker well and collapse, Shock Step's sparks, Hallowed Ground's gold, Lifeward's wings. */
  /** The Skills window's link from an upgrade to its layer 3, and back. */
  skillLinkFill: "rgba(20, 60, 45, 0.08)",
  clawGold: "#FFD76E",
  clawGoldCore: "#FFF8DC",
  singularityShade: "rgba(10, 4, 26, 0.55)",
  collapseFlash: "#FFFFFF",
  shockSpark: "#7FD4FF",
  shockCore: "#E6F7FF",
  hallowedFill: "rgba(255, 215, 110, 0.16)",
  hallowedRing: "rgba(255, 205, 96, 0.9)",
  hallowedSpark: "#FFE9A8",
  wardWing: "rgba(255, 224, 140, 0.85)",
  wardWingEdge: "#E8B83A",
  /** The Archer's layer 3: Nailing Shot's red ring, Suppressing Fire's struck-out "!", Storm Wall's lane. */
  nailRing: "rgba(222, 52, 52, 0.95)",
  nailGlow: "rgba(222, 52, 52, 0.22)",
  hushMark: "#8A8F99",
  hushStrike: "#D9DDE4",
  wallFill: "rgba(118, 140, 196, 0.2)",
  /** The Rogue's layer 3: Barbed Volley's barb in a monster, and the red tear when it is pulled out. */
  barbSpike: "#8C3A2B",
  barbTip: "#E9D8C4",
  barbTear: "rgba(214, 40, 40, 0.95)",
  /** The Warrior's layer 3: Tempest's rings, Juggernaut's glow on the greatsword, Thornwall's spikes and its thorns' flash, Rallying Cry's banner, Stagger Blow's shattered ring. */
  tempestRing: "#FF9A3D",
  tempestGlow: "rgba(255, 154, 61, 0.18)",
  sureGlow: "rgba(255, 196, 64, 0.6)",
  sureCore: "#FFF3C9",
  thornSpike: "#B8453A",
  thornFlash: "rgba(230, 60, 48, 0.95)",
  rallyPole: "#6B4A2F",
  rallyBanner: "#D8342B",
  staggerShard: "#FFE1B0",
  dodge: "#9FE8B8",
  dodgeCore: "#E9FFF0",
  dust: "rgba(176, 138, 98, 0.85)",
  bowString: "#F4EBDD",
  /**
   * Each class weapon's look, Lv. 10, 20 and 30 (Daniel, 5 Dec: "why do all the weapons look the same?"): `main` is
   * the blade, the bow's or staff's wood; `guard` the guard, grip band or staff collar; `gem` a stone on the guard
   * (the staff's orb); `glow` a halo, only at Lv. 30.
   */
  classWeapons: {
    bow: [
      { main: "#B07A43", guard: "#6B4A2B", gem: null, glow: null },
      { main: "#55703A", guard: "#A3ADB5", gem: "#7DD87F", glow: null },
      { main: "#7A4A22", guard: "#E8B83A", gem: "#FFD36B", glow: "#FFE08A" },
      { main: "#3E5C7A", guard: "#C9D6E2", gem: "#8EE0FF", glow: "#9FD8FF" },
      { main: "#EDE3C8", guard: "#B83A3A", gem: "#FF7A4D", glow: "#FF9A6B" },
      { main: "#F2B632", guard: "#8A4B12", gem: "#FFF3B0", glow: "#FFE27A" },
      { main: "#4F6F8F", guard: "#C9D6E2", gem: "#FF5A3C", glow: "#FFB07A" },
    ],
    dagger: [
      { main: "#A3ADB5", guard: "#6B4A2B", gem: null, glow: null },
      { main: "#7B69BD", guard: "#2E2A3E", gem: "#D3A8FF", glow: null },
      { main: "#DCD0FF", guard: "#F4F9FC", gem: "#8EF0FF", glow: "#C6A8FF" },
      { main: "#4A4466", guard: "#A3ADB5", gem: "#7DF0C8", glow: "#7DF0C8" },
      { main: "#F2E6C9", guard: "#B83A3A", gem: "#FFB14D", glow: "#FF8A5C" },
      { main: "#FFD766", guard: "#A8521A", gem: "#FFF6D6", glow: "#FFE27A" },
      { main: "#8FA8C2", guard: "#2E3A48", gem: "#FF5A3C", glow: "#FFB07A" },
    ],
    greatsword: [
      { main: "#A3ADB5", guard: "#6B4A2B", gem: null, glow: null },
      { main: "#E4ECF2", guard: "#3F6FB5", gem: "#9FD3F2", glow: null },
      { main: "#FFF6D6", guard: "#E8B83A", gem: "#FF6B6B", glow: "#FFD36B" },
      { main: "#B8C2CC", guard: "#5A2A2A", gem: "#E0514F", glow: "#FF8A8A" },
      { main: "#FFE9C2", guard: "#8C1F1F", gem: "#FFB14D", glow: "#FF6B3D" },
      { main: "#FFDF80", guard: "#D9822B", gem: "#FFFFFF", glow: "#FFE27A" },
      { main: "#A9BCD0", guard: "#3A4E66", gem: "#FF5A3C", glow: "#FFB07A" },
    ],
    staff: [
      { main: "#8A5A3A", guard: "#6B4A2B", gem: "#9FD3F2", glow: null },
      { main: "#55703A", guard: "#D6DEE4", gem: "#7DD8C8", glow: null },
      { main: "#3B2A5C", guard: "#E8B83A", gem: "#FFD36B", glow: "#FFE08A" },
      { main: "#4A3A2A", guard: "#8FD3E8", gem: "#B6F0FF", glow: "#B6F0FF" },
      { main: "#5C1F2A", guard: "#E8B83A", gem: "#FF4D3D", glow: "#FF8A5C" },
      { main: "#B5651D", guard: "#FFD766", gem: "#FFF08A", glow: "#FFE27A" },
      { main: "#3A4E66", guard: "#C9D6E2", gem: "#FF7A4D", glow: "#FFB07A" },
    ],
  },
} as const;

export const mapArt = {
  sea: "#9AD4E2",
  seaDeep: "#86C7D8",
  wave: "#F4FAFF",
  foam: "rgba(255, 255, 255, 0.75)",
  ink: "#1F3A33",
  border: "rgba(31, 58, 51, 0.32)",
  sand: "#F1E6C4",
  garden: "#BADDA0",
  gardenShade: "#A9D08D",
  plains: "#CFE7B9",
  plainsShade: "#BEDDA6",
  forest: "#A9CF95",
  forestShade: "#97C384",
  beach: "#F3E3B5",
  beachShade: "#EAD49C",
  highlands: "#D8E3B0",
  highlandsShade: "#C7D49A",
  ruins: "#DDD8CE",
  ruinsShade: "#CCC6B9",
  outpost: "#E2CDA6",
  outpostShade: "#D3BB8F",
  canvas: "#F6F1E4",
  canvasShade: "#DDD3BC",
  mountains: "#D3DDE0",
  mountainsShade: "#C2CED3",
  desert: "#F0D59A",
  desertShade: "#E5C27E",
  caverns: "#4A4560",
  cavernsShade: "#3A364D",
  cavernsRock: "#5E5877",
  crystal: "#9FE7F0",
  tunnel: "#5B5470",
  /** The Metro's panel on the World map: tiles under a tunnel roof, a railway between its stations. */
  metro: "#4C5560",
  metroShade: "#3B434C",
  metroTile: "#5C6672",
  rail: "#D7DBE0",
  sleeper: "#8A6F52",
  dune: "#E8C47E",
  duneShade: "#D6AB62",
  cactus: "#6FA35A",
  peak: "#A9B7C0",
  peakShade: "#8E9DA8",
  snow: "#FAFCFD",
  road: "#E9D9A8",
  roadEdge: "rgba(31, 58, 51, 0.4)",
  shutRoad: "#9A9387",
  leaf: "#4E9B5A",
  leafLight: "#7CC27A",
  pine: "#3F7D4E",
  pineLight: "#5C9A62",
  trunk: "#8A5A3B",
  tuft: "#5E9E4E",
  tuftLight: "#7DBA62",
  petals: ["#F49AC1", "#F6D365", "#FFFFFF", "#B9A6F0"],
  flowerHeart: "#F2B33D",
  cap: "#E0514F",
  capSpot: "#FFF6EC",
  stem: "#F6F1E4",
  palmLeaf: "#5DA65A",
  palmTrunk: "#B9894F",
  sandDot: "#DCC07F",
  shell: "#F49A7A",
  hill: "#B4C77E",
  hillShade: "#9AB066",
  rock: "#BDB7AA",
  rockShade: "#9A9387",
  stone: "#D3CCBD",
  cloud: "#FFFFFF",
  cloudShade: "rgba(31, 58, 51, 0.1)",
  compass: "#F6F1E4",
  compassNorth: "#E0514F",
  hedge: "#5E9E4E",
  plot: "#A8D58C",
  labelPaper: "#FFFCF0",
  halo: "rgba(255, 255, 255, 0.85)",
} as const;

export const tiles = {
  board: plains.skillBoard,
  tile: "#21483F",
  tileOn: plains.skillTile,
  tileLocked: "#1A3A33",
  edge: "rgba(245, 243, 227, 0.14)",
  line: plains.skillLine,
  badge: plains.skillBadge,
  badgeLow: "#4A2322",
  on: plains.skillLineOn,
  up: "#7DD87F",
  down: "#FFB4A6",
  track: "rgba(0, 0, 0, 0.28)",
  hp: "#E0514F",
} as const;

/** The four Ultimates and their button: Arcane Beam, Gale Arrow, Rage and Shadow Veil. */
export const ultimates = {
  meter: "#FFD43B",
  meterTrack: "rgba(20, 16, 34, 0.55)",
  meterGlow: "rgba(255, 212, 59, 0.55)",
  face: "#2C2342",
  faceFull: "#4A2E12",
  meterOn: "#7FE3FF",
  beamCore: "#FDF6FF",
  beam: "#C79BFF",
  beamGlow: "rgba(181, 124, 255, 0.35)",
  beamGround: "rgba(181, 124, 255, 0.22)",
  beamSpark: "#E9D6FF",
  galeLane: "rgba(198, 240, 255, 0.2)",
  galeEdge: "rgba(198, 240, 255, 0.75)",
  wind: "rgba(220, 248, 255, 0.85)",
  windSoft: "rgba(220, 248, 255, 0.35)",
  galeShaft: "#E7F7FF",
  galeHead: "#8FD8F5",
  galeTrail: "rgba(143, 216, 245, 0.45)",
  rage: "rgba(230, 52, 38, 0.45)",
  rageEdge: "rgba(255, 92, 60, 0.9)",
  rageCore: "rgba(255, 140, 70, 0.5)",
  ember: "#FF8A3D",
  veilSmoke: "rgba(52, 28, 96, 0.5)",
  veilWisp: "rgba(214, 204, 255, 0.85)",
  veilEdge: "rgba(150, 110, 210, 0.7)",
} as const;

// Midtones sampled across the stage, before the bright pools and dark edges.
export const floorColours = {
  garden: "#74AD86",
  backyard: "#8EB27F",
  beach: "#C9BFA0",
  campfire: "#3B5851",
  cafe: "#B2987D",
  chapel: "#AE9B7D",
  library: "#796559",
  home: "#A58465",
};

/** The skills' grand effects, each tint from its darkest to its brightest. scripts/plains-grand.mjs paints with them. */
export const grandTints = {
  fire: ["#7A1606", "#FF5A14", "#FFC65C", "#FFF6DC"],
  gold: ["#5E2204", "#FF8A12", "#FFD766", "#FFF8DE"],
  wind: ["#0C5A50", "#3FD9A4", "#B8FFE0", "#FFFFFF"],
  shadow: ["#1C0A38", "#7A35EE", "#C99BFF", "#F6ECFF"],
  arcane: ["#12164F", "#4A6BFF", "#A9C8FF", "#F3F7FF"],
  storm: ["#0B3A5C", "#19B8F0", "#A8F1FF", "#FFFFFF"],
  holy: ["#5F5210", "#E9C93A", "#FFF0A0", "#FFFFFF"],
  crimson: ["#4A0612", "#F0283C", "#FF9A7A", "#FFF0E6"],
  dust: ["#8D7A64", "#CDBBA2", "#E6DAC6", "#FFFFFF"],
} as const;
