import Ionicons from "@expo/vector-icons/Ionicons";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Image, Platform, Pressable, StyleSheet, Text, View, type GestureResponderEvent, type ImageSourcePropType, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { Gesture, GestureDetector, type GestureTouchEvent } from "react-native-gesture-handler";
import Reanimated, { useAnimatedStyle, useReducedMotion, type AnimatedStyle, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FocusedStatusBar } from "@/components/games/FocusedStatusBar";
import { Sideways, useSideways } from "@/components/games/Sideways";
import { GoldCoin } from "@/components/games/GoldCoin";
import { coinCount } from "@shared/coins";
import { allMaxed, learnedOf, pointsLeft } from "@shared/plainsSkills";
import { artOf, atSignpost, buried, friendInTrouble, leapLanding, DRAIN_SHOWN_MS, flightOf, flyHigh, onRoof, ROOF_HIGH, expToNext, facesCamera, galeLength, gaitLift, gaitTilt, hasFence, hasMeadow, hasSky, hawkHeight, isBossKind, isMiniKind, plainKind, isDungeon, isPlainsMap, KNOCK_MS, MAX_LEVEL, maxHp, MONSTERS, PLAINS, PORTAL_STAND_MS, portalAt, questMark, questProgressText, QUESTS, recommendedLabel, settledProgress, shutGateAt, SPAWN_MS, STOMP_RADIUS, stompOf, stompWindupOf, moveLasts, moveSpecFor, swingMs, tooLowFor, treesOf, walksInAtAnyLevel, type PlainsMap, type QuestId, type QuestMark, type QuestState, type Signpost } from "@shared/plains";
import type { MapBox } from "@shared/plainsLayout";
import { learnedCooldownOf, type HawkSkill, castLevelOf, castName, chargeGrowth, isChargeSkill, isHavenSkill, isJobSkillId, isLeapSkill, leapOf, type LeapSkill, jobOf, jobRadius, jobSkillsWaiting, jobSkillLevel, jobSlotsOf, classLearnedOf, stormWall, type CastSkill } from "@shared/plainsJobs";
import { slotsFor } from "@shared/plainsHud";
import type { SeenFighter, SeenMonster } from "@shared/plainsRoom";
import { circlingOf, hawkFlight, NO_FLIGHT, peckersOf } from "./hawks";
import { DUNGEON_DOOR, dungeonFrom, isDungeonPlace, type DungeonDoor, type DungeonPlace, type EmoteId, type Look } from "@shared/world";
import { garden, gold, hud, plains as colours, tiles } from "../palette";
import { HpBar, LABEL_TO_HP_BAR, useHpDrain } from "./HpBar";
import { HurtEdge } from "./HurtEdge";
import { HURT_MS } from "./hurtLook";
import { corpseShare, hurtShown, ownDrop, takeShare } from "./hpDrain";
import { hpShare } from "./overheadHp";
import { depthOf, inView, originCamera, plainsCamera, plainsSight, sightAround, sightCell, sightOf, TILT, type PlainsCamera } from "./plainsCamera";
import { IS_STAGING } from "@/lib/staging";
import { useBatterySaver, useWorldSetting } from "../settings";
import { reachRingBox, reachRingOf } from "./reachRing";
import { bossNear, bossSightOf, type BossSight } from "../worldMusic";
import { FIREBALL_BURST_MS, FIREBALL_FLIGHT_MS, isGroundZone, zoneLasts } from "./fieldEffects";
import { BANNER_MS, usePlainsRoom, type Effect, type FieldView } from "./usePlainsRoom";
import { keysAimNow } from "./groundAim";
import { aimsLine, lineHeld } from "./lineAim";
import { snowShare } from "./lighting";
import { Birds, birdsFlying, Butterflies, Ground, Plants, Snowfall } from "./Scenery";
import { WorldMapCard, type Teleport } from "./WorldMapCard";
import { QuestCard, QuestsTab } from "./QuestCard";
import { FighterCard } from "./FighterCard";
import { ClassNotice } from "./ClassNotice";
import { classNoticeDue } from "@shared/plainsClassNotice";
import { PARTY_PANEL_HEIGHT, PartyAskCard, PartyCard, PartyPanel, partyActionFor, usePartyControls, type PartyShown } from "./PartyPanel";
import { weaponLook } from "./gearLook";
import { GEAR, gearSeen } from "@shared/plainsGear";
import { ClawShot, CritSpark, FireballShot, RainCharge, SHOT_MS, StompDust, STOMP_DUST_MS, ZoneFx } from "./ClassFx";
import { LeapAim } from "./WarriorFourthFx";
import { SanctuaryAim } from "./MageFx";
import { BurnFlare, FLARE_MS, SaveBurst } from "./MageLayer3Fx";
import { PinMark, StarAim } from "./ArcherFx";
import { HushMark, NailMark, StarfallAim, StompWave, StormWallAim } from "./ArcherLayer3Fx";
import { FlyingHawk, SpotMark } from "./ArcherFourthFx";
import { BarbMark, BarbTear, TEAR_MS } from "./RogueLayer3Fx";
import { ShatterRing, STAGGER_MS, THORN_MS, ThornFlash } from "./WarriorLayer3Fx";
import { DazedStars } from "./WarriorFx";
import { CHIRP_MS, chirpAge } from "./chirp";
import { ChirpMarks } from "./ChirpMarks";
import { doorsShut, isTrainDoor, type DoorWaits } from "./trainDoors";
import { TrainDoors, TrainDoorway } from "./TrainDoorArt";
import { aimsCircle } from "@shared/plainsGroundAim";
import { ROLL_KNEEL } from "./classPoses";
import { GearThumb } from "./GearThumb";
import { PotionIcon } from "./PotionIcon";
import { POTION_IDS, POTIONS, RED_POTION, slotPotionOf, type PotionId } from "@shared/plainsPotions";
import { FieldsCard } from "./FieldsCard";
import { FighterArt, sameFighterArt, type FighterArtProps } from "./FighterArt";
import { artClock, crowdPose } from "./artClock";
import { FlyingArrow } from "./FlyingArrow";
import { flyerBob, RESTING_WINGS, wingScale } from "./flyerLook";
import { MonsterArt, type MonsterMotion, type MonsterState, MovingMonsterArt } from "./MonsterArt";
import { THROW_FOLLOW_MS } from "./monsterPose";
import { TapBox } from "./TapBox";
import { PopIn } from "./PopIn";
import { ATTACK_EDGE, ATTACK_SIZE, BAG_BOTTOM, BAG_BOX, BAG_HEIGHT, BARS_BOTTOM, BARS_CLEAR, barsSpan, fitSpots, LABEL_HEIGHT, LABEL_WIDTH, labelSpot, dotInBoard, MAP_NAME_HEIGHT, MINIMAP_CORNER, MINIMAP_RIM, minimapLayout, NOTICE_GAP, noticeSpot, portalInView, POTION_RING_SIZE, SHOP_EDGE, SKILL_BOX_SIZE, SKILL_ICON_SIZE, SKILL_RING_SIZE, SKILL_RINGS, ULTIMATE_KEY, ULTIMATE_SIZE, sightInBoard, type ButtonRow, type HudScreen } from "./hudLayout";
import { HudEditor } from "./HudEditor";
import { UltimateButton } from "./UltimateButton";
import { ultimateOf } from "@shared/plainsUltimates";
import { ArcaneBeam, GaleArrowFx, LaneAim, ORB_LANE, GaleGather, galeLastsMs } from "./UltimateFx";
import { CROWD_FADED, fadeFor, gapToBox } from "./fade";
import { questsThisKillCounts, trackedQuests, type KillCount } from "./killCount";
import { everyMs, gatedFrames, newFrames, perFrame, sameEntries, sameList, useEveryFrame, useFrame, type Frames } from "./frames";
import { useDrawn, useEasedFrame, useTicked } from "./drawn";
import type { Id } from "../../../convex/_generated/dataModel";
import { Tree, treeFade, treeReach, treeTall } from "./Tree";
import { Fence } from "./Fence";
import { caveFieldOf } from "./caveLight";
import { Crystals, DarkGround, useDark, type Dark } from "./Dark";
import { MoodPools, MoodProvider, MoodAir, LitBody, moodArtOf, useDusk, useMapMood, useMood, type Mood } from "./Mood";
import { birdsStandOut } from "./plainRed";
import { UpdateToPlay } from "./UpdateToPlay";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";

import { GrandFx } from "./GrandFx";
import { shakeOf } from "./grand";
import { FIELD_ART, MONSTER_ART as ART, SPOIL_ART, SPOIL_ASPECT } from "./plainsArt";
import { ArtImage } from "./ArtImage";
import { KiteString, moveAim, MoveMark, MoveShot, poseClock } from "./MoveFx";
import { Trains } from "./Trains";
import { EngineRails } from "./EngineRails";
import { DownRings, OtherRooms, TempleHud, TempleRun } from "./Temple";
import { templeSignSpot } from "./templeSign";
import { DUNGEON_COPY } from "@shared/plainsDungeonCopy";
import { BobbingSignpostMark } from "./SignpostMark";
import { LEVEL_UP_MS, LevelUpBurst } from "./LevelUpBurst";
import { CooldownPie, SkillTrail, TRAIL_MS } from "./SkillFx";
import { SkillsBody } from "./SkillsCard";
import { MenuPanel, PanelInsets } from "./MenuPanel";
import { questsReadyIn } from "./questMaps";
import type { MenuTab } from "./MenuTabs";
import { SettingsTab } from "./SettingsTab";
import { ReactionsCard } from "./ReactionsCard";
import { overHeadOf, talkerOf, talkUntil, type Talker } from "./overHead";
import { Tag } from "../Person";
import { useWebFocusTrap } from "../Overlays";
import { SKILL_ICONS } from "./skillIcons";
import { COOLING_ICON_OPACITY, cooldownLeft } from "./skillReady";
import { ReadyBorder, ReadyHalo, ReadyIcon, useReadyFlash } from "./ReadyFlash";
import { touchOf, unturnedTouches } from "./touches";
import { BODY_REACH, bodyGap, fieldTap, onBody, unmodified } from "./fieldTap";
import { PersonShade } from "./FootShade";
import { KEEPER_TAP, KeeperArt } from "./KeeperArt";
import { FountainHeal, FountainHp } from "./FountainHp";
import { HEALING_SPOTS, healingSpotAt } from "@shared/plainsFountain";
import { fieldKeeperIn as keeperIn } from "@shared/plainsShops";
import { offButton, touchAsk, withOff } from "./skillQueue";
import { KeysCard } from "../KeysCard";
import { closeTopmost, drinksPotion, swallowsHeldPress, fighterPanelOf, keyOutcome, moveOf, playKeysFree, shortcutOf, skillSlotOf, steersOrAttacks, typingIn, type KeyPanel, type Shortcut } from "../webKeys";
import { currentBindings, keyCapturing, keyLabel, keyName, SKILL_ACTIONS } from "../keyBindings";
import { useKeyBindings } from "../useKeyBindings";
import { ShopArea, ShopTraded } from "../shopArea";
import { playEffect } from "../effects";

/** How high on a monster a burn's flames start, in units. */
const FLARE_RISE = 0.35;

const PORTAL_ART = require("../../../assets/images/plains/lit/portal.png") as ImageSourcePropType;

const STICK_RADIUS = 50;
const TAP_SLOP = 10;
const DAMAGE_MS = 800;
const SPOIL_FLY_MS = 650;
const SPOIL_BAG_MS = 300;
const BAG_CENTRE = 28;
const LEVEL_CHIP_RISE = 8;
const LEVEL_CHIP_PAD = 6;
const LEVEL_CHIP_HEADROOM = LEVEL_CHIP_RISE + (44 - 16) / 2;
const LABEL_MS = 1500;
const TOP_BUTTONS = 4;
/** How many tiles off an overlay starts to fade as you (or a snail) come near it. */
const OVERLAY_NEAR = 1.5;
/** How far up from the bottom edge the HP and EXP bars reach: the camera keeps the player above them. */
const CORPSE_MS = 700;
const MONSTER_REACH = 1;
const MONSTER_TALL = 2.2;
const FIGHTER_REACH = 6;
const EXP_FEED_MS = 1500;
const CLAIM_REWARD_MS = 1400;

type Props = {
  map: PlainsMap;
  look: Look;
  onLeave: (failed: () => void) => void;
  onTravel: (to: PlainsMap | DungeonDoor, failed: () => void, how: "portal" | "teleport") => void;
  from?: string | null;
  /** The World room's instance: the room copy to open first. */
  instance?: number;
  onExit: () => void;
  onDepart?: () => void;
  onDrawn?: () => void;
  chatLog: ReactNode;
  /** Opens the chat box (Q17: chat in every map); the World draws it over the bottom of the field. */
  onChat?: () => void;
  backAsked?: boolean;
  onBackSeen?: () => void;
  /** Opens the World's person card for someone tapped in the field (their card's Profile button). */
  onProfile?: (memberId: Id<"worldMembers">, name: string) => void;
  placeCounts?: Readonly<Record<string, number>>;
  talkers?: readonly Talker[];
  talkNow?: () => number;
  onReact?: (id: EmoteId) => void;
  covered?: boolean;
  chatOpen?: boolean;
  /** Opens the shop of the keeper standing in this map (Daniel Kim in The Outpost). */
  onShop?: () => void;
  /** The shop panel, drawn over the field while it is open. */
  shop?: ReactNode;
};

type Joystick = { finger: number; x: number; y: number; dx: number; dy: number; moved: boolean };

type SidewaysView = ReturnType<typeof useSideways>;

const closedTitle = (status: "denied" | "unavailable" | "replaced", title: string) => {
  if (status === "denied") return `${title} isn't open to you right now.`;
  if (status === "replaced") return `You're in ${title} on another device or tab.`;
  return `${title} can't be reached from this app.`;
};

export const PlainsView = (props: Props) => {
  const sideways = useSideways(true);
  return (
    <Sideways turned={sideways.turned}>
      {/* No status bar over a phone's field, where it would lie over the minimap's corner: drawn turned, an upright
          one ran down the minimap's side with its icons on their sides (Daniel, 16 Dec). An iPad keeps its own: the
          minimap's board starts below it. */}
      <FocusedStatusBar hidden={sideways.turned || !(Platform.OS === "ios" && Platform.isPad)} animated />
      <PlainsField {...props} sideways={sideways} />
    </Sideways>
  );
};

const leadsOut = (map: PlainsMap, to: string): DungeonDoor | null => (isDungeonPlace(map) && DUNGEON_DOOR[map] === to ? DUNGEON_DOOR[map] : null);

const PlainsField = ({ map, look, onLeave, onTravel, from = null, instance, onExit, onDepart, onDrawn, chatLog, onChat, covered = false, chatOpen = false, backAsked = false, onBackSeen, onProfile, placeCounts, talkers = NO_TALKERS, talkNow = Date.now, onReact, onShop, shop, sideways }: Props & { sideways: SidewaysView }) => {
  const safe = useSafeAreaInsets();
  const insets = sideways.insets ?? safe;
  const turnedRef = useRef(sideways.turned);
  const { width: screenWidth, height: screenHeight } = sideways.screen;
  // Daniel, 10 Dec: the shop opens at the top of the field, over the chat log, not below the World's top bar.
  const shopArea = useMemo(
    () => ({ width: sideways.turned ? screenHeight : screenWidth, height: sideways.turned ? screenWidth : screenHeight, top: SHOP_EDGE + insets.top, bottom: Math.max(insets.bottom, 12) }),
    [sideways.turned, screenWidth, screenHeight, insets.top, insets.bottom],
  );
  const [laid, setLaid] = useState({ width: 0, height: 0 });
  const size = useMemo(() => ({ ...laid, map }), [laid, map]);
  const [leaving, setLeaving] = useState(false);
  const leavingRef = useRef(false);
  const flushRef = useRef<() => Promise<void>>(() => Promise.resolve());
  const rejoinRef = useRef<() => void>(() => undefined);
  const stayed = useCallback(() => {
    leavingRef.current = false;
    setLeaving(false);
    rejoinRef.current();
  }, []);
  const leave = useCallback(() => {
    if (leavingRef.current) return;
    onBackSeen?.();
    leavingRef.current = true;
    setLeaving(true);
    onDepart?.();
    void flushRef.current().then(() => onLeave(stayed));
  }, [onLeave, onBackSeen, onDepart, stayed]);
  const through = useCallback(
    (to: string) => {
      const place = isPlainsMap(to) ? to : leadsOut(map, to);
      if (!place) return leave();
      if (leavingRef.current) return;
      leavingRef.current = true;
      setLeaving(true);
      onDepart?.();
      void flushRef.current().then(() => onTravel(place, stayed, "portal"));
    },
    [leave, map, onTravel, onDepart, stayed]
  );
  const leadsTo = dungeonFrom(map);
  const [minimapSize] = useWorldSetting("plainsMinimap");
  const [autoLockSetting] = useWorldSetting("plainsAutoLock");
  const [menu, setMenu] = useState<MenuTab | null>(null);
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const [askLeave, setAskLeave] = useState(false);
  const [questsOpen, setQuestsOpen] = useState<PlainsMap | null>(null);
  const [fighterOpen, setFighterOpen] = useState<string | null>(null);
  const [skillHeld, setSkillHeld] = useState<string | null>(null);
  const [offKeys, setOffKeys] = useState<ReadonlySet<string>>(() => new Set());
  const markOff = useCallback((key: string, off: boolean) => setOffKeys((was) => withOff(was, key, off)), []);
  const progress = useQuery(api.plains.mine, {});
  const game = usePlainsRoom(map, through, autoLockSetting === "on", from, instance);
  const party: PartyShown | null | undefined = useQuery(api.plainsParty.mine, {});
  const [partyOpen, setPartyOpen] = useState(false);
  const partyControls = usePartyControls(game);
  const { refreshParty } = game;
  const partyKey = party === undefined ? null : party === null ? "none" : `${party.id}:${party.leader}:${party.members.map((m) => m.userId).join(",")}`;
  const { frames, setStick, setAimKeys, setAttack, lockOnto, drink, flush, pressSkill, releaseSkill, holdLine, relearn } = game;
  const joined = useFrame(frames, (view) => view !== null);
  const cantOpen = game.status === "denied" || game.status === "outdated" || game.status === "unavailable" || game.status === "replaced";
  useEffect(() => {
    if (joined || cantOpen) onDrawn?.();
  }, [joined, cantOpen, onDrawn]);
  useEffect(() => {
    if (joined && partyKey !== null) refreshParty();
  }, [joined, partyKey, refreshParty]);
  const { regear } = game;

  const myLevel = useFrame(frames, (view) => view?.me.level ?? null);
  const myJob = useFrame(frames, (view) => view?.me.job) ?? jobOf(progress?.job);
  const myUltimate = ultimateOf(myJob ?? undefined);
  const ultimateRef = useRef(myUltimate);
  const stillFlash = useBatterySaver();
  // The Caverns: dark, with lights (docs/plains/plans/caverns.md). Null on every other map.
  const caveField = useMemo(() => caveFieldOf(map, FIELD_ART[map]), [map]);
  const stalled = useFrame(frames, (view) => view?.stalled ?? false);
  const learned = learnedOf(progress?.skills);
  const classed = jobOf(progress?.job);
  const jobLearned = classLearnedOf(progress?.jobSkills, progress?.jobUpgrades, classed, progress?.classRanks);
  const savedHud = progress && "hud" in progress ? progress.hud : undefined;
  const slotPotion = slotPotionOf(progress?.potionSlot);
  const hudSlots = slotsFor(learned, savedHud);
  const slots: (CastSkill | null)[] = classed ? jobSlotsOf(jobLearned) : hudSlots;
  const [editingHud, setEditingHud] = useState(false);
  const editingRef = useRef(false);
  const slotsRef = useRef(slots);
  const skillsWaiting = !progress ? 0 : classed ? jobSkillsWaiting(settledProgress(progress).level, classed, jobLearned) : allMaxed(learned) ? 0 : pointsLeft(settledProgress(progress).level, learned);
  const leaveOpen = askLeave || (backAsked && !game.defeated);
  const stay = () => {
    setAskLeave(false);
    onBackSeen?.();
  };
  const leaveBy = (then: () => void, depart = false, away = false) => {
    if (leavingRef.current) return;
    onBackSeen?.();
    leavingRef.current = true;
    setLeaving(true);
    setAskLeave(false);
    if (depart) onDepart?.();
    // Saved in full, like walking out through the portal: leaving loses no EXP (Daniel, 4 Dec).
    void flush(away).then(then);
  };
  // The World map's teleport (Daniel, 4 Dec): the room saves you and says yes, or no while a snail hurt you lately.
  const teleport: Teleport = {
    level: myLevel,
    attacked: game.attacked,
    go: async (to) => {
      if (leavingRef.current) return "failed";
      onBackSeen?.();
      leavingRef.current = true;
      setLeaving(true);
      const answer = await game.teleport(to);
      if (answer === false || answer === "level" || answer === "failed") {
        stayed();
        return answer === false ? "attacked" : answer;
      }
      onDepart?.();
      if (!isPlainsMap(to)) onLeave(stayed);
      else onTravel(to, stayed, "teleport");
      return "ok";
    },
  };
  const sign = PLAINS[map].signpost;
  const signMark: QuestMark = sign && progress ? questMark(progress.quests ?? {}, sign.quests, game.kills.unsavedBy) : null;
  const rightEdge = Platform.OS === "ios" ? (insets.right + ATTACK_EDGE) / 2 : insets.right + ATTACK_EDGE;
  const hudScreen: HudScreen = useMemo(() => ({ width: size.width, height: size.height, rightEdge, insets: { top: insets.top, bottom: insets.bottom } }), [size.width, size.height, rightEdge, insets.top, insets.bottom]);
  const savedSpots = savedHud?.spots;
  const spots = useMemo(() => fitSpots(savedSpots, hudScreen), [savedSpots, hudScreen]);
  const bars = barsSpan(size.width, rightEdge);
  const bagRight = size.width - bars.left - bars.width;
  useEffect(() => {
    flushRef.current = flush;
    rejoinRef.current = game.rejoin;
  });
  const [stickShown] = useState(() => newFrames<Joystick>());
  const [mapOpen, setMapOpen] = useState(false);
  const [bagOpen, setBagOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const underPanel = mapOpen || bagOpen || keysOpen || menu !== null || questsOpen !== null;
  const [light] = useWorldSetting("plainsLight");
  const unlit = IS_STAGING && light === "off";
  const mapMood = useMapMood(map, frames, stillFlash, !covered && !underPanel && !unlit);
  const mood = unlit ? null : mapMood;
  const dark = useDark(caveField, stillFlash, !stillFlash, mood);
  const fighterPanel = () => {
    const view = frames.get();
    return fighterPanelOf(fighterOpen, view?.me.id ?? null, fighterOpen !== null && fighterIn(view, fighterOpen) !== null);
  };
  const stuck = covered || game.defeated !== null || cantOpen || leaving;
  const partyShown = Boolean(party && partyOpen);
  const keyBusy = stuck || leaveOpen || questsOpen !== null || partyShown || reactionsOpen;
  const panelNow = (): KeyPanel | null => (keysOpen ? "keys" : mapOpen ? "map" : bagOpen ? "bag" : (menu ?? fighterPanel()));
  const onShortcut = (shortcut: Shortcut) => {
    if (chatOpen) return false;
    if (shortcut === "close")
      return (
        !covered &&
        !leaving &&
        closeTopmost([
          [leaveOpen, stay],
          [mapOpen, () => setMapOpen(false)],
          [bagOpen, () => setBagOpen(false)],
          [menu !== null, () => setMenu(null)],
          [keysOpen, () => setKeysOpen(false)],
          [questsOpen !== null, () => setQuestsOpen(null)],
          [fighterPanel() !== null, () => setFighterOpen(null)],
          [partyShown, () => setPartyOpen(false)],
          [reactionsOpen, () => setReactionsOpen(false)],
          [!stuck, () => setMenu("settings")],
        ])
      );
    const outcome = keyOutcome(shortcut, panelNow(), keyBusy);
    if (!outcome) return false;
    if ("chat" in outcome) {
      onChat?.();
      return onChat !== undefined;
    }
    const opening = "open" in outcome;
    const panel = opening ? outcome.open : outcome.close;
    if (panel === "map") setMapOpen(opening);
    else if (panel === "bag") setBagOpen(opening);
    else if (panel === "keys") setKeysOpen(opening);
    else if (panel === "card" || panel === "fighter") setFighterOpen(opening ? (frames.get()?.me.id ?? null) : null);
    else setMenu(opening ? panel : null);
    return true;
  };
  const shortcutRef = useRef(onShortcut);
  const playFree = () => playKeysFree(keyBusy, panelNow());
  const playFreeRef = useRef(playFree);
  // Chat opened by mouse takes play too, though no key reaches it: an orb key held under it casts nothing (CodeRabbit on #1033).
  const orbFree = () => !chatOpen && playFree();
  const orbFreeRef = useRef(orbFree);
  const drinkSlot = () => drink(slotPotion);
  const drinkRef = useRef(drinkSlot);
  const leaveBox = useWebFocusTrap(leaveOpen);
  const defeatBox = useWebFocusTrap(game.defeated !== null);
  const joystick = useRef<Joystick | null>(null);
  const taps = useRef(new Map<number, { x: number; y: number }>());
  const bottomClear = BARS_CLEAR + insets.bottom + (party ? PARTY_PANEL_HEIGHT : 0);
  const signFade = (view: FieldView, box: Box) => {
    const cam = camFor({ ...size, map }, view, bottomClear);
    return cam ? templeSignFade(cam, view, box) : 1;
  };
  const stageRef = useRef({ width: 0, height: 0, map, bottomClear });
  useEffect(() => {
    stageRef.current = { ...size, bottomClear };
    turnedRef.current = sideways.turned;
    slotsRef.current = slots;
    ultimateRef.current = myUltimate;
    editingRef.current = editingHud;
    shortcutRef.current = onShortcut;
    playFreeRef.current = playFree;
    orbFreeRef.current = orbFree;
    drinkRef.current = drinkSlot;
  });
  const camNow = useCallback(() => camFor(stageRef.current, frames.get(), stageRef.current.bottomClear), [frames]);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const held = new Set<string>();
    const heldSkills = new Map<string, string>();
    const pressedAt = new Map<string, number>();
    /** The orb each key down holds, as it was when pressed (`holdLine`). */
    const heldLines = new Map<string, CastSkill>();
    const keyOf = (event: KeyboardEvent) => keyName(event.key);
    const slotIdOf = (key: string) => {
      if (key === currentBindings().ultimate) return ULTIMATE_KEY;
      return SKILL_KEYS[skillSlotOf(key)] ?? null;
    };
    const skillIn = (slotId: string) => (slotId === ULTIMATE_KEY ? ultimateRef.current : slotsRef.current[SKILL_KEYS.indexOf(slotId)]);
    // Whether the movement keys walk the held skill's ring instead of you (keysAimNow in groundAim.ts has the rules).
    const keysAim = () => {
      const view = frames.get();
      if (!view) return false;
      const charging = view.skills.charging === null ? null : (view.skills.charged ?? "pierce");
      const presses = [...heldSkills.entries()].flatMap(([key, slotId]) => {
        const skill = skillIn(slotId);
        return skill ? [{ skill, at: pressedAt.get(key) ?? 0, cooling: coolingLeft(view, skill) > 0 }] : [];
      });
      return keysAimNow(charging, presses, view.skills.aimLocked, Date.now());
    };
    let wasAiming = false;
    const apply = () => {
      let x = 0;
      let z = 0;
      for (const key of held) {
        const dir = moveOf(key);
        if (dir) {
          x += dir[0];
          z += dir[1];
        }
      }
      const length = Math.hypot(x, z);
      const dir = length > 0 ? { x: x / length, z: z / length } : null;
      const aiming = keysAim();
      wasAiming = aiming;
      setAimKeys(aiming ? dir : null);
      setStick(aiming ? null : dir);
      setAttack(held.has(currentBindings().attack));
    };
    const down = (event: KeyboardEvent) => {
      const key = keyOf(event);
      // Typing in chat isn't playing: the letters and spaces go to the text box, and the fighter stops (Greptile on #764).
      if (typingIn(event.target) || editingRef.current || keyCapturing()) {
        dropLines();
        if (held.size > 0) {
          held.clear();
          apply();
        }
        return;
      }
      if (swallowsHeldPress(key, event.repeat, playFreeRef.current())) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const shortcut = shortcutOf(event, "plains");
      if (shortcut) {
        if (event.repeat || event.defaultPrevented || !shortcutRef.current(shortcut)) return;
        event.preventDefault();
        event.stopPropagation();
        clear();
        return;
      }
      if (!playFreeRef.current()) return;
      if (unmodified(event) && key === currentBindings().potion) {
        event.preventDefault();
        event.stopPropagation();
        if (drinksPotion(event)) drinkRef.current();
        return;
      }
      const slotId = unmodified(event) ? slotIdOf(key) : null;
      if (slotId !== null) {
        event.preventDefault();
        event.stopPropagation();
        if (event.repeat) return;
        heldSkills.set(key, slotId);
        pressedAt.set(key, Date.now());
        setSkillHeld(slotId);
        const skill = skillIn(slotId);
        // Arcane Orb casts on letting go, so its hold can show where it rolls (`aimsLine`). The orb held is kept with the
        // key: a slot that changes mid-hold neither casts its new skill nor leaves the old lane drawn (CodeRabbit on #1033).
        if (skill && aimsLine(skill)) {
          heldLines.set(key, skill);
          holdLine(`key:${key}`, skill);
        } else if (skill) pressSkill(skill);
        apply();
        return;
      }
      if (!steersOrAttacks(event)) return;
      event.preventDefault();
      event.stopPropagation();
      held.add(key);
      apply();
    };
    const up = (event: KeyboardEvent) => {
      const key = keyOf(event);
      // macOS sends no keyup for a key let go while Cmd is down: an orb key still held then would keep its lane for good.
      if (event.key === "Meta") dropLines();
      const slotId = heldSkills.get(key);
      if (slotId !== undefined) {
        event.preventDefault();
        heldSkills.delete(key);
        pressedAt.delete(key);
        setSkillHeld((was) => (was === slotId ? null : was));
        const skill = skillIn(slotId);
        const orb = heldLines.get(key);
        if (orb !== undefined) {
          heldLines.delete(key);
          holdLine(`key:${key}`, null);
          // Cast only what the lane showed, and only if play wasn't taken away meanwhile (a menu, chat, the HUD editor).
          if (skill === orb && !editingRef.current && orbFreeRef.current() && !typingIn(event.target) && !keyCapturing()) pressSkill(orb);
        } else if (skill) releaseSkill(skill, editingRef.current);
      }
      if (held.has(key)) event.preventDefault();
      // Keys still down when the HUD editor opened mustn't steer or attack under it once one comes up.
      if (editingRef.current) held.clear();
      else held.delete(key);
      apply();
    };
    // An orb key's hold ends without a cast: its lane goes (Fable on #1033: under the HUD editor, in chat, a lost keyup).
    const dropLines = () => {
      for (const key of heldLines.keys()) {
        const slotId = heldSkills.get(key);
        heldSkills.delete(key);
        pressedAt.delete(key);
        setSkillHeld((was) => (was === slotId ? null : was));
        holdLine(`key:${key}`, null);
      }
      heldLines.clear();
    };
    const clear = () => {
      held.clear();
      apply();
      dropLines();
      for (const slotId of heldSkills.values()) {
        const skill = skillIn(slotId);
        if (skill) releaseSkill(skill, true);
      }
      heldSkills.clear();
      pressedAt.clear();
      setSkillHeld(null);
    };
    // What happens between key presses moves the keys between you and the ring: a charge from a skill button, a charge
    // the room ends while its key is still down, a lock gained or lost mid-hold, a pressed key whose charge never came.
    const unhear = frames.subscribe(() => {
      // The HUD editor, a menu or chat taking play away ends an orb key's hold: letting go then casts nothing.
      if (editingRef.current || !orbFreeRef.current()) dropLines();
      const aiming = keysAim();
      if (aiming === wasAiming) return;
      // With no key down there's nothing to move, and a touch stick on the web mustn't be let go of.
      if (held.size > 0) apply();
      else wasAiming = aiming;
    });
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      unhear();
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, [setStick, setAimKeys, setAttack, pressSkill, releaseSkill, holdLine, frames]);

  const showStick = useCallback((next: Joystick | null) => {
    joystick.current = next;
    stickShown.set(next ? { ...next } : null);
  }, [stickShown]);
  const monsterAt = useCallback((x: number, y: number) => {
    const view = camNow();
    const frame = frames.get();
    if (!view || !frame) return null;
    let best: SeenMonster | null = null;
    let bestGap = Infinity;
    for (const m of frame.monsters) {
      // A mole under ground can't be locked on to: tapping its mound picks nothing. Nor can the Crystal Spider on the roof.
      if (m.sealed || buried(m, frame.now) || onRoof(m, frame.now)) continue;
      const spot = monsterTapSpot(view, m, frame.now);
      const gap = Math.hypot(spot.x - x, spot.y - y);
      if (gap < spot.r && gap < bestGap) {
        best = m;
        bestGap = gap;
      }
    }
    return best;
  }, [camNow, frames]);
  const fighterAt = useCallback((x: number, y: number) => {
    const view = camNow();
    if (!view) return null;
    let best: SeenFighter | null = null;
    let bestGap = BODY_REACH * view.k;
    let tagged = false;
    for (const f of frames.get()?.others ?? []) {
      const foot = view.project([f.x, 0, f.z]);
      const onTag = Math.abs(foot.x - x) <= NAME_TAG_HALF_WIDTH && Math.abs(foot.y - 1.9 * view.k + NAME_TAG_HALF_HEIGHT - y) <= NAME_TAG_HALF_HEIGHT + 6;
      const gap = onTag ? 0 : bodyGap(view, f, x, y);
      if (gap < bestGap) {
        best = f;
        bestGap = gap;
        tagged = onTag;
      }
    }
    return best ? { fighter: best, tagged } : null;
  }, [camNow, frames]);
  // Daniel, 5 Dec: a tap never walks you in the Plains. A signpost opens its quests, a monster is locked on to with
  // one tap, another player opens their card, and the ground only lets go of a lock.
  const tapAt = useCallback(
    (x: number, y: number) => {
      const view = camNow();
      const me = frames.get()?.me;
      const fighter = fighterAt(x, y);
      const tap = fieldTap({
        sign: signpostAt(view, map, x, y),
        keeper: onShop !== undefined && keeperAt(view, map, x, y),
        fighter: fighter ? { id: fighter.fighter.id, tagged: fighter.tagged } : null,
        monster: monsterAt(x, y)?.id ?? null,
        me: view !== null && me !== undefined && onBody(view, me, x, y),
        onStickSide: x < stageRef.current.width / 2,
        locked: me?.lockedOn !== null && me?.lockedOn !== undefined,
      });
      if (!tap) return;
      if ("quests" in tap) setQuestsOpen(tap.quests.quests);
      else if ("shop" in tap) onShop?.();
      else if ("fighter" in tap) setFighterOpen(tap.fighter);
      else if ("mine" in tap) setFighterOpen(me?.id ?? null);
      else lockOnto(tap.lock);
    },
    [lockOnto, map, monsterAt, fighterAt, camNow, setQuestsOpen, setFighterOpen, frames, onShop]
  );
  const touchesDown = useCallback(
    (event: GestureTouchEvent) => {
      const view = stageRef.current.width > 0 ? stageRef.current : null;
      const { changed } = unturnedTouches(event, turnedRef.current, view?.height ?? 0);
      for (const touch of changed) {
        const inCorner = view !== null && touch.x < view.width / 2 && touch.y > view.height / 2;
        if (inCorner && joystick.current === null) showStick({ finger: touch.id, x: touch.x, y: touch.y, dx: 0, dy: 0, moved: false });
        else taps.current.set(touch.id, { x: touch.x, y: touch.y });
      }
    },
    [showStick]
  );
  const touchesMove = useCallback(
    (event: GestureTouchEvent) => {
      const { all, changed } = unturnedTouches(event, turnedRef.current, stageRef.current.height);
      const held = joystick.current;
      const touch = held ? touchOf([all, changed], held.finger) : null;
      if (held && touch) {
        let dx = touch.x - held.x;
        let dy = touch.y - held.y;
        const length = Math.hypot(dx, dy);
        const moved = held.moved || length > TAP_SLOP;
        if (length > STICK_RADIUS) {
          dx = (dx / length) * STICK_RADIUS;
          dy = (dy / length) * STICK_RADIUS;
        }
        showStick({ ...held, dx, dy, moved });
        if (moved) setStick({ x: dx / STICK_RADIUS, z: dy / STICK_RADIUS });
      }
      for (const [id, from] of taps.current) {
        const now = touchOf([all, changed], id);
        if (now && Math.hypot(now.x - from.x, now.y - from.y) > TAP_SLOP) taps.current.delete(id);
      }
    },
    [setStick, showStick]
  );
  const touchesUp = useCallback(
    (event: GestureTouchEvent) => {
      const { changed } = unturnedTouches(event, turnedRef.current, stageRef.current.height);
      for (const touch of changed) {
        const held = joystick.current;
        if (held && held.finger === touch.id) {
          setStick(null);
          if (!held.moved) tapAt(held.x, held.y);
          showStick(null);
        }
        const tap = taps.current.get(touch.id);
        if (tap) {
          taps.current.delete(touch.id);
          tapAt(tap.x, tap.y);
        }
      }
    },
    [setStick, showStick, tapAt]
  );
  const touchesCancelled = useCallback(() => {
    setStick(null);
    taps.current.clear();
    showStick(null);
  }, [setStick, showStick]);

  /* eslint-disable react-hooks/refs -- the handlers read refs only when a touch arrives, never while rendering */
  const stage = useMemo(
    () =>
      Gesture.Manual()
        .runOnJS(true)
        .onTouchesDown((event, manager) => {
          manager.activate();
          touchesDown(event);
        })
        .onTouchesMove((event) => touchesMove(event))
        .onTouchesUp((event, manager) => {
          touchesUp(event);
          if (event.numberOfTouches === 0) manager.end();
        })
        .onTouchesCancelled((_event, manager) => {
          touchesCancelled();
          manager.fail();
        }),
    [touchesDown, touchesMove, touchesUp, touchesCancelled]
  );
  /* eslint-enable react-hooks/refs */

  const attack = useMemo(
    () =>
      Gesture.Manual()
        .runOnJS(true)
        .onTouchesDown((_event, manager) => {
          manager.activate();
          setAttack(true);
        })
        .onTouchesMove((event) => {
          const finger = event.allTouches[0];
          if (!finger) return;
          const off = offButton(finger, ATTACK_SIZE);
          markOff(ATTACK_KEY, off);
          setAttack(!off);
        })
        .onTouchesUp((event, manager) => {
          if (event.numberOfTouches === 0) {
            setAttack(false);
            markOff(ATTACK_KEY, false);
            manager.end();
          }
        })
        .onTouchesCancelled((_event, manager) => {
          setAttack(false);
          markOff(ATTACK_KEY, false);
          manager.fail();
        })
        .simultaneousWithExternalGesture(stage),
    [stage, setAttack, markOff]
  );

  const potionTap = useMemo(
    () =>
      Gesture.Manual()
        .runOnJS(true)
        .onTouchesDown((_event, manager) => {
          manager.activate();
          drink(slotPotion);
        })
        .onTouchesUp((event, manager) => {
          if (event.numberOfTouches === 0) manager.end();
        })
        .onTouchesCancelled((_event, manager) => manager.fail())
        .simultaneousWithExternalGesture(stage),
    [stage, drink, slotPotion]
  );

  /* eslint-disable react-hooks/refs -- the ring handlers read the slots only when a touch arrives, never while rendering */
  const skillGestures = useMemo(
    () =>
      SKILL_RINGS.map((spot, slot) => {
        const skillHere = () => slotsRef.current[slot];
        const ask = (skill: CastSkill, phase: ReturnType<typeof touchAsk>) => {
          if (phase === "press") pressSkill(skill);
          else if (phase !== null) releaseSkill(skill, phase === "drop");
        };
        const up = (off: boolean) => {
          setSkillHeld((was) => (was === spot.key ? null : was));
          markOff(spot.key, false);
          const skill = skillHere();
          // This ring's hold ends however its slot changed meanwhile; a key's or another ring's stays (CodeRabbit on #1033).
          holdLine(`ring:${spot.key}`, null);
          if (skill) ask(skill, touchAsk(skill, "up", off));
        };
        return Gesture.Manual()
          .runOnJS(true)
          .onTouchesDown((_event, manager) => {
            manager.activate();
            setSkillHeld(spot.key);
            markOff(spot.key, false);
            const skill = skillHere();
            // Arcane Orb still casts as the finger lifts (`touchAsk`); while it's down, its lane is drawn.
            if (skill && aimsLine(skill)) holdLine(`ring:${spot.key}`, lineHeld(skill, "down", false));
            if (skill) ask(skill, touchAsk(skill, "down", false));
          })
          .onTouchesMove((event) => {
            const finger = event.allTouches[0];
            if (!finger) return;
            const off = offButton(finger, SKILL_BOX_SIZE);
            markOff(spot.key, off);
            // Slid off, the orb won't cast on lifting, so its lane goes; back on, it comes back.
            const skill = skillHere();
            if (skill && aimsLine(skill)) holdLine(`ring:${spot.key}`, lineHeld(skill, "move", off));
          })
          .onTouchesUp((event, manager) => {
            if (event.numberOfTouches > 0) return;
            const finger = event.changedTouches[0] ?? event.allTouches[0];
            up(finger ? offButton(finger, SKILL_BOX_SIZE) : false);
            manager.end();
          })
          .onTouchesCancelled((_event, manager) => {
            up(true);
            manager.fail();
          })
          .simultaneousWithExternalGesture(stage);
      }),
    [stage, pressSkill, releaseSkill, holdLine, markOff]
  );
  /* eslint-enable react-hooks/refs */

  /* eslint-disable react-hooks/refs -- the button's handlers read the class only when a touch arrives, never while rendering */
  const ultimateGesture = useMemo(() => {
    const ask = (phase: ReturnType<typeof touchAsk>) => {
      const skill = ultimateRef.current;
      if (!skill || phase === null) return;
      if (phase === "press") pressSkill(skill);
      else releaseSkill(skill, phase === "drop");
    };
    const up = (off: boolean) => {
      setSkillHeld((was) => (was === ULTIMATE_KEY ? null : was));
      markOff(ULTIMATE_KEY, false);
      const skill = ultimateRef.current;
      if (skill) ask(touchAsk(skill, "up", off));
    };
    return Gesture.Manual()
      .runOnJS(true)
      .onTouchesDown((_event, manager) => {
        manager.activate();
        setSkillHeld(ULTIMATE_KEY);
        markOff(ULTIMATE_KEY, false);
        const skill = ultimateRef.current;
        if (skill) ask(touchAsk(skill, "down", false));
      })
      .onTouchesMove((event) => {
        const finger = event.allTouches[0];
        if (finger) markOff(ULTIMATE_KEY, offButton(finger, ULTIMATE_SIZE));
      })
      .onTouchesUp((event, manager) => {
        if (event.numberOfTouches > 0) return;
        const finger = event.changedTouches[0] ?? event.allTouches[0];
        up(finger ? offButton(finger, ULTIMATE_SIZE) : false);
        manager.end();
      })
      .onTouchesCancelled((_event, manager) => {
        up(true);
        manager.fail();
      })
      .simultaneousWithExternalGesture(stage);
  }, [stage, pressSkill, releaseSkill, markOff]);
  /* eslint-enable react-hooks/refs */

  const buttonRow: ButtonRow = useMemo(() => ({ left: size.width - (14 + insets.right + TOP_BUTTONS * 44 + (TOP_BUTTONS - 1) * 8), bottom: 14 + insets.top + 44 }), [size.width, insets.right, insets.top]);
  const minimapAt = minimapLayout(size.width, insets, buttonRow, minimapSize, artOf(map));
  const { chat } = minimapAt;
  const level = myLevel ?? 1;
  const noticeDue = progress ? classNoticeDue({ level: myLevel ?? settledProgress(progress).level, job: myJob, classQuest: progress.classQuest }) : false;
  const noticeBottom = BARS_CLEAR + LEVEL_CHIP_RISE + insets.bottom + (party ? PARTY_PANEL_HEIGHT : 0) + NOTICE_GAP;
  const noticeBox = noticeSpot({ width: size.width, height: size.height, top: insets.top }, noticeBottom, [
    ...spots.skills.map((spot) => ({ right: spot.right - 2, bottom: spot.bottom - 2, size: SKILL_BOX_SIZE })),
    { right: spots.potion.right, bottom: spots.potion.bottom, size: POTION_RING_SIZE },
    { right: spots.attack.right, bottom: spots.attack.bottom, size: ATTACK_SIZE },
    ...(myUltimate ? [{ right: spots.ultimate.right, bottom: spots.ultimate.bottom, size: ULTIMATE_SIZE }] : []),
  ]);
  const editHud = () => {
    setMenu(null);
    setStick(null);
    setAttack(false);
    showStick(null);
    taps.current.clear();
    setEditingHud(true);
  };

  return (
    <View style={styles.fill} onLayout={(e) => setLaid({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })} testID="plains">
      <PanelInsets value={insets}>
      <GestureDetector gesture={stage} touchAction="none">
        <View style={[styles.fill, EDGE[map]]} accessibilityLabel={`${PLAINS[map].title}. Drag in the bottom left to walk, tap to walk somewhere.`}>
          <FieldStage frames={frames} size={size} bottomClear={bottomClear} bagX={size.width - bagRight - BAG_CENTRE} map={map} look={look} mark={signMark} buttons={buttonRow} covered={underPanel} calm={stillFlash} dark={dark} mood={mood} />
          <FieldTalk frames={frames} size={size} bottomClear={bottomClear} talkers={talkers} talkNow={talkNow} calm={stillFlash} />
          <StickView shown={stickShown} />
        </View>
      </GestureDetector>

      <Minimap frames={frames} stage={size} bottomClear={bottomClear} map={map} at={minimapAt} onPress={() => setMapOpen(true)} />
      {/* Hidden, not unmounted, under an open shop: its glass would show the lines through the header (Daniel, 10 Dec). */}
      <View style={[StyleSheet.absoluteFill, shop ? styles.hidden : null]} pointerEvents={shop ? "none" : "box-none"}>
        <FadingChat frames={frames} stage={size} bottomClear={bottomClear} {...chat}>
          {chatLog}
        </FadingChat>
      </View>

      <View style={[styles.topRight, { top: 14 + insets.top, right: 14 + insets.right }]}>
        <Pressable style={styles.roundButton} accessibilityRole="button" accessibilityLabel="Chat" onPress={onChat} disabled={!onChat} testID="plains-chat-open">
          <Ionicons name="chatbubble-ellipses-outline" size={20} color={hud.card} />
        </Pressable>
        <Pressable style={styles.roundButton} accessibilityRole="button" accessibilityLabel="Reactions" onPress={() => setReactionsOpen(true)} disabled={!onReact} testID="plains-reactions-open">
          <Ionicons name="happy-outline" size={20} color={hud.card} />
        </Pressable>
        <TapBox look={styles.roundButton} accessibilityRole="button" accessibilityLabel={skillsWaiting > 0 ? `Settings, skills and quests, ${skillsWaiting} skill points to spend` : "Settings, skills and quests"} onPress={() => setMenu("settings")} testID="plains-settings">
          <Ionicons name="settings-outline" size={20} color={hud.card} />
          {skillsWaiting > 0 ? (
            <Text style={styles.badge} testID="plains-skills-badge">
              {skillsWaiting}
            </Text>
          ) : null}
        </TapBox>
        <Pressable style={styles.roundButton} accessibilityRole="button" accessibilityLabel={`Leave ${PLAINS[map].title}`} onPress={() => (game.defeated ? leave() : setAskLeave(true))} testID="plains-leave">
          <Ionicons name="exit-outline" size={20} color={hud.card} />
        </Pressable>
      </View>

      <QuestTracker frames={frames} map={map} kills={game.kills} quests={progress?.quests} top={70 + insets.top} right={14 + insets.right} />
      <BossBanner frames={frames} top={68 + insets.top} />

      {party ? (
        <View pointerEvents="box-none" style={[styles.partyRow, { bottom: 10 + insets.bottom }]}>
          <PartyPanel party={party} frames={frames} onOpen={() => setPartyOpen(true)} />
        </View>
      ) : null}
      <Bars frames={frames} bottom={BARS_BOTTOM + insets.bottom + (party ? PARTY_PANEL_HEIGHT : 0)} left={bars.left} width={bars.width} level={level} job={myJob} joined={joined} onLevel={() => setFighterOpen(frames.get()?.me.id ?? null)} />
      {noticeDue && !editingHud ? <ClassNotice where="plains" style={[styles.classNotice, { bottom: noticeBox.bottom, left: noticeBox.left, width: noticeBox.width }]} /> : null}
      <BagButton frames={frames} bottom={BAG_BOTTOM + insets.bottom + (party ? PARTY_PANEL_HEIGHT : 0)} right={bagRight} onPress={() => setBagOpen(true)} />
      <PotionButton frames={frames} spot={spots.potion} hidden={editingHud} gesture={potionTap} potion={slotPotion} onDrink={() => drink(slotPotion)} />
      {SKILL_RINGS.map((spot, slot) => {
        const skill = slots[slot] ?? null;
        return (
          <SkillRing
            key={`${spot.key}-${skill ?? "empty"}`}
            spotKey={spot.key}
            skill={skill}
            frames={frames}
            gesture={skillGestures[slot]}
            box={[styles.skillBox, { right: spots.skills[slot].right - 2, bottom: spots.skills[slot].bottom - 2 }, editingHud ? styles.hiddenWhileEditing : null]}
            held={skillHeld === spot.key}
            off={offKeys.has(spot.key)}
            still={stillFlash}
            onAccessibilityTap={() => {
              if (!skill) return;
              if (!isChargeSkill(skill)) {
                pressSkill(skill);
                return;
              }
              const held = frames.get()?.skills.charging;
              const charging = held !== null && held !== undefined;
              if (charging) releaseSkill(skill);
              else pressSkill(skill);
            }}
          />
        );
      })}
      <GestureDetector gesture={attack}>
        <View style={[styles.attack, { right: spots.attack.right, bottom: spots.attack.bottom }, editingHud ? styles.hiddenWhileEditing : null]}>
          <View
            style={[styles.buttonFace, styles.attackFace, offKeys.has(ATTACK_KEY) ? styles.cancelling : null]}
            accessible
            accessibilityRole="button"
            accessibilityLabel="Attack"
            onAccessibilityTap={() => {
              setAttack(true);
              setTimeout(() => setAttack(false), swingMs(myJob));
            }}
            testID="plains-attack"
          >
            <Ionicons name="flash" size={34} color={hud.card} />
          </View>
        </View>
      </GestureDetector>

      {myUltimate ? (
        <UltimateButton
          ultimate={myUltimate}
          frames={frames}
          spot={spots.ultimate}
          gesture={ultimateGesture}
          hidden={editingHud}
          held={skillHeld === ULTIMATE_KEY}
          off={offKeys.has(ULTIMATE_KEY)}
          still={stillFlash}
          onAccessibilityTap={() => {
            if (!isChargeSkill(myUltimate)) {
              pressSkill(myUltimate);
              return;
            }
            const held = frames.get()?.skills.charging;
            if (held !== null && held !== undefined) releaseSkill(myUltimate);
            else pressSkill(myUltimate);
          }}
        />
      ) : null}
      {game.defeated ? (
        <View style={styles.scrim} testID="plains-defeated">
          <PopIn>
            <View ref={defeatBox} style={styles.card}>
              <Text style={styles.cardTitle}>You were defeated.</Text>
              <Text style={styles.cardBody}>{`You lost ${game.defeated.lost} EXP.`}</Text>
              <Pressable style={styles.cardButton} accessibilityRole="button" onPress={leave} disabled={leaving}>
                <Text style={styles.cardButtonText}>Back to the Garden</Text>
              </Pressable>
            </View>
          </PopIn>
        </View>
      ) : null}
      {game.status === "outdated" ? (
        <View style={styles.scrim} testID="plains-outdated">
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{PLAINS[map].title}</Text>
            <UpdateToPlay />
            <Pressable style={[styles.cardButton, styles.cardButtonQuiet]} accessibilityRole="button" onPress={() => onLeave(stayed)}>
              <Text style={styles.cardButtonQuietText}>Back to the Garden</Text>
            </Pressable>
          </View>
        </View>
      ) : game.status === "denied" || game.status === "unavailable" || game.status === "replaced" ? (
        <View style={styles.scrim} testID={`plains-${game.status}`}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{closedTitle(game.status, PLAINS[map].title)}</Text>
            <Pressable style={styles.cardButton} accessibilityRole="button" onPress={() => onLeave(stayed)}>
              <Text style={styles.cardButtonText}>Back to the Garden</Text>
            </Pressable>
          </View>
        </View>
      ) : (game.status !== "in" || !joined) && !game.defeated ? (
        <View style={styles.connecting} pointerEvents="none" testID="plains-connecting">
          <Text style={styles.cardBody}>{game.status === "offline" ? "Reconnecting…" : "Joining the field…"}</Text>
        </View>
      ) : stalled && !game.defeated ? (
        // The room has gone quiet but the socket hasn't dropped yet: say so, small, while the snails stand dimmed.
        <View style={styles.stalled} pointerEvents="none" testID="plains-stalled">
          <Text style={styles.stalledText}>Reconnecting…</Text>
        </View>
      ) : null}
      {editingHud ? (
        <HudEditor
          screen={hudScreen}
          left={insets.left + 8}
          turned={sideways.turned}
          learned={learned}
          slots={hudSlots}
          {...(classed ? { classSlots: slots } : {})}
          ultimate={myUltimate}
          spots={spots}
          onCancel={() => setEditingHud(false)}
          onSaved={() => {
            setEditingHud(false);
            relearn();
          }}
        />
      ) : null}
      {keysOpen ? <KeysCard where="plains" onClose={() => setKeysOpen(false)} /> : null}
      {mapOpen ? <WorldMapCard here={map} onClose={() => setMapOpen(false)} teleport={teleport} counts={placeCounts} turned={sideways.turned} /> : null}
      {bagOpen ? <FieldsCardNow frames={frames} unsaved={game.loot} onClose={() => setBagOpen(false)} joined={joined} onEquipped={game.regear} /> : null}
      {menu ? (
        <MenuPanel tab={menu} onTab={setMenu} skillsWaiting={skillsWaiting} questsReady={progress ? questsReadyIn(progress.quests ?? {}, settledProgress(progress).level, map, game.kills.unsavedBy) : 0} onClose={() => setMenu(null)}>
          {menu === "skills" ? <SkillsBody onLearned={relearn} map={map} /> : menu === "quests" ? <PlainsQuestsTab frames={frames} map={map} unsavedKills={game.kills.unsavedBy} onClaim={game.claimQuest} onAccepted={relearn} onClose={() => setMenu(null)} /> : <SettingsTab onEditHud={editHud} caves={dark !== null} lit={IS_STAGING ? mapMood : null} />}
        </MenuPanel>
      ) : null}
      {fighterOpen ? (
        <TappedFighter
          frames={frames}
          id={fighterOpen}
          party={party}
          asked={partyControls.asked(fighterOpen)}
          onAsk={partyControls.ask}
          onProfile={(memberId, name) => {
            setFighterOpen(null);
            onProfile?.(memberId, name);
          }}
          onClose={() => setFighterOpen(null)}
        />
      ) : null}
      {party && partyOpen ? (
        <PartyCard
          party={party}
          onKick={partyControls.kick}
          onLeave={async () => {
            if (await partyControls.leave()) setPartyOpen(false);
          }}
          onClose={() => setPartyOpen(false)}
        />
      ) : null}
      {isDungeonPlace(map) ? <TempleHud dungeon={map} frames={frames} fade={signFade} at={templeSignSpot(minimapAt)} reward={game.templeReward} leaving={leaving} onLeave={() => through(DUNGEON_DOOR[map])} /> : null}
      {game.partyAsks[0] ? <PartyAskCard key={game.partyAsks[0].from} ask={game.partyAsks[0]} onAnswer={(accept) => game.answerParty(game.partyAsks[0].from, accept)} /> : null}
      <PartyToast note={partyControls.note} />
      {shop ? (
        <ShopArea.Provider value={shopArea}>
          <ShopTraded.Provider value={regear}>{shop}</ShopTraded.Provider>
        </ShopArea.Provider>
      ) : null}
      {leadsTo ? <TempleRun dungeon={leadsTo} entering={leaving} onEnter={() => through(leadsTo)} /> : null}
      {questsOpen ? <PlainsQuestCard frames={frames} map={map} maps={[questsOpen]} unsavedKills={game.kills.unsavedBy} onClaim={game.claimQuest} onAccepted={relearn} onClose={() => setQuestsOpen(null)} /> : null}
      {reactionsOpen && onReact ? (
        <ReactionsCard
          top={14 + insets.top + 44 + 8}
          right={14 + insets.right}
          onPick={(id) => {
            setReactionsOpen(false);
            onReact(id);
          }}
          onClose={() => setReactionsOpen(false)}
        />
      ) : null}
      {leaveOpen ? (
        <View style={styles.scrim} testID="plains-leave-dialog">
          <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Stay" onPress={stay} />
          <View ref={leaveBox} style={styles.card}>
            <Text style={styles.cardTitle}>{`Leave ${PLAINS[map].title}?`}</Text>
            <Text style={styles.cardBody}>{isDungeon(map) ? "Your EXP is saved. Your party goes on without you." : "Your EXP, kills and spoils are saved."}</Text>
            {isDungeonPlace(map) ? (
              <Pressable style={styles.cardButton} accessibilityRole="button" onPress={() => leaveBy(() => onTravel(DUNGEON_DOOR[map], stayed, "portal"), true)} disabled={leaving} testID="plains-leave-temple">
                <Text style={styles.cardButtonText}>{DUNGEON_COPY[map].leave}</Text>
              </Pressable>
            ) : (
              <Pressable style={styles.cardButton} accessibilityRole="button" onPress={() => leaveBy(() => onLeave(stayed), true)} disabled={leaving} testID="plains-leave-garden">
                <Text style={styles.cardButtonText}>Back to the Garden</Text>
              </Pressable>
            )}
            <Pressable style={[styles.cardButton, styles.cardButtonQuiet]} accessibilityRole="button" onPress={() => leaveBy(onExit, false, true)} disabled={leaving} testID="plains-leave-world">
              <Text style={styles.cardButtonQuietText}>Leave the World</Text>
            </Pressable>
            <Pressable style={styles.cardLink} accessibilityRole="button" onPress={stay} testID="plains-leave-stay">
              <Text style={styles.cardBody}>Stay</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      </PanelInsets>
    </View>
  );
};

const StickView = ({ shown }: { shown: Frames<Joystick> }) => {
  const stick = useFrame(shown, (held) => held);
  return stick ? (
    <View pointerEvents="none" style={[styles.stickRing, { left: stick.x - STICK_RADIUS, top: stick.y - STICK_RADIUS }]} testID="plains-joystick">
      <View style={[styles.stickKnob, { left: STICK_RADIUS - 20 + stick.dx, top: STICK_RADIUS - 20 + stick.dy }]} />
    </View>
  ) : null;
};

const releaseWebFocus = (event: GestureResponderEvent) => {
  if (Platform.OS !== "web" || typeof HTMLElement === "undefined") return;
  const node: unknown = event.currentTarget;
  if (node instanceof HTMLElement) node.blur();
};

const Bars = ({ frames, bottom, left, width, level, job, joined, onLevel }: { frames: Frames<FieldView>; bottom: number; left: number; width: number; level: number; job: ReturnType<typeof jobOf>; joined: boolean; onLevel: () => void }) => {
  const hp = useFrame(frames, (view) => view?.me.hp ?? 0);
  const exp = useFrame(frames, (view) => view?.me.exp ?? 0);
  const topHp = maxHp(level, job);
  const need = expToNext(level);
  // Your own bar keeps what a hit took faded for a moment, then lets it drain (Daniel, 18 Dec 2026); a loss with no hit
  // on you (a potion guess the room didn't confirm) snaps back.
  const hurt = useFrame(frames, (view) => (view ? hurtShown(view.effects) : false));
  const drained = useHpDrain(hpShare(hp, topHp), ownDrop(hurt));
  return (
    <View pointerEvents="box-none" style={[styles.barsRoom, { bottom, left, width }]}>
      <View pointerEvents="none" style={styles.bars} testID="plains-bars">
        <View style={styles.barStack}>
          <View style={styles.barLine}>
            <Ionicons name="heart" size={11} color={colours.hp} />
            <View style={styles.hpTrack}>
              <Reanimated.View style={[styles.hpFill, drained.fill]} />
              <Reanimated.View style={[styles.hpLost, drained.lost]} testID="plains-hp-lost" />
            </View>
            <Text style={styles.barNumber}>{joined ? `${hp} / ${topHp}` : "…"}</Text>
          </View>
          <View style={styles.barLine} accessibilityLabel={level >= MAX_LEVEL ? "Top level" : `${exp} of ${need} EXP`}>
            <Ionicons name="sparkles" size={11} color={colours.exp} />
            <View style={styles.expTrack}>
              <View style={[styles.expFill, { width: level >= MAX_LEVEL ? "100%" : `${Math.min(100, (100 * exp) / need)}%` }]} />
            </View>
            <Text style={styles.barNumber}>{level >= MAX_LEVEL ? "Top" : `${Math.min(100, Math.floor((100 * exp) / need))}%`}</Text>
          </View>
        </View>
      </View>
      <TapBox box={styles.levelChipBox} look={styles.levelChip} accessibilityRole="button" accessibilityLabel={`Your stats, level ${level}`} onPress={(event) => { releaseWebFocus(event); onLevel(); }} testID="plains-level-open">
        <Text style={styles.levelChipText} testID="plains-level">{`Lv. ${level}`}</Text>
      </TapBox>
    </View>
  );
};

const BagButton = ({ frames, bottom, right, onPress }: { frames: Frames<FieldView>; bottom: number; right: number; onPress: () => void }) => {
  const bag = useFrame(frames, (view) => view?.bag ?? 0);
  return (
    <TapBox
      box={[styles.bagBox, { bottom, right }]}
      look={styles.bag}
      accessibilityRole="button"
      accessibilityLabel={`Bag, ${bag} ${bag === 1 ? "item" : "items"}`}
      onPress={() => {
        playEffect("ui-tap");
        onPress();
      }}
      testID="plains-bag"
    >
      <Ionicons name="bag-handle-outline" size={16} color={hud.card} />
      <Text style={styles.bagCount}>{bag}</Text>
    </TapBox>
  );
};

const PotionButton = ({ frames, spot, hidden, gesture, potion, onDrink }: { frames: Frames<FieldView>; spot: { right: number; bottom: number }; hidden: boolean; gesture: ReturnType<typeof Gesture.Manual>; potion: PotionId; onDrink: () => void }) => {
  const potions = useFrame(frames, (view) => view?.potions, sameEntries);
  const drinkReady = useFrame(frames, (view) => view?.drinkReady ?? false);
  const slotCount = potions?.[potion] ?? 0;
  const potionKinds = POTION_IDS.filter((id) => (potions?.[id] ?? 0) > 0);
  const potionsInAll = potionKinds.reduce((sum, id) => sum + (potions?.[id] ?? 0), 0);
  const slotLabel = `${POTIONS[potion].name}, ${slotCount} left, heals ${POTIONS[potion].amount}${potionKinds.length > 1 ? `, ${potionsInAll} potions in all` : ""}`;
  return (
    <View pointerEvents="box-none" style={[styles.potions, { right: spot.right, bottom: spot.bottom }, hidden ? styles.hiddenWhileEditing : null]} testID="plains-potions">
      {/* A gesture beside the joystick's, like the attack button, so you can drink while walking (Daniel, 4 Dec). */}
      <GestureDetector gesture={gesture}>
        <View
          accessible
          accessibilityRole="button"
          accessibilityLabel={slotLabel}
          accessibilityState={{ disabled: slotCount === 0 }}
          onAccessibilityTap={onDrink}
          testID="plains-potion"
          style={[styles.potionRing, !drinkReady && styles.potionWait, slotCount === 0 && styles.dimmed]}
        >
          <View style={drinkReady ? null : styles.potionResting}>
            <PotionIcon potion={potion} size={28} testID={`plains-potion-${potion}`} />
          </View>
          <Text style={styles.potionCount} testID="plains-potion-count">
            {slotCount}
          </Text>
        </View>
      </GestureDetector>
    </View>
  );
};

const FieldsCardNow = ({ frames, joined, ...card }: { frames: Frames<FieldView>; joined: boolean } & Omit<Parameters<typeof FieldsCard>[0], "potionsNow" | "hpNow">) => {
  const potions = useFrame(frames, (view) => view?.potions, sameEntries);
  const hp = useFrame(frames, (view) => view?.me.hp ?? 0);
  return <FieldsCard {...card} potionsNow={potions} hpNow={joined ? hp : undefined} />;
};

const SKILL_KEYS: readonly string[] = SKILL_RINGS.map((spot) => spot.key);

const skillLevel = (view: FieldView | null, skill: CastSkill) => (view ? castLevelOf({ job: view.me.job, skills: view.skills.learned, jobSkills: view.skills.jobLearned }, skill) : 0);

const coolingLeft = (view: FieldView | null, skill: CastSkill) => (view ? cooldownLeft(view.skills.readyAt[skill], view.now) : 0);

const SkillCooldown = ({ skill, frames }: { skill: CastSkill; frames: Frames<FieldView> }) => {
  const cooling = useFrame(frames, (view) => skillLevel(view, skill) >= 1 && coolingLeft(view, skill) > 0);
  return cooling ? <CoolingPie skill={skill} frames={frames} /> : null;
};

const CoolingPie = ({ skill, frames }: { skill: CastSkill; frames: Frames<FieldView> }) => {
  const share = useTicked(frames, (view) => {
    const level = skillLevel(view, skill);
    return !view || level < 1 ? 0 : coolingLeft(view, skill) / learnedCooldownOf(view.skills.jobLearned, skill, level);
  });
  return <CooldownPie size={SKILL_RING_SIZE} share={share} />;
};

type SkillRingProps = {
  spotKey: string;
  skill: CastSkill | null;
  frames: Frames<FieldView>;
  gesture: ReturnType<typeof Gesture.Manual>;
  box: StyleProp<ViewStyle>;
  held: boolean;
  off: boolean;
  still: boolean;
  onAccessibilityTap: () => void;
};

const SkillRing = ({ spotKey, skill, frames, gesture, box, held, off, still, onAccessibilityTap }: SkillRingProps) => {
  const bindings = useKeyBindings();
  const state = useFrame(
    frames,
    (view) => ({ cooling: skill !== null && view !== null && skillLevel(view, skill) >= 1 && cooldownLeft(view.skills.readyAt[skill], view.now) > 0, rejoins: view?.skills.rejoins ?? 0 }),
    sameEntries
  );
  const { flash, fade } = useReadyFlash(state.cooling, state.rejoins, still);
  return (
    <GestureDetector gesture={gesture}>
      <View style={box}>
        <View
          style={styles.buttonFace}
          accessible
          accessibilityRole="button"
          accessibilityLabel={skill ? `${castName(skill)}, ${state.cooling ? "cooling down" : "ready"}` : "Empty skill slot"}
          accessibilityHint={skill && isChargeSkill(skill) ? "Activate to start charging, and again to let go" : undefined}
          onAccessibilityTap={onAccessibilityTap}
          testID={`plains-skill-${spotKey}`}
        >
          {skill ? <ReadyHalo flash={flash} still={still} /> : null}
          <View style={[styles.skillRing, state.cooling ? styles.skillRingCooling : null, held ? styles.skillRingHeld : null, off ? styles.cancelling : null]}>
            {skill ? <SkillCooldown skill={skill} frames={frames} /> : null}
            {skill ? (
              <ReadyIcon flash={flash} fade={fade} still={still}>
                <Ionicons name={SKILL_ICONS[skill]} size={SKILL_ICON_SIZE} color={hud.card} />
              </ReadyIcon>
            ) : null}
            {skill ? <ReadyBorder flash={flash} still={still} /> : null}
            {Platform.OS === "web" ? <Text style={[styles.skillKey, skill ? styles.skillKeyCorner : null]}>{keyLabel(bindings[SKILL_ACTIONS[SKILL_KEYS.indexOf(spotKey)]])}</Text> : null}
          </View>
        </View>
      </View>
    </GestureDetector>
  );
};
const ATTACK_KEY = "attack";
const TRACKER_MS = 6000;

type Stage = { width: number; height: number; map: PlainsMap };

const camerasOf = perFrame((view: FieldView) => {
  let last: { stage: Stage; bottomClear: number; cam: PlainsCamera } | null = null;
  return (stage: Stage, bottomClear: number) => {
    if (last === null || last.stage.width !== stage.width || last.stage.height !== stage.height || last.stage.map !== stage.map || last.bottomClear !== bottomClear)
      last = { stage, bottomClear, cam: plainsCamera(stage.width, stage.height, view.me, artOf(stage.map), bottomClear) };
    return last.cam;
  };
});

const camFor = (stage: Stage, view: FieldView | null, bottomClear: number): PlainsCamera | null => (stage.width > 0 && view ? camerasOf(view)(stage, bottomClear) : null);

const BossBanner = ({ frames, top }: { frames: Frames<FieldView>; top: number }) => {
  const banner = useFrame(frames, (view) => {
    if (!view) return null;
    const found = view.effects.filter((e): e is Extract<Effect, { kind: "banner" }> => e.kind === "banner" && view.now - e.at >= 0 && view.now - e.at < BANNER_MS).at(-1);
    return found ? found.text : null;
  });
  if (!banner) return null;
  return (
    <View pointerEvents="none" style={[styles.bossBanner, { top }]} testID="plains-boss-banner">
      <Text style={styles.bossBannerText}>{banner}</Text>
    </View>
  );
};

const QuestTracker = ({ frames, map, kills, quests, top, right }: { frames: Frames<FieldView>; map: PlainsMap; kills: KillCount; quests: Partial<Record<QuestId, QuestState>> | undefined; top: number; right: number }) => {
  const lastKill = kills.lastAt;
  const [counted, setCounted] = useState<{ at: number | null; ids: QuestId[] }>({ at: null, ids: [] });
  if (counted.at !== lastKill) setCounted({ at: lastKill, ids: questsThisKillCounts(map, quests, kills) });
  const shown = useFrame(frames, (view) => view !== null && lastKill !== null && view.now - lastKill < TRACKER_MS);
  if (!shown) return null;
  const tracked = trackedQuests(counted.at === lastKill ? counted.ids : [], quests, kills.unsavedBy);
  if (tracked.length === 0) return null;
  return (
    <View pointerEvents="none" style={[styles.tracker, { top, right }]} testID="plains-quest-tracker">
      {tracked.map((quest) => (
        <View key={quest.id} style={styles.trackerRow}>
          <Text style={styles.trackerTitle} numberOfLines={1}>
            {QUESTS[quest.id].title}
          </Text>
          <Text style={styles.trackerCount} testID={`plains-quest-tracker-${quest.id}`}>
            {quest.ready ? "Ready: claim at the signpost" : questProgressText(quest.id, quest.kills, quests?.[quest.id])}
          </Text>
        </View>
      ))}
    </View>
  );
};

const FadingChat = ({ frames, stage, bottomClear, top, left, width, children }: { frames: Frames<FieldView>; stage: Stage; bottomClear: number; top: number; left: number; width: number; children: ReactNode }) => {
  const [height, setHeight] = useState(0);
  const opacity = useEasedFrame(frames, (view) => {
    const cam = camFor(stage, view, bottomClear);
    return cam && view && height > 0 ? overlayFade(cam, view, { left, top, width, height }) : 1;
  });
  const overMonster = useFrame(frames, (view) => {
    const cam = camFor(stage, view, bottomClear);
    return cam !== null && view !== null && height > 0 && monsterUnder(cam, view, { left, top, width, height });
  });
  const faded = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Reanimated.View pointerEvents={overMonster ? "none" : "box-none"} style={[styles.chat, { top, left, width }, faded]} onLayout={(e) => setHeight(e.nativeEvent.layout.height)} testID="plains-chat">
      {children}
    </Reanimated.View>
  );
};

type FieldProps = { frames: Frames<FieldView>; size: Stage; bottomClear: number; bagX: number; map: PlainsMap; look: Look; mark: QuestMark; buttons: ButtonRow; calm: boolean; /** Set on a dark map (The Caverns): how its dark is drawn. */ dark?: Dark | null; /** Set on a map with its own light (moodLight.ts). */ mood?: Mood | null; /** Whether skills show less when the phone falls behind (GrandFx.tsx). */ watchPace?: boolean };

const CALM_STEP_MS = 1000 / 30;

const cameOrWent = (shown: FieldView, next: FieldView) =>
  shown.monsters.length !== next.monsters.length || shown.others.length !== next.others.length || shown.effects.length !== next.effects.length || shown.effects.at(-1)?.id !== next.effects.at(-1)?.id;

export const FieldStage = memo(function FieldStage({ frames: all, covered, mood = null, watchPace = true, ...rest }: FieldProps & { covered: boolean }) {
  const field = useMemo(() => gatedFrames(all, cameOrWent), [all]);
  const step = covered || rest.calm ? CALM_STEP_MS : null;
  useLayoutEffect(() => field.gate(step), [field, step]);
  return (
    <MoodProvider value={mood}>
      <FieldShown frames={field.frames} watchPace={watchPace && !covered} {...rest} />
    </MoodProvider>
  );
});

const FieldShown = ({ frames, size, bottomClear, bagX, map, look, mark, buttons, calm, dark = null, watchPace }: FieldProps) => {
  const joined = useFrame(frames, (frame) => frame !== null);
  if (!joined || size.width <= 0) return null;
  return (
    <>
      <Scene frames={frames} size={size} bottomClear={bottomClear} map={map} look={look} mark={mark} buttons={buttons} calm={calm} dark={dark} watchPace={watchPace} />
      {restSpotIn(map) ? <FieldRest frames={frames} size={size} bottomClear={bottomClear} map={map} /> : null}
      <HurtEdge frames={frames} />
      <FieldEffects frames={frames} size={size} bottomClear={bottomClear} bagX={bagX} />
    </>
  );
};

type RestSpot = (typeof HEALING_SPOTS)[number];
const restSpotIn = (map: PlainsMap): RestSpot | null => HEALING_SPOTS.find((spot) => spot.place === map) ?? null;
const restingIn = (map: PlainsMap, view: FieldView | null) => view !== null && !view.me.dead && healingSpotAt(map, view.me) !== null;

/** The bonfire's healing area, as the Garden draws the fountain's: a faint ring, brighter while you stand in it (Daniel, 11 Dec). */
const RestRing = ({ frames, flat, map, spot }: { frames: Frames<FieldView>; flat: PlainsCamera; map: PlainsMap; spot: RestSpot }) => {
  const on = useFrame(frames, (view) => restingIn(map, view));
  const at = flat.project([spot.x, 0, spot.z]);
  const width = 2 * spot.reach * flat.k;
  const height = width * TILT;
  return (
    <View
      pointerEvents="none"
      style={[styles.restRing, { zIndex: GROUND_DEPTH + 1, left: at.x - width / 2, top: at.y - height / 2, width, height, borderRadius: width / 2, borderWidth: on ? 3 : 2, borderColor: on ? colours.fountainRingOn : colours.fountainRing }]}
      testID={on ? "plains-rest-ring-on" : "plains-rest-ring"}
    />
  );
};

/** While you stand at the bonfire: the fountain's HP pill over it, and its healing aura on you. The room heals you. */
const FieldRest = ({ frames, size, bottomClear, map }: { frames: Frames<FieldView>; size: Stage; bottomClear: number; map: PlainsMap }) => {
  const here = useFrame(frames, (view) => restingIn(map, view));
  return here ? <LiveRest frames={frames} size={size} bottomClear={bottomClear} map={map} /> : null;
};

const LiveRest = ({ frames, size, bottomClear, map }: { frames: Frames<FieldView>; size: Stage; bottomClear: number; map: PlainsMap }) => {
  const view = useEveryFrame(frames, (frame) => frame);
  const now = view?.now ?? 0;
  const clock = useCallback(() => now, [now]);
  const cam = camFor(size, view, bottomClear);
  const spot = restSpotIn(map);
  if (!cam || !view || !spot) return null;
  const { me } = view;
  const rest = { hp: me.hp, most: maxHp(me.level, me.job), clock };
  const top = cam.project([spot.x, 1.6, spot.z]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-rest">
      <FountainHeal foot={cam.project([me.x, 0, me.z])} head={cam.project([me.x, 1.55, me.z])} scale={cam.k} rest={rest} floats={false} />
      <FountainHp x={top.x} y={top.y} rest={rest} spot="bonfire" />
    </View>
  );
};

const drawnUnder = (e: FieldView["effects"][number]) => (e.kind === "zone" && isGroundZone(e.skill)) || (e.kind === "shot" && e.shot === "arrow");
/** Where a zone is drawn: round its caster where they're shown now when it moves with them (Blade Storm), else where it was cast. */
const zoneSpot = (view: FieldView, zone: { x: number; z: number; by?: string }) => (zone.by === undefined ? zone : ([view.me, ...view.others].find((f) => f.id === zone.by) ?? zone));
const beaming = (view: FieldView) => [view.me, ...view.others].some((f) => f.ultimate?.skill === "arcanebeam" && view.now < f.ultimate.until);
const hasScreenEffects = (view: FieldView | null) => view !== null && (beaming(view) || view.effects.some((e) => e.kind !== "corpse" && e.kind !== "banner" && e.kind !== "trail" && !drawnUnder(e)));

const FieldEffects = ({ frames, size, bottomClear, bagX }: { frames: Frames<FieldView>; size: Stage; bottomClear: number; bagX: number }) => {
  const live = useFrame(frames, hasScreenEffects);
  return live ? <LiveEffects frames={frames} size={size} bottomClear={bottomClear} bagX={bagX} /> : null;
};

const LiveEffects = ({ frames, size, bottomClear, bagX }: { frames: Frames<FieldView>; size: Stage; bottomClear: number; bagX: number }) => {
  const flat = useMemo(() => originCamera(size.width, size.height), [size.width, size.height]);
  const shift = useDrawn(frames, (view) => shiftOf(camFor(size, view, bottomClear)));
  const sliding = useAnimatedStyle(() => ({ transform: [{ translateX: shift.value.x }, { translateY: shift.value.y }] }));
  const view = useFrame(frames, (frame) => frame);
  const cam = camFor(size, view, bottomClear);
  if (!cam || !view) return null;
  const corner = shiftOf(cam);
  return (
    <>
      <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, sliding]}>
        <Effects frames={frames} cam={flat} view={view} bagAt={{ x: bagX - corner.x, y: cam.height - bottomClear + BARS_CLEAR - BAG_BOTTOM - BAG_BOX / 2 - corner.y }} />
      </Reanimated.View>
      <ExpGains cam={cam} view={view} />
    </>
  );
};

const NO_TALKERS: readonly Talker[] = [];
const TALK_ABOVE_FOOT = 1.9;
const TALK_GAP = 4;
const TALK_REACH = 0.5;
const TALK_TALL = 2.2;

type TalkProps = { frames: Frames<FieldView>; size: Stage; bottomClear: number; talkers: readonly Talker[]; talkNow: () => number; calm: boolean };

const FieldTalk = (props: TalkProps) => {
  const { talkers, talkNow } = props;
  const until = talkUntil(talkers);
  const [, wake] = useState(0);
  useEffect(() => {
    if (until === null) return;
    const wait = until - talkNow();
    if (wait <= 0) return;
    const timer = setTimeout(() => wake((n) => n + 1), wait + 50);
    return () => clearTimeout(timer);
  }, [until, talkNow]);
  return until !== null && until > talkNow() ? <LiveTalk {...props} /> : null;
};

const LiveTalk = ({ frames, size, bottomClear, talkers, talkNow, calm }: TalkProps) => {
  const view = useFrame(frames, (frame) => frame, calm ? everyMs(CALM_STEP_MS) : Object.is);
  const cam = camFor(size, view, bottomClear);
  if (!cam || !view) return null;
  const now = talkNow();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {[view.me, ...view.others].map((fighter) => {
        const me = fighter.id === view.me.id;
        const talker = talkerOf(talkers, fighter, me);
        const shown = talker ? overHeadOf(talker, now, calm) : null;
        if (!shown || !inView(cam, fighter, TALK_REACH, TALK_TALL)) return null;
        const foot = cam.project([fighter.x, 0, fighter.z]);
        return (
          <View key={fighter.id} pointerEvents="none" style={StyleSheet.absoluteFill} testID={me ? "plains-talk-me" : "plains-talk-other"}>
            <Tag x={foot.x} y={foot.y - TALK_ABOVE_FOOT * cam.k - TALK_GAP} name={fighter.name} me={me} stageWidth={cam.width} line={shown.line} emote={shown.emote} emoteRise={shown.emoteRise} lineFade={shown.lineFade} calm={calm} bare />
          </View>
        );
      })}
    </View>
  );
};

const SIGN_TAP = 0.9;
const SIGN_TAP_MIN = 22;

const signpostAt = (cam: PlainsCamera | null, map: PlainsMap, x: number, y: number): Signpost | null => {
  const sign = PLAINS[map].signpost;
  if (!cam || !sign) return null;
  const at = cam.project([sign.x, 0.8, sign.z]);
  return Math.hypot(at.x - x, at.y - y) < Math.max(SIGN_TAP_MIN, SIGN_TAP * cam.k) ? sign : null;
};

const keeperAt = (cam: PlainsCamera | null, map: PlainsMap, x: number, y: number) => {
  const keeper = keeperIn(map);
  return cam !== null && keeper !== null && bodyGap(cam, keeper, x, y) < Math.max(SIGN_TAP_MIN, KEEPER_TAP * cam.k);
};

const DRINK_AURA_MS = 900;
const DRINK_SPARKS = [-0.32, -0.12, 0.1, 0.3];

/**
 * A red potion's aura, seen by everyone in the room (Daniel, 4 Dec: "a red
 * aura thing around you", like MapleStory's and Diablo's potion glow): a red
 * ring at your feet that swells and fades, and a few red sparks rising round you.
 */
const DrinkAura = ({ cam, at, age, potion = RED_POTION }: { cam: PlainsCamera; at: { x: number; z: number }; age: number; potion?: PotionId }) => {
  if (age > DRINK_AURA_MS) return null;
  const tint = colours.drinkAura[potion];
  const share = age / DRINK_AURA_MS;
  const foot = cam.project([at.x, 0, at.z]);
  const k = cam.k;
  const width = (0.7 + 0.5 * share) * k;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="plains-drink-aura">
      <View style={[styles.drinkRing, { borderColor: tint.ring, backgroundColor: tint.glow, left: foot.x - width / 2, top: foot.y - width * 0.25, width, height: width * 0.5, borderRadius: width / 2, opacity: 0.75 * (1 - share) }]} />
      {DRINK_SPARKS.map((dx, i) => {
        const spark = cam.project([at.x + dx, 0.3 + share * (1.2 + 0.15 * i), at.z]);
        const size = Math.max(4, 0.09 * k);
        return <View key={dx} style={[styles.drinkSpark, { backgroundColor: tint.spark, left: spark.x - size / 2, top: spark.y - size / 2, width: size, height: size, borderRadius: size / 2, opacity: share < 0.2 ? share * 5 : 1 - share }]} />;
      })}
    </View>
  );
};

const SignpostView = memo(function SignpostView({ cam, sign, mark, now }: { cam: PlainsCamera; sign: Signpost; mark: QuestMark; now: SharedValue<number> }) {
  const foot = cam.project([sign.x, 0, sign.z]);
  const k = cam.k;
  const post = { width: 0.12 * k, height: 1.1 * k };
  const { title } = PLAINS[sign.quests];
  const fontSize = Math.max(8, 0.15 * k);
  const board = { width: Math.max(1.5 * k, title.length * fontSize * 0.62 + 12), height: 0.42 * k };
  return (
    <View pointerEvents="none" style={[styles.origin, { zIndex: depthOf(sign.z) }]} testID={`plains-signpost-${sign.quests}`}>
      <PersonShade k={k} x={foot.x} y={foot.y} share={0.8} />
      <View style={[styles.signPost, { left: foot.x - post.width / 2, top: foot.y - post.height, width: post.width, height: post.height }]} />
      <View style={[styles.signBoard, { left: foot.x - board.width / 2, top: foot.y - post.height - 0.1 * k, width: board.width, height: board.height, borderRadius: 0.06 * k }]}>
        <Text style={[styles.signText, { fontSize }]} numberOfLines={1}>
          {title}
        </Text>
      </View>
      {mark ? <BobbingSignpostMark mark={mark} now={now} left={foot.x} bottom={foot.y - post.height - 0.18 * k} size={0.42 * k} /> : null}
    </View>
  );
});

/** Under and over everything that stands on any map (`depthOf` a spot on one is within a few thousand). */
const GROUND_DEPTH = -100_000;
const TOP_DEPTH = 100_000;
const LABEL_GRAIN = 8;
const grained = (value: number) => Math.round(value * LABEL_GRAIN) / LABEL_GRAIN;

const DARK_BETWEEN: Record<DungeonPlace, string> = { temple: colours.templeEdge, cellar: colours.cellarEdge, quarry: colours.quarryEdge };
const FieldArt = memo(function FieldArt({ cam, map }: { cam: PlainsCamera; map: PlainsMap }) {
  const mood = useMood();
  const art = artOf(map);
  const topLeft = cam.project([art.minX, 0, art.minZ]);
  const bottomRight = cam.project([art.maxX, 0, art.maxZ]);
  const box = { position: "absolute", zIndex: GROUND_DEPTH, left: topLeft.x, top: topLeft.y, width: bottomRight.x - topLeft.x, height: bottomRight.y - topLeft.y } as const;
  return <Image testID="plains-field-art" source={mood?.art.field ?? FIELD_ART[map]} style={box} />;
});

const PortalView = memo(function PortalView({ cam, portal, label, door }: { cam: PlainsCamera; portal: Portal; label: AnimatedStyle<ViewStyle> | null; door: boolean }) {
  const at = cam.project([portal.x, 0, portal.z]);
  const width = 1.7 * cam.k;
  return (
    <View pointerEvents="none" style={[styles.origin, { zIndex: depthOf(portal.z - 0.5) }]}>
      {door ? (
        <TrainDoorway cam={cam} at={portal} />
      ) : (
        <Image source={PORTAL_ART} style={{ position: "absolute", left: at.x - width / 2, top: at.y - width * (223 / 320) * 0.8, width, height: width * (223 / 320) }} />
      )}
      {label ? (
        <Reanimated.View style={[styles.portalLabel, styles.atOrigin, label]} testID={`plains-portal-${portal.to}`}>
          <Text style={styles.portalText} numberOfLines={1}>
            {portal.title}
          </Text>
          {portal.to === "garden" ? null : (
            <Text style={[styles.portalText, styles.portalLevel]} numberOfLines={1}>
              {recommendedLabel(portal.to)}
            </Text>
          )}
        </Reanimated.View>
      ) : null}
    </View>
  );
});

const ShutGateView = memo(function ShutGateView({ cam, gate, label }: { cam: PlainsCamera; gate: ShutGate; label: AnimatedStyle<ViewStyle> | null }) {
  const at = cam.project([gate.x, 0, gate.z]);
  const width = 1.7 * cam.k;
  const height = width * (223 / 320);
  const lock = 0.5 * cam.k;
  return (
    <View pointerEvents="none" style={[styles.origin, { zIndex: depthOf(gate.z - 0.5) }]}>
      <Image source={PORTAL_ART} style={{ position: "absolute", left: at.x - width / 2, top: at.y - height * 0.8, width, height, opacity: 0.45 }} />
      <View style={{ position: "absolute", left: at.x - lock / 2, top: at.y - height * 0.8 + height / 2 - lock / 2 }}>
        <Ionicons name="lock-closed" size={lock} color={garden.ink} />
      </View>
      {label ? (
        <Reanimated.View style={[styles.portalLabel, styles.atOrigin, label]} testID="plains-portal-shut">
          <Text style={styles.portalText} numberOfLines={1}>
            {gate.title}
          </Text>
          <Text style={[styles.portalText, styles.portalLevel]} numberOfLines={1}>
            {gate.note}
          </Text>
        </Reanimated.View>
      ) : null}
    </View>
  );
});

const shiftOf = (cam: PlainsCamera | null) => {
  const at = cam ? cam.project([0, 0, 0]) : { x: 0, y: 0 };
  return { x: at.x, y: at.y };
};

const cellKey = (cam: PlainsCamera | null) => {
  if (!cam) return null;
  const cell = sightCell(cam);
  return `${cell.x},${cell.z}`;
};

/** The room's clock for what drifts by itself (Loop.tsx): read once, as its loop begins. */
const useLoopTime = (frames: Frames<FieldView>, calm: boolean) => useMemo(() => (calm ? null : () => frames.get()?.now ?? 0), [frames, calm]);

const Scene = ({ frames, size, bottomClear, map, look, mark, buttons, calm, dark = null, watchPace }: Omit<FieldProps, "bagX">) => {
  const flat = useMemo(() => originCamera(size.width, size.height), [size.width, size.height]);
  const sight = useCallback((view: FieldView) => {
    const cam = camFor(size, view, bottomClear);
    return cam && sightOf(cam);
  }, [size, bottomClear]);
  // Reduce Motion stops the shake even with World's motion at full, as it does the skills' own (GrandFx).
  const still = useReducedMotion();
  const shift = useDrawn(frames, (view) => {
    const at = shiftOf(camFor(size, view, bottomClear));
    if (calm || still || !view) return at;
    const shaken = shakeOf(view);
    return { x: at.x + shaken.x, y: at.y + shaken.y };
  });
  const sliding = useAnimatedStyle(() => ({ transform: [{ translateX: shift.value.x }, { translateY: shift.value.y }] }));
  const artNow = useTicked(frames, (view) => (calm ? 0 : stepped(view?.now ?? 0, ART_STEP_MS)));
  const time = useLoopTime(frames, calm);
  const art = artOf(map);
  const sign = PLAINS[map].signpost;
  const keeper = keeperIn(map);
  const restSpot = restSpotIn(map);
  const mood = useMood();
  return (
    // A lit map's ground colour shows past its edge, where the camera drops below it to clear the controls.
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, mood?.art.ground ? { backgroundColor: mood.art.ground } : null]}>
      <Reanimated.View style={[StyleSheet.absoluteFill, sliding]} testID="plains-world">
        {/* Grouped with <>: in every frame of a fight React walks from each thing here that hasn't changed to the top of the app, and once for a group. */}
        <>
          {dark ? <DarkGround frames={frames} cam={flat} sight={(view) => camFor(size, view, bottomClear)} dark={dark} depth={GROUND_DEPTH} /> : <FieldArt cam={flat} map={map} />}
          {dark ? null : (
            <>
              {!hasFence(map) ? null : <Fence cam={flat} art={art} portals={PLAINS[map].portals} />}
              <View pointerEvents="none" style={[styles.origin, { zIndex: GROUND_DEPTH + 1 }]}>
                <Ground cam={flat} art={art} time={time} />
              </View>
            </>
          )}
        </>
        {mood ? <MoodPools cam={flat} mood={mood} depth={GROUND_DEPTH + 1} /> : null}
        {mood?.art.air ? <MoodAir air={mood.art.air} share={snowShare(PLAINS[map].snowfall)} shift={shift} time={time} width={size.width} height={size.height} near={false} depth={GROUND_DEPTH + 1} /> : null}
        {/* Before the warnings, and no deeper: they, and everyone, are drawn over it. */}
        <GrandFx frames={frames} cam={flat} sight={sight} depth={GROUND_DEPTH + 1} calm={calm} watch={watchPace} />
        <LiveMoves frames={frames} flat={flat} map={map} />
        <>
          {isDungeonPlace(map) ? <OtherRooms frames={frames} cam={flat} dungeon={map} colour={DARK_BETWEEN[map]} /> : null}
          {isDungeon(map) ? <DownRings frames={frames} cam={flat} /> : null}
          {PLAINS[map].tracks ? <Trains frames={frames} cam={flat} map={map} /> : null}
          {PLAINS[map].engine ? <EngineRails frames={frames} cam={flat} map={map} /> : null}
          {PLAINS[map].portals.map((portal) => (
            <FieldPortal key={`portal-${portal.to}`} frames={frames} size={size} bottomClear={bottomClear} flat={flat} portal={portal} buttons={buttons} map={map} />
          ))}
          {PLAINS[map].shut ? <FieldShutGate frames={frames} size={size} bottomClear={bottomClear} flat={flat} map={map} buttons={buttons} /> : null}
          {sign ? <SignpostView cam={flat} sign={sign} mark={mark} now={artNow} /> : null}
          {keeper ? <KeeperArt cam={flat} keeper={keeper} /> : null}
          {restSpot ? <RestRing frames={frames} flat={flat} map={map} spot={restSpot} /> : null}
          <FieldTrees frames={frames} size={size} bottomClear={bottomClear} flat={flat} map={map} dark={dark} />
          {dark ? <Crystals frames={frames} cam={flat} dark={dark} /> : null}
          {hasMeadow(map) && !dark ? <FieldPlants frames={frames} size={size} bottomClear={bottomClear} flat={flat} calm={calm} /> : null}
        </>
        <Cast frames={frames} size={size} bottomClear={bottomClear} flat={flat} look={look} map={map} calm={calm} dark={dark} />
      </Reanimated.View>
      <>
        <FieldTooLow frames={frames} size={size} bottomClear={bottomClear} map={map} buttons={buttons} />
        <FieldShutNote frames={frames} size={size} bottomClear={bottomClear} map={map} buttons={buttons} />
        {calm || dark || !hasSky(map) ? null : <FieldBirds frames={frames} size={size} now={artNow} />}
        {mood ? mood.art.air && mood.nearAir ? <MoodAir air={mood.art.air} share={snowShare(PLAINS[map].snowfall)} shift={shift} time={time} width={size.width} height={size.height} near /> : null : PLAINS[map].snowfall ? <Snowfall k={flat.k} height={size.height} time={time} count={PLAINS[map].snowfall} /> : null}
      </>
    </View>
  );
};

const useSight = (frames: Frames<FieldView>, size: Stage, bottomClear: number) => {
  const cell = useFrame(frames, (view) => cellKey(camFor(size, view, bottomClear)));
  return useMemo(() => {
    const [x, z] = (cell ?? "0,0").split(",").map(Number);
    return sightAround(size.width, size.height, { x, z });
  }, [size.width, size.height, cell]);
};

const FieldPlants = ({ frames, size, bottomClear, flat, calm }: { frames: Frames<FieldView>; size: Stage; bottomClear: number; flat: PlainsCamera; calm: boolean }) => {
  const sight = useSight(frames, size, bottomClear);
  return <Plants map={size.map} cam={flat} sight={sight} time={useLoopTime(frames, calm)} />;
};

const FieldPortal = ({ frames, size, bottomClear, flat, portal, buttons, map }: { frames: Frames<FieldView>; size: Stage; bottomClear: number; flat: PlainsCamera; portal: Portal; buttons: ButtonRow; map: PlainsMap }) => {
  const door = isTrainDoor(map, portal);
  const labelOf = (view: FieldView | null) => {
    const cam = camFor(size, view, bottomClear);
    if (!cam || !portalInView(cam.project([portal.x, 0, portal.z]), 1.7 * cam.k, cam)) return null;
    const spot = portalLabelAt(cam, portal, buttons);
    const shift = cam.project([0, 0, 0]);
    return { left: grained(spot.left - shift.x), top: grained(spot.top - shift.y) };
  };
  const shown = useFrame(frames, (view) => labelOf(view) !== null);
  const spot = useDrawn(frames, (view) => labelOf(view) ?? AT_ORIGIN);
  const at = useAnimatedStyle(() => ({ transform: [{ translateX: spot.value.left }, { translateY: spot.value.top }] }));
  return (
    <>
      <PortalView cam={flat} portal={portal} label={shown ? at : null} door={door} />
      {door ? <FieldTrainDoors frames={frames} flat={flat} map={map} portal={portal} /> : null}
    </>
  );
};

/** A train's doors closing in front of whoever waits in the doorway (`doorsShut`), drawn just in front of the gate. */
const FieldTrainDoors = ({ frames, flat, map, portal }: { frames: Frames<FieldView>; flat: PlainsCamera; map: PlainsMap; portal: Portal }) => {
  const waits = useRef<DoorWaits>(new Map()).current;
  const shut = useFrame(frames, (view) => (view ? doorsShut(map, portal, [view.me, ...view.others], view.now, waits) : 0));
  return (
    <View pointerEvents="none" style={[styles.origin, { zIndex: depthOf(portal.z + DOORS_FRONT) }]}>
      <TrainDoors cam={flat} at={portal} shut={shut} />
    </View>
  );
};

/** In front of anyone a gate takes (within its reach, 0.8). */
const DOORS_FRONT = 0.85;

const AT_ORIGIN = { left: 0, top: 0 };

const FieldShutGate = ({ frames, size, bottomClear, flat, map, buttons }: { frames: Frames<FieldView>; size: Stage; bottomClear: number; flat: PlainsCamera; map: PlainsMap; buttons: ButtonRow }) => {
  const gate = PLAINS[map].shut;
  const labelOf = (view: FieldView | null) => {
    const cam = camFor(size, view, bottomClear);
    if (!gate || !cam || !portalInView(cam.project([gate.x, 0, gate.z]), 1.7 * cam.k, cam)) return null;
    const spot = portalLabelAt(cam, gate, buttons);
    const shift = cam.project([0, 0, 0]);
    return { left: grained(spot.left - shift.x), top: grained(spot.top - shift.y) };
  };
  const shown = useFrame(frames, (view) => labelOf(view) !== null);
  const spot = useDrawn(frames, (view) => labelOf(view) ?? AT_ORIGIN);
  const at = useAnimatedStyle(() => ({ transform: [{ translateX: spot.value.left }, { translateY: spot.value.top }] }));
  return gate ? <ShutGateView cam={flat} gate={gate} label={shown ? at : null} /> : null;
};

const FieldShutNote = ({ frames, size, bottomClear, map, buttons }: { frames: Frames<FieldView>; size: Stage; bottomClear: number; map: PlainsMap; buttons: ButtonRow }) => {
  const spot = useEveryFrame(
    frames,
    (view) => {
      const cam = camFor(size, view, bottomClear);
      const onShut = view ? shutGateAt(map, view.me) : null;
      return cam && onShut ? tooLowSpot(cam, onShut, buttons) : NO_LABEL;
    },
    sameEntries
  );
  const closed = PLAINS[map].shut?.closed;
  return closed !== undefined && spot.left !== null && spot.top !== null ? <ShutNote left={spot.left} top={spot.top} text={closed} /> : null;
};

const NO_LABEL: { left: number | null; top: number | null } = { left: null, top: null };

const FieldTrees = ({ frames, size, bottomClear, flat, map, dark }: { frames: Frames<FieldView>; size: Stage; bottomClear: number; flat: PlainsCamera; map: PlainsMap; dark: Dark | null }) => {
  const trees = dark ? dark.field.trees : treesOf(map);
  const shown = useFrame(
    frames,
    (view) => {
      const cam = camFor(size, view, bottomClear);
      return cam ? trees.filter((tree) => inView(cam, tree, treeReach(tree.kind), treeTall(tree.kind))) : NO_TREES;
    },
    sameList
  );
  return (
    <>
      {shown.map((tree) => (
        <FieldTree key={tree.id} frames={frames} flat={flat} tree={tree} dark={dark} />
      ))}
    </>
  );
};

type PlacedTree = ReturnType<typeof treesOf>[number];
const NO_TREES: PlacedTree[] = [];

const FieldTree = ({ frames, flat, tree, dark }: { frames: Frames<FieldView>; flat: PlainsCamera; tree: PlacedTree; dark: Dark | null }) => {
  const opacity = useEasedFrame(frames, (view) => treeFade(flat, tree, view && view.me, tree.kind) * (dark && view ? dark.seen(view, tree) : 1));
  return <Tree cam={flat} at={tree} kind={tree.kind} opacity={opacity} />;
};

const FieldTooLow = ({ frames, size, bottomClear, map, buttons }: { frames: Frames<FieldView>; size: Stage; bottomClear: number; map: PlainsMap; buttons: ButtonRow }) => {
  const spot = useEveryFrame(
    frames,
    (view) => {
      const cam = camFor(size, view, bottomClear);
      const onPortal = view ? portalAt(map, view.me) : null;
      return cam && view && onPortal && tooLowFor(view.me.level, onPortal.to) && !walksInAtAnyLevel(onPortal.to) ? tooLowSpot(cam, onPortal, buttons) : NO_LABEL;
    },
    sameEntries
  );
  return spot.left !== null && spot.top !== null ? <TooLow left={spot.left} top={spot.top} /> : null;
};

const FieldBirds = ({ frames, size, now }: { frames: Frames<FieldView>; size: Stage; now: SharedValue<number> }) => {
  const flying = useFrame(frames, (view) => birdsFlying(stepped(view?.now ?? 0, ART_STEP_MS)));
  return <Birds width={size.width} height={size.height} now={now} flying={flying} />;
};

/** `boss`: where the map's boss is, for its fight music (`bossNear`). */
type Roster = { monsters: readonly number[]; others: readonly string[]; me: string; under: boolean; rain: boolean; line: boolean; timer: boolean; boss: BossSight };

const NO_ROSTER: Roster = { monsters: [], others: [], me: "", under: false, rain: false, line: false, timer: false, boss: "none" };

const sameRoster = (a: Roster, b: Roster) => a.me === b.me && a.boss === b.boss && a.under === b.under && a.rain === b.rain && a.line === b.line && a.timer === b.timer && sameList(a.monsters, b.monsters) && sameList(a.others, b.others);

/** The tallest mini boss (the Big Track Cricket, 2.55), with its name and HP bar over it. */
const MINI_TALL = 3.4;

const monsterInView = (cam: PlainsCamera, m: SeenMonster) => inView(cam, m, isBossKind(m.kind) ? (stompOf(m.kind)?.radius ?? STOMP_RADIUS) + 1 : isMiniKind(m.kind) ? 2 * MONSTER_REACH : MONSTER_REACH, isBossKind(m.kind) ? 3.4 : isMiniKind(m.kind) ? MINI_TALL + flyHigh(m.kind) : flightOf(m.kind) ? MONSTER_TALL + flyHigh(m.kind) : MONSTER_TALL);

/** Where a held Arrow Rain or Sanctuary is aimed: the circle drawn on the ground while you hold it. Gale Arrow is ground-aimed too, but draws its own line (`LiveGaleAim`). */
const rainAimOf = (view: FieldView) => (view.me.charged !== undefined && aimsCircle(view.me.charged) ? (view.skills.aim?.spot ?? null) : null);

const rosterOf = (cam: PlainsCamera | null, view: FieldView | null, map: PlainsMap): Roster => {
  if (!cam || !view) return NO_ROSTER;
  const { now } = view;
  const inSight = (m: SeenMonster) => monsterInView(cam, m);
  return {
    monsters: view.monsters.filter(inSight).map((m) => m.id),
    boss: view.dungeon?.stage === "rest" ? "none" : bossSightOf(view.monsters, inSight),
    others: view.others.filter((f) => inView(cam, f, FIGHTER_REACH, FIGHTER_REACH)).map((f) => f.id),
    me: view.me.id,
    under: view.effects.some((e) => (e.kind === "corpse" && now - e.at <= corpseLasts(e)) || (e.kind === "trail" && now - e.at <= TRAIL_MS) || (e.kind === "zone" && isGroundZone(e.skill) && now - e.at <= zoneLasts(e.skill, e.lasts)) || (e.kind === "shot" && e.shot === "arrow" && now - e.at <= SHOT_MS)),
    rain: (rainAimOf(view) !== null || view.me.charged === "galearrow") && view.me.charging !== null && view.me.charging !== undefined,
    line: view.skills.line !== null,
    timer: view.me.portalSince !== null && portalAt(map, view.me) !== null,
  };
};

const Cast = ({ frames, size, bottomClear, flat, look, map, calm, dark }: { frames: Frames<FieldView>; size: Stage; bottomClear: number; flat: PlainsCamera; look: Look; map: PlainsMap; calm: boolean; dark: Dark | null }) => {
  const dusk = useDusk();
  const pale = dusk || dark !== null;
  const roster = useFrame(frames, (view) => rosterOf(camFor(size, view, bottomClear), view, map), sameRoster);
  useEffect(() => {
    bossNear.follow(map, roster.boss);
  }, [map, roster.boss]);
  // A fight's music doesn't follow you out of the field.
  useEffect(() => () => bossNear.reset(), []);
  return (
    <>
      {roster.under ? <LiveUnder frames={frames} flat={flat} look={look} /> : null}
      {roster.me ? <FieldReach frames={frames} flat={flat} id={roster.me} /> : null}
      {roster.monsters.map((id) => (
        <FieldMonster key={`m${id}`} frames={frames} flat={flat} id={id} dark={dark} />
      ))}
      {roster.others.map((id) => (
        <FieldFighter key={id} frames={frames} flat={flat} id={id} look={null} pale={pale} />
      ))}
      {roster.rain ? <LiveRain frames={frames} flat={flat} map={map} /> : null}
      {roster.rain ? <LiveGaleAim frames={frames} flat={flat} map={map} /> : null}
      {roster.line ? <LiveLineAim frames={frames} flat={flat} /> : null}
      {roster.me ? <FieldFighter key={roster.me} frames={frames} flat={flat} id={roster.me} look={look} /> : null}
      <View pointerEvents="none" style={[styles.origin, { zIndex: TOP_DEPTH }]}>
        {hasMeadow(map) && !dark ? <FieldButterflies frames={frames} size={size} bottomClear={bottomClear} flat={flat} calm={calm} /> : null}
      </View>
      {roster.timer ? <LivePortalTimer frames={frames} flat={flat} map={map} /> : null}
      {roster.timer ? <PortalTicks frames={frames} map={map} /> : null}
    </>
  );
};

const FieldButterflies = ({ frames, size, bottomClear, flat, calm }: { frames: Frames<FieldView>; size: Stage; bottomClear: number; flat: PlainsCamera; calm: boolean }) => {
  const sight = useSight(frames, size, bottomClear);
  return <Butterflies cam={flat} art={artOf(size.map)} sight={sight} time={useLoopTime(frames, calm)} />;
};

const LiveMoves = ({ frames, flat, map }: { frames: Frames<FieldView>; flat: PlainsCamera; map: PlainsMap }) => {
  // A bat's last heal still fades out after its burst ends and its move is gone (CodeRabbit on #984).
  const moving = useFrame(frames, (view) => view !== null && view.monsters.some((m) => m.move || m.drained));
  return moving ? <LiveMovesNow frames={frames} flat={flat} map={map} /> : null;
};

const LiveMovesNow = ({ frames, flat, map }: { frames: Frames<FieldView>; flat: PlainsCamera; map: PlainsMap }) => {
  const mood = useMood();
  const boldBirds = mood !== null && birdsStandOut(mood.art);
  const view = useFrame(frames, (frame) => frame);
  if (!view) return null;
  const { now } = view;
  return (
    <>
      <View pointerEvents="none" style={[styles.origin, { zIndex: GROUND_DEPTH + 2 }]}>
        {view.monsters.map((m) => (m.post ? <KiteString key={`string${m.id}`} cam={flat} post={m.post} kite={m} high={kiteHigh(m, now)} /> : null))}
        {view.monsters.map((m) => (m.move ? <MoveMark key={`mark${m.id}`} cam={flat} map={map} kind={m.kind} move={m.move} now={now} owner={m.id} dusk={boldBirds} /> : null))}
      </View>
      {view.monsters.map((m) => (m.drained ? <Drained key={`drain${m.id}`} view={view} cam={flat} monster={m} drained={m.drained} now={now} shownAt={view.shownAt} /> : null))}
      {view.monsters.map((m) => (m.move ? <MoveShot key={`shot${m.id}`} cam={flat} map={map} kind={m.kind} move={m.move} now={now} /> : null))}
    </>
  );
};

/**
 * What the bat's bites drained (Fable on #984: a heal nobody sees isn't an attack): a red thread from each fighter it
 * bit to it, and the HP it got back over it in green, fading out DRAIN_SHOWN_MS after its last bite.
 */
const Drained = ({ view, cam, monster, drained, now, shownAt }: { view: FieldView; cam: PlainsCamera; monster: SeenMonster; drained: NonNullable<SeenMonster["drained"]>; now: number; shownAt: number }) => {
  // `drained.at` is in the room's time, not shifted for playout like a move's: age it on the room's time shown now.
  const t = (shownAt - drained.at) / DRAIN_SHOWN_MS;
  if (t < 0 || t >= 1) return null;
  const bat = cam.project([monster.x, 0.55 + hawkHeight(monster, now), monster.z]);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: depthOf(monster.z) + 2, opacity: Math.min(1, (1 - t) * 3) }]} testID="plains-bat-drain">
      {drained.from.map((id) => {
        const victim = fighterIn(view, id);
        if (!victim) return null;
        const from = cam.project([victim.x, 1.1, victim.z]);
        const dx = bat.x - from.x;
        const dy = bat.y - from.y;
        const width = Math.hypot(dx, dy) * Math.min(1, t * 4);
        const angle = Math.atan2(dy, dx);
        return <View key={id} style={[styles.drain, { left: from.x + (Math.cos(angle) * width) / 2 - width / 2, top: from.y + (Math.sin(angle) * width) / 2 - 1.5, width, transform: [{ rotate: `${angle}rad` }] }]} />;
      })}
      <Text style={[styles.heal, { left: bat.x - 40, top: bat.y - 48 - t * 28 }]}>{`+${drained.hp}`}</Text>
    </View>
  );
};

const LiveUnder = ({ frames, flat, look }: { frames: Frames<FieldView>; flat: PlainsCamera; look: Look }) => {
  const view = useFrame(frames, (frame) => frame);
  if (!view) return null;
  const { now } = view;
  const layers: Record<"corpse" | "trail" | "zone" | "shot", Effect[]> = { corpse: [], trail: [], zone: [], shot: [] };
  for (const effect of view.effects) {
    const kind = effect.kind;
    if (kind === "corpse" || kind === "trail" || kind === "zone" || kind === "shot") layers[kind].push(effect);
  }
  return (
    <>
      {layers.corpse.map((e) => (e.kind === "corpse" && now - e.at <= corpseLasts(e) ? <CorpseView key={`c${e.id}`} cam={flat} corpse={e} now={now} /> : null))}
      {layers.trail.map((e) =>
        e.kind === "trail" && now - e.at <= TRAIL_MS ? (
          <View key={`t${e.id}`} pointerEvents="none" style={[styles.origin, { zIndex: e.skill === "blink" ? GROUND_DEPTH + 2 : depthOf(Math.min(e.from.z, e.to.z)) - 1 }]}>
            <SkillTrail cam={flat} from={e.from} to={e.to} age={now - e.at} skill={e.skill} />
          </View>
        ) : null
      )}
      {layers.zone.map((e) =>
        e.kind === "zone" && isGroundZone(e.skill) && now >= e.at && now - e.at <= zoneLasts(e.skill, e.lasts) ? (
          <View key={`z${e.id}`} pointerEvents="none" style={[styles.origin, { zIndex: GROUND_DEPTH + 2 }]}>
            <ZoneFx cam={flat} skill={e.skill} at={e} heading={e.heading} size={e.size} lasts={e.lasts} age={now - e.at} />
          </View>
        ) : null
      )}
      {layers.shot.map((e) => {
        if (e.kind !== "shot" || e.shot !== "arrow" || now < e.at || now - e.at > SHOT_MS) return null;
        const shooter = e.by === view.me.id ? { look, gear: view.me.gear } : othersById(view).get(e.by);
        return <FlyingArrow key={`a${e.id}`} cam={flat} from={e.from} to={e.to} rise={shotRise(view, e.monster, flat.k)} age={now - e.at} look={shooter?.look ?? null} size={weaponLook(gearSeen(shooter?.gear).sword).size} kneel={e.rolled ? ROLL_KNEEL : 0} heavy={e.heavy === true} gold={e.gold === true} />;
      })}
    </>
  );
};

/**
 * Where a held Leap will land, as the room will work it out (`leapLanding`): Guardian Leap's beside the party member in
 * most trouble, when there is one, else the aim. The friend is picked from the fighters a release would pick from
 * (`fightersNow`), not the ones drawn a moment behind.
 */
const leapAimOf = (view: FieldView, skill: LeapSkill, aim: { x: number; z: number }, map: PlainsMap) => {
  const leap = leapOf(Math.max(1, jobSkillLevel(view.skills.jobLearned, skill)), skill);
  const friend = leap.guard ? friendInTrouble({ id: view.me.id, x: view.me.x, z: view.me.z, party: view.me.party }, view.fightersNow, leap.guard.reach) : null;
  // Where it really comes down, short of a block in the way, with a friend or not (CodeRabbit on #1032).
  return leapLanding(view.me, aim, friend, leap.airMs, map).to;
};

const LiveRain = ({ frames, flat, map }: { frames: Frames<FieldView>; flat: PlainsCamera; map: PlainsMap }) => {
  const view = useFrame(frames, (frame) => frame);
  const rainAim = view ? rainAimOf(view) : null;
  if (!view || !rainAim || view.me.charging === null || view.me.charging === undefined) return null;
  // An Arrow Storm's circle is its own, wider one; anything else held here is an Arrow Rain.
  const rained = view.me.charged === "arrowstorm" ? "arrowstorm" : "arrowrain";
  return (
    <View pointerEvents="none" style={[styles.origin, { zIndex: GROUND_DEPTH + 2 }]}>
      {isLeapSkill(view.me.charged) ? (
        <LeapAim cam={flat} at={leapAimOf(view, view.me.charged, rainAim, map)} radius={leapOf(Math.max(1, jobSkillLevel(view.skills.jobLearned, view.me.charged)), view.me.charged).radius} now={view.now} />
      ) : isHavenSkill(view.me.charged) ? (
        <SanctuaryAim cam={flat} at={rainAim} radius={jobRadius(view.me.charged, Math.max(1, jobSkillLevel(view.skills.jobLearned, view.me.charged)))} now={view.now} />
      ) : view.me.charged === "fallingstar" || view.me.charged === "meteororb" ? (
        <StarAim cam={flat} at={rainAim} radius={jobRadius(view.me.charged, Math.max(1, jobSkillLevel(view.skills.jobLearned, view.me.charged)))} now={view.now} />
      ) : view.me.charged === "starfall" || view.me.charged === "meteorshower" ? (
        <StarfallAim cam={flat} from={view.me} at={rainAim} radius={jobRadius(view.me.charged, Math.max(1, jobSkillLevel(view.skills.jobLearned, view.me.charged)))} now={view.now} skill={view.me.charged} />
      ) : view.me.charged === "stormwall" ? (
        <StormWallAim cam={flat} from={view.me} at={rainAim} length={stormWall(Math.max(1, jobSkillLevel(view.skills.jobLearned, "stormwall"))).length} now={view.now} />
      ) : (
        <RainCharge cam={flat} at={rainAim} radius={jobRadius(rained, Math.max(1, jobSkillLevel(view.skills.jobLearned, rained)))} share={chargeGrowth(rained, view.now - view.me.charging)} now={view.now} />
      )}
    </View>
  );
};

const LiveGaleAim = ({ frames, flat, map }: { frames: Frames<FieldView>; flat: PlainsCamera; map: PlainsMap }) => {
  const view = useFrame(frames, (frame) => frame);
  if (!view || view.me.charged !== "galearrow" || view.me.charging === null || view.me.charging === undefined || view.me.dead) return null;
  const heading = view.skills.aim?.heading ?? view.me.heading;
  return (
    <View pointerEvents="none" style={[styles.origin, { zIndex: GROUND_DEPTH + 2 }]}>
      <LaneAim cam={flat} at={view.me} heading={heading} length={galeLength(view.me, heading, map)} now={view.now} />
    </View>
  );
};

/** A held Arcane Orb's lane, as wide as its orb: where it rolls if you let go now (`lineAim`). */
const LiveLineAim = ({ frames, flat }: { frames: Frames<FieldView>; flat: PlainsCamera }) => {
  const view = useFrame(frames, (frame) => frame);
  const line = view?.skills.line;
  if (!view || !line || view.me.dead) return null;
  return (
    <View pointerEvents="none" style={[styles.origin, { zIndex: GROUND_DEPTH + 2 }]}>
      <LaneAim cam={flat} at={view.me} heading={line.heading} length={line.length} now={view.now} width={line.width} tint={ORB_LANE} testID="plains-orb-aim" />
    </View>
  );
};

/** A soft tick each second you stand on a gate, from the moment you step on until the wait is up (`PORTAL_STAND_MS`): a stalled room's clock running on doesn't tick on. */
const PortalTicks = ({ frames, map }: { frames: Frames<FieldView>; map: PlainsMap }) => {
  const second = useFrame(frames, (view) => {
    if (view === null || view.me.portalSince === null || portalAt(map, view.me) === null) return null;
    const waited = view.now - view.me.portalSince;
    // A newer snapshot's wait can start a moment ahead of the clock: no tick until it has.
    return waited >= 0 && waited < PORTAL_STAND_MS ? Math.floor(waited / 1000) : null;
  });
  useEffect(() => {
    if (second !== null) playEffect("gate-tick");
  }, [second]);
  return null;
};

const LivePortalTimer = ({ frames, flat, map }: { frames: Frames<FieldView>; flat: PlainsCamera; map: PlainsMap }) => {
  const view = useFrame(frames, (frame) => frame);
  if (!view) return null;
  const standing = view.me.portalSince;
  const onPortal = portalAt(map, view.me);
  return (
    <>
      {PLAINS[map].portals.map((portal) => {
        if (standing === null || onPortal !== portal) return null;
        const at = flat.project([portal.x, 0, portal.z]);
        const width = 1.3 * flat.k;
        return (
          <View key={`timer-${portal.to}`} style={[styles.portalTrack, { zIndex: TOP_DEPTH, left: at.x - width / 2, top: at.y + 0.42 * flat.k, width }]} testID="plains-portal-timer">
            <View style={[styles.portalFill, { width: `${Math.min(100, (100 * (view.now - standing)) / PORTAL_STAND_MS)}%` }]} />
          </View>
        );
      })}
    </>
  );
};

const TOO_LOW_WIDTH = 240;
type Portal = (typeof PLAINS)[PlainsMap]["portals"][number];
type ShutGate = NonNullable<(typeof PLAINS)[PlainsMap]["shut"]>;

/** Over the portal, kept on screen and clear of the top-right buttons (Plains QA on #760). */
const portalLabelAt = (cam: PlainsCamera, portal: Portal | ShutGate, buttons: ButtonRow) => {
  const at = cam.project([portal.x, 0, portal.z]);
  return labelSpot({ left: at.x - LABEL_WIDTH / 2, top: at.y - 1.7 * cam.k * 0.85 - ("to" in portal && portal.to === "garden" ? 24 : 40) }, cam, buttons);
};

/** Just under the portal's label, so it is never under the top-right buttons either (Plains QA on #761). */
const tooLowSpot = (cam: PlainsCamera, portal: Portal | ShutGate, buttons: ButtonRow) => {
  const label = portalLabelAt(cam, portal, buttons);
  return labelSpot({ left: label.left + LABEL_WIDTH / 2 - TOO_LOW_WIDTH / 2, top: label.top + LABEL_HEIGHT }, cam, buttons, TOO_LOW_WIDTH);
};

const TooLow = ({ left, top }: { left: number; top: number }) => (
  <Text style={[styles.tooLow, { left, top }]} testID="plains-too-low">
    Your level is too low for this area
  </Text>
);

const ShutNote = ({ left, top, text }: { left: number; top: number; text: string }) => (
  <Text style={[styles.tooLow, styles.shutNote, { left, top }]} testID="plains-shut-note">
    {text}
  </Text>
);

/** How long a corpse is on screen: its knockback (when the room sent it), then the fade. */
const corpseLasts = (corpse: Extract<Effect, { kind: "corpse" }>) => (corpse.to ? (corpse.wait ?? 0) + KNOCK_MS : 0) + CORPSE_MS;

/**
 * A killed snail is knocked back like any hit, its bar at 0, and only then fades (Daniel, 5 Dec: "they'll get hit
 * and you'll see that their health is on 0 as they get knocked back, and after that finishes they fade and die").
 * The kill, EXP and drops are still the room's, at the hit.
 */
const CorpseView = ({ cam, corpse, now }: { cam: PlainsCamera; corpse: Extract<Effect, { kind: "corpse" }>; now: number }) => {
  const art = ART[corpse.monster];
  // Its bar drains from what the monster's showed as it died, rather than starting empty, over DRAIN_MS from when the
  // corpse is first drawn, whether or not the hit knocked it back (Fable on #1014).
  const still = useReducedMotion();
  const mood = useMood();
  const [bar] = useState(() => ({ from: takeShare(corpse.of), at: now }));
  const barShare = corpseShare(bar.from, now - bar.at, still);
  const age = now - corpse.at;
  const wait = corpse.wait ?? 0;
  const knocked = corpse.to ? wait + KNOCK_MS : 0;
  if (corpse.to && age < knocked) {
    const share = Math.max(0, Math.min(1, (age - wait) / KNOCK_MS));
    const eased = 1 - (1 - share) * (1 - share);
    const x = corpse.x + (corpse.to.x - corpse.x) * eased;
    const z = corpse.z + (corpse.to.z - corpse.z) * eased;
    const foot = cam.project([x, 0, z]);
    return (
      <View pointerEvents="none" style={[styles.origin, { zIndex: depthOf(z), transform: [{ translateX: foot.x }, { translateY: foot.y }] }]} testID="plains-corpse-knocked">
        <MonsterArt k={cam.k} kind={corpse.monster} level={corpse.level} right={!facesCamera(corpse.monster) && corpse.to.x < corpse.x} hit lift={0} glide={0} hp={barShare} top={1} barStill ring={null} stomp={null} />
      </View>
    );
  }
  const end = corpse.to ?? corpse;
  const foot = cam.project([end.x, 0, end.z]);
  const width = art.width * cam.k;
  const height = width * art.aspect;
  const opacity = 1 - (age - knocked) / CORPSE_MS;
  const lit = moodArtOf(mood, corpse.monster);
  const lies = { position: "absolute", zIndex: depthOf(end.z), left: foot.x - width / 2, top: foot.y - height, width, height, opacity } as const;
  return (
    <>
      {lit ? (
        <View pointerEvents="none" style={[lies, styles.sheet]} testID="plains-corpse">
          <LitBody art={lit} right={false} flying={false} dying />
        </View>
      ) : (
        <ArtImage picture={art.dying} style={lies} testID="plains-corpse" />
      )}
      {barShare > 0 ? (
        <View pointerEvents="none" style={[styles.origin, { zIndex: depthOf(end.z), opacity, transform: [{ translateX: foot.x }, { translateY: foot.y }] }]}>
          <HpBar k={cam.k} top={-height - 30 + LABEL_TO_HP_BAR} share={barShare} boss={isBossKind(corpse.monster)} mini={isMiniKind(corpse.monster)} still />
        </View>
      ) : null}
    </>
  );
};

const ART_STEP_MS = 33;
const NAME_TAG_HALF_WIDTH = 60;
const NAME_TAG_HALF_HEIGHT = 8;
const stepped = (now: number, ms: number) => Math.floor(now / ms) * ms;

const sameCardFighter = (a: SeenFighter | null, b: SeenFighter | null) =>
  a === b || (a !== null && b !== null && a.id === b.id && a.name === b.name && a.level === b.level && a.exp === b.exp && a.hp === b.hp && a.dead === b.dead && a.gear === b.gear && a.job === b.job && a.party === b.party && a.partyable === b.partyable);

type TappedFighterProps = {
  frames: Frames<FieldView>;
  id: string;
  party: PartyShown | null | undefined;
  asked: boolean;
  onAsk: (to: string, kind: "invite" | "join") => void;
  onProfile: (memberId: Id<"worldMembers">, name: string) => void;
  onClose: () => void;
};

/** The tapped player's card, kept to what the room shows of them now; it closes when they leave the map. */
const TappedFighter = ({ frames, id, party, asked, onAsk, onProfile, onClose }: TappedFighterProps) => {
  const fighter = useFrame(frames, (view) => fighterIn(view, id), sameCardFighter);
  const mine = useFrame(frames, (view) => view?.me.id === id);
  if (!fighter) return null;
  if (mine) return <FighterCard fighter={fighter} mine onProfile={onProfile} onClose={onClose} />;
  return <FighterCard fighter={fighter} party={partyActionFor(fighter, party, asked, (kind) => onAsk(fighter.id, kind))} onProfile={onProfile} onClose={onClose} />;
};

const TOAST_MS = 3500;

const PartyToast = ({ note }: { note: { text: string; at: number } | null }) => {
  const [hidden, setHidden] = useState<number | null>(null);
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setHidden(note.at), TOAST_MS);
    return () => clearTimeout(timer);
  }, [note]);
  const shown = note && hidden !== note.at ? note : null;
  return shown ? (
    <View pointerEvents="none" style={styles.partyToast} testID="plains-party-note">
      <Text style={styles.partyToastText}>{shown.text}</Text>
    </View>
  ) : null;
};

const PlainsQuestCard = ({
  frames,
  map,
  maps,
  unsavedKills,
  onClaim,
  onAccepted,
  onClose,
}: {
  frames: Frames<FieldView>;
  map: PlainsMap;
  maps: readonly PlainsMap[] | null;
  unsavedKills: KillCount["unsavedBy"];
  onClaim: (quest: QuestId) => Promise<boolean>;
  onAccepted: () => void;
  onClose: () => void;
}) => {
  const nearSign = useFrame(frames, (view) => view !== null && !view.me.dead && atSignpost(map, view.me));
  return <QuestCard intro={false} maps={maps} unsavedKills={unsavedKills} acceptIn={map} atSignpost={nearSign} onClaim={onClaim} onAccepted={onAccepted} onClose={onClose} />;
};

const PlainsQuestsTab = ({ frames, map, unsavedKills, onClaim, onAccepted, onClose }: { frames: Frames<FieldView>; map: PlainsMap; unsavedKills: KillCount["unsavedBy"]; onClaim: (quest: QuestId) => Promise<boolean>; onAccepted: () => void; onClose: () => void }) => {
  const nearSign = useFrame(frames, (view) => view !== null && !view.me.dead && atSignpost(map, view.me));
  return <QuestsTab unsavedKills={unsavedKills} acceptIn={map} atSignpost={nearSign} onClaim={onClaim} onAccepted={onAccepted} onClose={onClose} />;
};

/** How far a snail fades while the room is quiet: still there, plainly not live. */
const STALLED_FADE = 0.55;

const monstersById = perFrame((view: FieldView) => new Map(view.monsters.map((m) => [m.id, m])));
const othersById = perFrame((view: FieldView) => new Map(view.others.map((f) => [f.id, f])));

const monsterIn = (view: FieldView | null, id: number) => (view ? (monstersById(view).get(id) ?? null) : null);

const HIDDEN_PLACE = { x: 0, y: 0, zIndex: 0, opacity: 0 };
const RESTING_MOTION: MonsterMotion = { lift: 0, glide: 0, tilt: 0, ring: 1, high: 0, flap: RESTING_WINGS, stomp: null, windup: null, flown: null };
const HIDDEN_MONSTER = { place: HIDDEN_PLACE, motion: RESTING_MOTION };

/** How high a stray kite flies on its string: it swoops low to strike, and climbs again as it is snapped back. */
const KITE_HIGH = 0.8;
const KITE_LOW = 0.15;
const kiteHigh = (monster: SeenMonster, now: number) => {
  if (MONSTERS[monster.kind].tether === undefined) return 0;
  const clock = monster.move ? poseClock(monster.kind, monster.move, now) : null;
  return clock ? KITE_HIGH - (KITE_HIGH - KITE_LOW) * clock.flown : KITE_HIGH;
};

/** Where a monster is, which changes every frame it walks, and how its body moves, which changes less often: told to Reanimated apart, so a step leaves its pose alone. */
const monsterPlace = (cam: PlainsCamera, view: FieldView | null, id: number, dark: Dark | null) => {
  const monster = monsterIn(view, id);
  if (!view || !monster) return HIDDEN_MONSTER;
  const spec = MONSTERS[monster.kind];
  const foot = cam.project([monster.x, 0, monster.z]);
  const tick = stepped(view.now, ART_STEP_MS);
  const born = Math.max(0, Math.min(1, (tick - monster.bornAt) / SPAWN_MS));
  const stillWhenIdle = spec.gait === "hop" || spec.gait === "leap" || spec.gait === "bound" || spec.gait === "trot" || spec.gait === "wiggle" || spec.gait === "inch" || spec.gait === "clatter" || spec.gait === "toddle" || spec.gait === "patter" || spec.gait === "bustle" || spec.gait === "gust" || spec.gait === "tumble" || spec.gait === "spring" || spec.gait === "twirl" || spec.gait === "pogo" || spec.gait === "slide" || spec.gait === "heave" || spec.gait === "bristle" || spec.gait === "lollop" || spec.gait === "totter" || spec.gait === "drift" || spec.gait === "bob" || spec.gait === "plod" || spec.gait === "trundle" || spec.gait === "creep" || spec.gait === "strut" || spec.gait === "slosh" || spec.gait === "skitter" || spec.gait === "flap" || spec.gait === "rattle" || spec.gait === "lope" || spec.gait === "pounce" || spec.gait === "dig" || spec.gait === "sniff" || spec.gait === "flop" || spec.gait === "scamper" || spec.gait === "sneak";
  const aloft = flightOf(monster.kind) !== undefined && hawkHeight(monster, tick) > 0;
  const stomp = monster.stompAt !== undefined && monster.stompAt !== null ? Math.max(0, Math.min(1, (view.now - monster.stompAt) / stompWindupOf(monster.kind, monster.stompAgain))) : null;
  const clock = monster.move ? poseClock(monster.kind, monster.move, view.now) : null;
  const windup = clock ? clock.windup : null;
  const flown = clock ? (clock.kind === "throw" && clock.flown * clock.flightMs >= THROW_FOLLOW_MS ? 1 : clock.flown) : null;
  const posing = stomp !== null || (windup !== null && (windup < 1 || (flown !== null && flown < 1)));
  const lift = aloft || posing || (stillWhenIdle && !monster.moving) ? 0 : gaitLift(monster.kind, monster.id, stepped(view.shownAt, ART_STEP_MS));
  const tilt = !posing && (monster.moving || spec.gait === "whirl") ? gaitTilt(monster.kind, monster.id, stepped(view.shownAt, ART_STEP_MS)) : 0;
  const glide = !posing && (spec.gait === "glide" || spec.gait === "slither") && monster.moving ? Math.abs(Math.sin(tick / (spec.gait === "slither" ? 90 : 140) + monster.id)) * 0.04 : 0;
  const ring = view.me.lockedOn === monster.id ? 1 + Math.sin(tick / 160) * 0.04 : 1;
  const windingUp = monster.move !== undefined && monster.move !== null && windup !== null && windup < 1;
  const bob = aloft ? flyerBob(monster.kind, tick, monster.id, windingUp) : 0;
  // A spiderling comes down from the roof on its thread as it appears.
  const lowering = spec.fromRoof ? ROOF_HIGH * (1 - born) : 0;
  const high = Math.max(0, hawkHeight(monster, tick) + bob + lowering + kiteHigh(monster, view.now));
  const flap = aloft ? wingScale(monster.kind, tick, monster.id, windingUp) : RESTING_WINGS;
  const place = { x: foot.x, y: foot.y, zIndex: depthOf(monster.z), opacity: (spec.fromRoof ? 1 : born) * blinkShown(monster, tick) * (1 - STALLED_FADE * view.dim) };
  const motion: MonsterMotion = { lift, glide, tilt, ring, high, flap, stomp, windup, flown, ...(dark ? { seen: dark.seen(view, monster, monster.kind), named: dark.named(view, monster, monster.kind) } : null) };
  return { place, motion };
};

/** A cave wisp blinking: it fades out over BLINK_FADE_MS, is drawn nowhere while it crosses, and fades in where it appears. */
const BLINK_FADE_MS = 180;
const blinkShown = (monster: SeenMonster, tick: number) => (monster.blinkAt === undefined ? 1 : Math.min(1, Math.abs(tick - monster.blinkAt) / BLINK_FADE_MS));

/** How The Caverns' monsters are drawn otherwise than standing (MonsterState). */
const monsterState = (monster: SeenMonster, tick: number, dazed: boolean): MonsterState | null => {
  if (monster.sealed) return "sealed";
  if (buried(monster, tick)) return "buried";
  if (MONSTERS[plainKind(monster.kind)].shell === "curled") return monster.move?.kind === "charge" ? "curled" : dazed ? "back" : null;
  return monster.asleep ? "asleep" : null;
};

const monsterLook = (k: number, view: FieldView | null, id: number) => {
  const monster = monsterIn(view, id);
  if (!view || !monster) return null;
  const tick = stepped(view.now, ART_STEP_MS);
  const stomp = monster.stompAt !== undefined && monster.stompAt !== null ? Math.max(0, Math.min(1, (tick - monster.stompAt) / stompWindupOf(monster.kind, monster.stompAgain))) : null;
  const clock = monster.move ? poseClock(monster.kind, monster.move, tick) : null;
  const throwing = clock !== null && clock.kind === "throw" && (clock.windup < 1 || clock.flown * clock.flightMs < THROW_FOLLOW_MS);
  const right = !facesCamera(monster.kind) && (throwing && monster.move ? moveAim(monster.move).x > monster.move.from.x : Math.sin(monster.heading) > 0);
  const flying = flightOf(monster.kind) !== undefined && hawkHeight(monster, tick) > 0;
  const moveSpec = monster.move ? moveSpecFor(monster.kind, monster.move) : undefined;
  const charging = monster.move !== null && monster.move !== undefined && monster.move.kind === "charge" && moveSpec !== undefined && tick < monster.move.at + moveLasts(moveSpec, monster.move);
  const dust = charging && monster.move ? (tick - monster.move.at) % STOMP_DUST_MS : null;
  // A Pinning Shot's pin: how long it has held (from the pin itself, not the latest hit), stepped as the art is, until it lets go.
  const pinnedFor = monster.pinnedUntil !== undefined && tick < monster.pinnedUntil ? { left: monster.pinnedUntil - tick, age: Math.max(0, tick - (monster.pinnedAt ?? monster.hitAt)) } : null;
  // A Stunning Charge's stun: how long it has left, stepped as the art is.
  const dazeLeft = monster.dazedUntil !== undefined && tick < monster.dazedUntil ? monster.dazedUntil - tick : null;
  // Over its head: a hawk in the air is its flight's height up, and drawn wider (CodeRabbit on #867).
  const dazeHigh = dazeLeft === null ? 0 : dazeHeight(monster.kind, flying) + (flying ? hawkHeight(monster, tick) : 0);
  // Nailing Shot's red ring, and Suppressing Fire's struck-out "!" over its head, while each lasts.
  const nailLeft = monster.nailedUntil !== undefined && tick < monster.nailedUntil ? monster.nailedUntil - tick : null;
  const hushLeft = monster.hushedUntil !== undefined && tick < monster.hushedUntil ? monster.hushedUntil - tick : null;
  const hushHigh = hushLeft === null ? 0 : dazeHeight(monster.kind, flying) + (flying ? hawkHeight(monster, tick) : 0);
  // Barbed Volley's barb in its side, halfway up, until it is torn out or its time is up.
  const barbLeft = monster.barbedUntil !== undefined && tick < monster.barbedUntil ? monster.barbedUntil - tick : null;
  const barbHigh = barbLeft === null ? 0 : dazeHeight(monster.kind, flying) / 2 + (flying ? hawkHeight(monster, tick) : 0);
  // Scout Hawk's or Eagle Eye's gold eye over its head.
  const spotLeft = monster.spottedUntil !== undefined && tick < monster.spottedUntil ? monster.spottedUntil - tick : null;
  const spotHigh = spotLeft === null ? 0 : overHead(monster, tick);
  // Two Archers' hawks on one monster circle it half a turn apart (Fable on #1026: the second wasn't drawn at all).
  const [pecker, second] = peckersOf(view, id, tick);
  const hawkSkill = pecker?.skill ?? null;
  const hawk2Skill = second?.skill ?? null;
  return { k, kind: monster.kind, level: monster.level, nailLeft, hushLeft, hushHigh, barbLeft, barbHigh, spotLeft, spotHigh, hawkSkill, hawk2Skill, barKey: id, right, hit: view.now - monster.hitAt < HURT_MS, acting: stomp !== null || clock !== null, stompAgain: monster.stompAgain === true, hp: monster.hp, top: monster.top, stomp, state: monsterState(monster, tick, dazeLeft !== null), ...(clock ? { moveKind: clock.kind, flightMs: clock.flightMs } : {}), flying, dust, pinLeft: pinnedFor?.left ?? null, pinAge: pinnedFor?.age ?? null, dazeLeft, dazeAt: dazeLeft === null ? 0 : tick, dazeHigh, locked: view.me.lockedOn === monster.id };
};

const sameLook = <T extends object>(a: T | null, b: T | null) => (a === null || b === null ? a === b : sameEntries(a, b));

const placed = (place: { readonly value: typeof HIDDEN_PLACE }) => {
  "worklet";
  const { x, y, zIndex, opacity } = place.value;
  return { zIndex, opacity, transform: [{ translateX: x }, { translateY: y }] };
};

const FOOT = { x: 0, z: 0 };

const FieldMonster = ({ frames, flat, id, dark }: { frames: Frames<FieldView>; flat: PlainsCamera; id: number; dark: Dark | null }) => {
  const standing = useMemo(() => perFrame((view: FieldView) => monsterPlace(flat, view, id, dark)), [flat, id, dark]);
  const place = useDrawn(frames, (view) => (view ? standing(view).place : HIDDEN_PLACE));
  const motion = useDrawn(frames, (view) => (view ? standing(view).motion : RESTING_MOTION));
  const art = useFrame(frames, (view) => monsterLook(flat.k, view, id), sameLook);
  const style = useAnimatedStyle(() => placed(place));
  const dusk = useDusk();
  if (!art) return null;
  const { dust, pinLeft, pinAge, dazeLeft, dazeAt, dazeHigh, nailLeft, hushLeft, hushHigh, barbLeft, barbHigh, spotLeft, spotHigh, hawkSkill, hawk2Skill, ...still } = art;
  return (
    <Reanimated.View pointerEvents="none" style={[styles.origin, style]} testID={art.locked ? "plains-monster-locked" : art.state === "buried" ? "plains-monster-buried" : "plains-monster"}>
      <MovingMonsterArt {...still} pale={dusk || dark !== null} eyes={dark?.eyes ?? false} motion={motion} />
      {dust !== null ? <StompDust cam={flat} at={FOOT} age={dust} front /> : null}
      {pinLeft !== null && pinAge !== null ? <PinMark cam={flat} at={FOOT} left={pinLeft} age={pinAge} /> : null}
      {dazeLeft !== null ? <DazedStars cam={flat} at={FOOT} left={dazeLeft} now={dazeAt} height={dazeHigh} /> : null}
      {nailLeft !== null ? <NailMark cam={flat} at={FOOT} left={nailLeft} /> : null}
      {hushLeft !== null ? <HushMark cam={flat} at={FOOT} left={hushLeft} height={hushHigh} /> : null}
      {barbLeft !== null ? <BarbMark cam={flat} at={FOOT} left={barbLeft} height={barbHigh} /> : null}
      {spotLeft !== null ? <SpotMark cam={flat} at={FOOT} left={spotLeft} height={spotHigh + (hushLeft !== null ? 0.5 : 0)} /> : null}
      {hawkSkill !== null ? <PeckingHawk frames={frames} flat={flat} id={id} nth={0} skill={hawkSkill} /> : null}
      {hawk2Skill !== null ? <PeckingHawk frames={frames} flat={flat} id={id} nth={1} skill={hawk2Skill} /> : null}
      {MONSTERS[art.kind].chirps ? <FieldChirp frames={frames} flat={flat} id={id} kind={art.kind} /> : null}
    </Reanimated.View>
  );
};

/** An Archer's hawk circling over monster `id` while it pecks it: the first on it, or the second (`peckersOf`). */
const PeckingHawk = ({ frames, flat, id, nth, skill }: { frames: Frames<FieldView>; flat: PlainsCamera; id: number; nth: 0 | 1; skill: HawkSkill }) => {
  const flight = useDrawn(frames, (view) => {
    const monster = monsterIn(view, id);
    const hawk = view && monster ? peckersOf(view, id, view.now)[nth] : null;
    return view && monster && hawk ? hawkFlight(flat, FOOT, { height: overHead(monster, view.now) + 0.6, left: hawk.until - view.now, now: view.now, half: nth === 1 }) : NO_FLIGHT;
  });
  return <FlyingHawk k={flat.k} skill={skill} flight={flight} />;
};

/** How high over an Archer their hawk circles while it has nothing to peck, in units. */
const CIRCLING_HIGH = 1.95;

/** An Archer's hawk circling over them, until it has a monster to peck. */
const CirclingHawk = ({ frames, flat, id, skill }: { frames: Frames<FieldView>; flat: PlainsCamera; id: string; skill: HawkSkill }) => {
  const flight = useDrawn(frames, (view) => {
    const hawk = view ? circlingOf(fighterIn(view, id), view.now) : null;
    return view && hawk ? hawkFlight(flat, FOOT, { height: CIRCLING_HIGH, left: hawk.until - view.now, now: view.now }) : NO_FLIGHT;
  });
  return <FlyingHawk k={flat.k} skill={skill} flight={flight} />;
};

/** Not chirping: ChirpMarks draws nothing. */
const NO_CHIRP = { u: -1 };

/** A track cricket's chirp, between leaps (`chirpAge`), through an animated value: a chirp redraws nothing through React. */
const FieldChirp = ({ frames, flat, id, kind }: { frames: Frames<FieldView>; flat: PlainsCamera; id: number; kind: SeenMonster["kind"] }) => {
  const chirp = useDrawn(frames, (view) => {
    const monster = monsterIn(view, id);
    const age = view && monster ? chirpAge(monster, stepped(view.now, ART_STEP_MS)) : null;
    return age === null ? NO_CHIRP : { u: age / CHIRP_MS };
  });
  return <ChirpMarks cam={flat} at={FOOT} chirp={chirp} height={dazeHeight(kind, false) * 0.75} />;
};

const fighterIn = (view: FieldView | null, id: string) => (!view ? null : view.me.id === id ? view.me : (othersById(view).get(id) ?? null));

const fighterPlace = (cam: PlainsCamera, view: FieldView | null, id: string) => {
  const fighter = fighterIn(view, id);
  if (!fighter) return HIDDEN_PLACE;
  const foot = cam.project([fighter.x, 0, fighter.z]);
  return { x: foot.x, y: foot.y, zIndex: depthOf(fighter.z), opacity: 1 };
};

const fighterLook = (cam: PlainsCamera, view: FieldView | null, id: string, myLook: Look | null): FighterArtProps | null => {
  const fighter = fighterIn(view, id);
  if (!view || !fighter) return null;
  if (fighter !== view.me) return { cam, look: fighter.look, ...crowdPose(fighter, view.now, view.others.length), name: fighter.name, mate: fighter.party !== undefined && fighter.party === view.me.party };
  if (!myLook) return null;
  const { charged } = view.me;
  return { cam, fighter, look: myLook, now: artClock(fighter, view.now), name: null, rank: charged && isJobSkillId(charged) ? Math.max(1, jobSkillLevel(view.skills.jobLearned, charged)) : 1, aim: view.skills.aim?.heading };
};

const sameFighterLook = (a: FighterArtProps | null, b: FighterArtProps | null) => (a === null || b === null ? a === b : sameFighterArt(a, b));

const fighterTag = (view: FieldView | null, id: string, myLook: Look | null) => {
  const fighter = fighterIn(view, id);
  if (!view || !fighter || (fighter === view.me && !myLook)) return null;
  return fighter === view.me ? `me:${gearSeen(fighter.gear).sword}` : "other";
};

const FieldFighter = ({ frames, flat, id, look, pale = false }: { frames: Frames<FieldView>; flat: PlainsCamera; id: string; look: Look | null; pale?: boolean }) => {
  const place = useDrawn(frames, (view) => fighterPlace(flat, view, id));
  const tag = useFrame(frames, (view) => fighterTag(view, id, look));
  const hawk = useFrame(frames, (view) => (view ? (circlingOf(fighterIn(view, id), view.now)?.skill ?? null) : null));
  const style = useAnimatedStyle(() => placed(place));
  if (!tag) return null;
  const mine = tag !== "other";
  return (
    <Reanimated.View pointerEvents="none" style={[styles.origin, style]} testID={mine ? "plains-me" : "plains-other"} nativeID={mine ? undefined : `plains-other-${id}`}>
      {hawk !== null ? <CirclingHawk frames={frames} flat={flat} id={id} skill={hawk} /> : null}
      <FieldFighterArt frames={frames} flat={flat} id={id} look={look} pale={pale} />
      {mine ? <View pointerEvents="none" testID={`plains-me-sword-${tag.slice(3)}`} /> : null}
    </Reanimated.View>
  );
};

/**
 * Your attack range: a faint ring at your feet, under the monsters, as far as your class's basic attack lands
 * (`reachRingOf`). It follows you on the UI thread like your fighter does, so it costs no render a frame.
 */
const FieldReach = ({ frames, flat, id }: { frames: Frames<FieldView>; flat: PlainsCamera; id: string }) => {
  const [setting] = useWorldSetting("plainsReach");
  const radius = useFrame(frames, (view) => reachRingOf(view && view.me.id === id ? view.me : null, setting));
  const place = useDrawn(frames, (view) => {
    const at = fighterPlace(flat, view, id);
    return { ...at, zIndex: GROUND_DEPTH + 1 };
  });
  const style = useAnimatedStyle(() => placed(place));
  if (radius === null) return null;
  return (
    <Reanimated.View pointerEvents="none" style={[styles.origin, style]}>
      <View style={[styles.reachRing, reachRingBox(radius, flat.k)]} testID="plains-reach-ring" />
    </Reanimated.View>
  );
};

const FieldFighterArt = ({ frames, flat, id, look, pale }: { frames: Frames<FieldView>; flat: PlainsCamera; id: string; look: Look | null; pale: boolean }) => {
  const art = useFrame(frames, (view) => fighterLook(flat, view, id, look), sameFighterLook);
  return art ? <FighterArt {...art} pale={pale} /> : null;
};

const OPEN_SHOT_RISE = 0.76;

/** Where a stunned monster's stars circle: just over its head. */
const dazeHeight = (kind: keyof typeof ART, flying: boolean) => (flying && ART[kind].flying !== undefined ? (ART[kind].flyingWidth ?? ART[kind].width) : ART[kind].width) * ART[kind].aspect + 0.15;

/** A monster's height over its head, up in the air with a flier: where a mark or a hawk over it is drawn from. */
const overHead = (monster: SeenMonster, now: number) => {
  const flying = flightOf(monster.kind) !== undefined && hawkHeight(monster, now) > 0;
  return dazeHeight(monster.kind, flying) + (flying ? hawkHeight(monster, now) : 0);
};

/**
 * Where a barb's tear is drawn: halfway up its monster, where its barb was (`barbHigh`), up in the air with a flier
 * (CodeRabbit on #1020). A monster the tear killed is drawn from its corpse's kind, on the ground.
 */
const tearRise = (view: FieldView, id: number) => {
  const monster = view.monsters.find((m) => m.id === id);
  if (monster) {
    const tick = stepped(view.now, ART_STEP_MS);
    const flying = flightOf(monster.kind) !== undefined && hawkHeight(monster, tick) > 0;
    return dazeHeight(monster.kind, flying) / 2 + (flying ? hawkHeight(monster, tick) : 0);
  }
  const corpse = view.effects.find((e): e is Extract<Effect, { kind: "corpse" }> => e.kind === "corpse" && e.of === id);
  return corpse ? dazeHeight(corpse.monster, false) / 2 : FLARE_RISE;
};

const shotRise = (view: FieldView, monster: number | undefined, k: number) => {
  const kind = monster === undefined ? undefined : (view.monsters.find((m) => m.id === monster)?.kind ?? view.effects.find((e): e is Extract<Effect, { kind: "corpse" }> => e.kind === "corpse" && e.of === monster)?.monster);
  return kind ? (ART[kind].width * ART[kind].aspect * k) / 2 : OPEN_SHOT_RISE * k;
};

type DamageProps = { frames: Frames<FieldView>; cam: PlainsCamera; hit: Extract<Effect, { kind: "damage" }> };

/**
 * A hit's number, rising and fading. It is drawn once, and only the small view round it moves: iOS draws a text's
 * letters and shadow again whenever its place in the layout changes, and ten numbers doing that took 10 to 14 ms of
 * each frame off the UI thread.
 */
const DamageNumber = memo(
  function DamageNumber({ frames, cam, hit }: DamageProps) {
    const place = useDrawn(frames, (view) => {
      if (!view) return NO_NUMBER;
      const age = view.now - hit.at;
      const through = Math.min(1, Math.max(0, age / DAMAGE_MS));
      const at = cam.project([hit.x, 1.1, hit.z]);
      return { x: at.x, y: at.y - 30 - through * 30, opacity: age < 0 ? 0 : 1 - through, spark: 1 + 0.3 * Math.max(0, 1 - Math.max(0, age) / 200) };
    });
    const rising = useAnimatedStyle(() => ({ opacity: place.value.opacity, transform: [{ translateX: place.value.x }, { translateY: place.value.y }] }));
    if (hit.crit)
      return (
        <Reanimated.View pointerEvents="none" style={[styles.origin, rising]} testID="plains-crit">
          <CritFlash size={0.9 * cam.k} place={place} />
          {/* A critical hit the shell took is still the shell's: grey and smaller (CodeRabbit on #938). */}
          <Text style={[styles.damage, styles.damageCrit, hit.shell ? styles.damageShell : null, styles.critAt]}>{hit.text}</Text>
        </Reanimated.View>
      );
    return (
      <Reanimated.View pointerEvents="none" style={[styles.origin, rising]}>
        <Text style={[styles.damage, hit.mine ? styles.damageMine : null, hit.poison ? styles.damagePoison : null, hit.shell ? styles.damageShell : null, styles.numberAt]}>{hit.text}</Text>
      </Reanimated.View>
    );
  },
  (a, b) => a.frames === b.frames && a.cam === b.cam && sameEntries(a.hit, b.hit)
);

const NO_NUMBER = { x: 0, y: 0, opacity: 0, spark: 1 };

/** The spark behind a critical hit's number, a little bigger as it lands. Scaled about its middle, which stays 4 below the number's top. */
const CritFlash = ({ size, place }: { size: number; place: { readonly value: typeof NO_NUMBER } }) => {
  const landing = useAnimatedStyle(() => ({ transform: [{ scale: place.value.spark }] }));
  return (
    <Reanimated.View style={[styles.sparkAt, landing]}>
      <CritSpark x={0} y={0} size={size} />
    </Reanimated.View>
  );
};

type Wording = { words: string; look: StyleProp<TextStyle>; testID?: string };

const Words = memo(function Words({ words, look, testID }: Wording) {
  return (
    <Text style={look} testID={testID}>
      {words}
    </Text>
  );
});

const Drifting = ({ x, y, opacity, words, look, testID }: Wording & { x: number; y: number; opacity: number }) => (
  <View pointerEvents="none" style={[styles.origin, { opacity, transform: [{ translateX: x }, { translateY: y }] }]}>
    <Words words={words} look={look} testID={testID} />
  </View>
);

const ExpGains = ({ cam, view }: { cam: PlainsCamera; view: FieldView }) =>
  view.effects
    .flatMap((e) => (e.kind === "exp" && view.now - e.at <= EXP_FEED_MS ? [{ ...e, through: (view.now - e.at) / EXP_FEED_MS }] : []))
    .map(({ id, amount, through }, row) => (
      <Drifting key={id} x={cam.width - 18} y={cam.height * 0.42 - row * 18 - through * 10} opacity={Math.min(1, 3 * (1 - through))} words={`+${amount} EXP`} look={LABELS.expGain} testID="plains-exp-gain" />
    ));

const Effects = ({ frames, cam, view, bagAt }: { frames: Frames<FieldView>; cam: PlainsCamera; view: FieldView; bagAt: { x: number; y: number } }) => {
  const { now, effects, me } = view;
  const head = cam.project([me.x, 1.55, me.z]);
  let labels = 0;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {[me, ...view.others].map((f) =>
        f.ultimate?.skill === "arcanebeam" && !f.dead && now < f.ultimate.until ? <ArcaneBeam key={`beam-${f.id}`} cam={cam} at={f} heading={f.heading} age={now - f.ultimate.at} left={f.ultimate.until - now} now={now} /> : null
      )}
      {effects.map((e) => {
        const age = now - e.at;
        if (e.kind === "corpse" || e.kind === "banner" || e.kind === "trail" || e.kind === "puddle") return null;
        if (e.kind === "gale") {
          const length = Math.hypot(e.to.x - e.from.x, e.to.z - e.from.z);
          if (age < 0 || age > galeLastsMs(length)) return null;
          return (
            <View key={e.id} pointerEvents="none" style={StyleSheet.absoluteFill}>
              <GaleGather cam={cam} at={e.from} age={age} />
              <GaleArrowFx cam={cam} from={e.from} heading={e.heading} length={length} age={age} />
            </View>
          );
        }
        if (e.kind === "stomp") return e.cast !== undefined ? null : <StompWave key={e.id} cam={cam} at={e} radius={e.radius} age={age} />;
        if (e.kind === "shot" && e.shot === "fireball") return age < 0 || age > FIREBALL_FLIGHT_MS + FIREBALL_BURST_MS ? null : <FireballShot key={e.id} cam={cam} from={e.from} to={e.to} rise={shotRise(view, e.monster, cam.k)} age={age} burst={e.burst ?? 0} big={e.heavy === true} />;
        if (e.kind === "shot") return e.shot === "arrow" || age < 0 || age > SHOT_MS ? null : <ClawShot key={e.id} cam={cam} to={e.to} rise={shotRise(view, e.monster, cam.k)} age={age} crossed={(e.nth ?? 0) % 2 === 1} third={(e.nth ?? 0) === 2} gold={(e.nth ?? 0) === 3} />;
        if (e.kind === "flare") return age < 0 || age > FLARE_MS ? null : <BurnFlare key={e.id} cam={cam} at={e} rise={FLARE_RISE} age={age} />;
        if (e.kind === "tear") return age < 0 || age > TEAR_MS ? null : <BarbTear key={e.id} cam={cam} at={e} rise={tearRise(view, e.monster)} age={age} />;
        if (e.kind === "thorn") return age < 0 || age > THORN_MS ? null : <ThornFlash key={e.id} cam={cam} at={e} rise={tearRise(view, e.monster)} age={age} />;
        if (e.kind === "shatter") return age < 0 || age > STAGGER_MS ? null : <ShatterRing key={e.id} cam={cam} at={e} rise={tearRise(view, e.monster)} age={age} />;
        if (e.kind === "call") return null;
        if (e.kind === "zone") return age < 0 || age > zoneLasts(e.skill, e.lasts) || isGroundZone(e.skill) ? null : <ZoneFx key={e.id} cam={cam} skill={e.skill} at={zoneSpot(view, e)} heading={e.heading} size={e.size} lasts={e.lasts} age={age} />;
        if (e.kind === "levelup") {
          const who = e.fighter === me.id ? me : othersById(view).get(e.fighter);
          if (!who || age < 0 || age > LEVEL_UP_MS) return null;
          return <LevelUpBurst key={e.id} cam={cam} at={who} level={e.level} age={age} />;
        }
        if (e.kind === "claimReward") {
          if (age < 0 || age > CLAIM_REWARD_MS) return null;
          const rise = (age / CLAIM_REWARD_MS) * 38;
          const fade = Math.min(1, 2.5 * (1 - age / CLAIM_REWARD_MS));
          return (
            <View key={e.id} pointerEvents="none" style={[styles.claimReward, { left: head.x - 100, top: head.y - 46 - rise, opacity: fade }]} testID="plains-claim-reward">
              {e.coins > 0 ? (
                <View style={styles.claimCoinsRow}>
                  <GoldCoin size={18} />
                  <Text style={styles.claimCoins}>{`+${coinCount(e.coins)}`}</Text>
                </View>
              ) : null}
              <Text style={styles.claimExp}>{`+${e.exp} EXP`}</Text>
            </View>
          );
        }
        if (e.kind === "exp") {
          if (age > EXP_FEED_MS) return null;
          const over = cam.project([e.x, 1.2, e.z]);
          return <Drifting key={e.id} x={over.x} y={over.y - 20 - (age / EXP_FEED_MS) * 26} opacity={Math.min(1, 3 * (1 - age / EXP_FEED_MS))} words={`+${e.amount} EXP`} look={LABELS.expOver} testID="plains-exp-over" />;
        }
        if (e.kind === "heal") {
          const who = e.fighter === me.id ? me : othersById(view).get(e.fighter);
          if (!who || age > DAMAGE_MS) return null;
          const at = cam.project([who.x, 1.7, who.z]);
          return (
            <View key={e.id} pointerEvents="none" style={StyleSheet.absoluteFill}>
              {e.rest ? null : <DrinkAura cam={cam} at={who} age={age} potion={e.potion} />}
              {e.saved ? <SaveBurst cam={cam} at={who} age={age} span={DAMAGE_MS} /> : null}
              <Drifting x={at.x} y={at.y - 30 - (age / DAMAGE_MS) * 30} opacity={1 - age / DAMAGE_MS} words={`+${e.amount}`} look={LABELS.heal} testID="plains-heal" />
            </View>
          );
        }
        if (e.kind === "damage") return age < 0 || age > DAMAGE_MS ? null : <DamageNumber key={e.id} frames={frames} cam={cam} hit={e} />;
        if (e.kind === "label") {
          if (age > LABEL_MS) return null;
          const row = labels++;
          return <Drifting key={e.id} x={head.x} y={head.y - 24 - row * 18 - (age / LABEL_MS) * 16} opacity={Math.min(1, 2 * (1 - age / LABEL_MS))} words={e.text} look={e.tone === "gold" ? LABELS.gold : LABELS.plain} />;
        }
        if (e.kind === "drop") {
          const to = e.to === me.id ? me : othersById(view).get(e.to);
          if (!to || age > Math.max(LABEL_MS, SPOIL_FLY_MS + SPOIL_BAG_MS)) return null;
          const over = cam.project([to.x, 1.55, to.z]);
          const from = cam.project([e.x, 0.4, e.z]);
          const size = 0.6 * cam.k;
          const flying = age < SPOIL_FLY_MS;
          const p = flying ? age / SPOIL_FLY_MS : Math.min(1, (age - SPOIL_FLY_MS) / SPOIL_BAG_MS);
          const end = e.to === me.id ? bagAt : over;
          const x = flying ? from.x + (over.x - from.x) * p : over.x + (end.x - over.x) * p;
          const y = flying ? from.y + (over.y - from.y) * p - Math.sin(p * Math.PI) * 1.6 * cam.k : over.y + (end.y - over.y) * p;
          const shown = age < SPOIL_FLY_MS + SPOIL_BAG_MS;
          return [
            shown ? (
              <View key={`${e.id}-fly`} style={{ position: "absolute", left: -size / 2, top: -size / 2, transform: [{ translateX: x }, { translateY: y }, { scale: flying ? 1 : 1 - 0.7 * p }] }} testID="plains-gear-drop">
                <GearThumb item={e.item} size={size} />
              </View>
            ) : null,
            age < LABEL_MS ? (
              <Drifting key={e.id} x={over.x} y={over.y - 42 - (age / LABEL_MS) * 16} opacity={Math.min(1, 2 * (1 - age / LABEL_MS))} words={`+1 ${GEAR[e.item].name}`} look={LABELS.gold} testID="plains-gear-label" />
            ) : null,
          ];
        }
        if (age > SPOIL_FLY_MS + SPOIL_BAG_MS) return null;
        const from = cam.project([e.x, 0.4, e.z]);
        const size = 0.5 * cam.k;
        let x: number;
        let y: number;
        let scale = 1;
        if (age < SPOIL_FLY_MS) {
          const p = age / SPOIL_FLY_MS;
          x = from.x + (head.x - from.x) * p;
          y = from.y + (head.y - from.y) * p - Math.sin(p * Math.PI) * 1.6 * cam.k;
        } else {
          const p = (age - SPOIL_FLY_MS) / SPOIL_BAG_MS;
          x = head.x + (bagAt.x - head.x) * p;
          y = head.y + (bagAt.y - head.y) * p;
          scale = 1 - 0.7 * p;
        }
        return <ArtImage key={e.id} picture={SPOIL_ART[e.item]} style={{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size * SPOIL_ASPECT, transform: [{ scale }, { rotate: `${age / 3}deg` }] }} testID="plains-spoil" />;
      })}
    </View>
  );
};

type Box = { left: number; top: number; width: number; height: number };

// Chat and the map share the fighter projection. A resize can change the camera within a frame.
// Only chat needs monster positions, so reading the fighter alone never projects a crowd.
const fighterPoints = perFrame((view: FieldView) => {
  const project = (cam: PlainsCamera) => [0, 0.8, 1.5].map((y) => cam.project([view.me.x, y, view.me.z]));
  let saved: { cam: PlainsCamera; points: ReturnType<typeof project> } | undefined;
  return (cam: PlainsCamera) => {
    if (saved) {
      const old = saved.cam;
      if (old.width === cam.width && old.height === cam.height && old.k === cam.k && old.focus.x === cam.focus.x && old.focus.z === cam.focus.z) return saved.points;
    }
    saved = { cam, points: project(cam) };
    return saved.points;
  };
});

const ownFade = (cam: PlainsCamera, view: FieldView, box: Box) =>
  fadeFor(fighterPoints(view)(cam), box, OVERLAY_NEAR * cam.k);

const overlayFade = (cam: PlainsCamera, view: FieldView, box: Box) => {
  const near = OVERLAY_NEAR * cam.k;
  const monsters = view.monsters.flatMap((m) => {
    const lift = hawkHeight(m, view.now);
    return [0, 0.8, 1.5].map((y) => cam.project([m.x, y + lift, m.z]));
  });
  return Math.min(ownFade(cam, view, box), fadeFor(monsters, box, near, CROWD_FADED));
};

const templeSignFade = (cam: PlainsCamera, view: FieldView, box: Box) => {
  const fallen = view.others.filter((other) => other.dead).flatMap((other) => [0, 0.8].map((y) => cam.project([other.x, y, other.z])));
  return Math.min(overlayFade(cam, view, box), fadeFor(fallen, box, OVERLAY_NEAR * cam.k));
};

const monsterTapSpot = (cam: PlainsCamera, m: SeenMonster, now: number) => {
  const foot = cam.project([m.x, 0, m.z]);
  return { x: foot.x, y: foot.y - (0.4 + hawkHeight(m, now)) * cam.k, r: Math.max(0.9, ART[m.kind].width * 0.65) * cam.k };
};

const monsterUnder = (cam: PlainsCamera, view: FieldView, box: Box) =>
  view.monsters.some((m) => {
    const spot = monsterTapSpot(cam, m, view.now);
    return gapToBox(spot, box) < spot.r;
  });

const MINIMAP_STEP_MS = 100;

type Dot = { left: number; top: number };
type MinimapDots = { step: number; k: number; sight: Dot & { width: number; height: number }; me: Dot; monsters: Readonly<Record<string, Dot>>; others: Readonly<Record<string, Dot>> };
type MinimapRoster = { monsters: readonly string[]; bosses: readonly boolean[]; others: readonly string[] };

const sameDot = (a: Dot | undefined, b: Dot | undefined) => a === b || (a !== undefined && b !== undefined && a.left === b.left && a.top === b.top);
const sameDotsIn = (a: Readonly<Record<string, Dot>>, b: Readonly<Record<string, Dot>>) => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => sameDot(a[key], b[key]));
};
const sameMinimapDots = (a: MinimapDots, b: MinimapDots) => (a.step === b.step && a.k === b.k && a.sight.width === b.sight.width && a.sight.height === b.sight.height) || (sameEntries(a.sight, b.sight) && sameDot(a.me, b.me) && sameDotsIn(a.monsters, b.monsters) && sameDotsIn(a.others, b.others));
const sameMinimapRoster = (a: MinimapRoster, b: MinimapRoster) => sameList(a.monsters, b.monsters) && sameList(a.bosses, b.bosses) && sameList(a.others, b.others);

const minimapScale = (size: number, area: MapBox) => size / (area.maxX - area.minX);
const minimapDot = (k: number, area: MapBox, x: number, z: number): Dot => ({ left: (x - area.minX) * k, top: (z - area.minZ) * k * TILT });
type Board = { width: number; height: number };
/** A dot on the board, kept whole inside it: a gate on the map's edge showed cut in half. */
const boardDot = (k: number, area: MapBox, board: Board, x: number, z: number): Dot => dotInBoard(minimapDot(k, area, x, z), board.width, board.height);

const NO_DOTS: MinimapDots = { step: Number.NaN, k: 0, sight: { left: 0, top: 0, width: 0, height: 0 }, me: { left: 0, top: 0 }, monsters: {}, others: {} };
const NO_MINIMAP_ROSTER: MinimapRoster = { monsters: [], bosses: [], others: [] };

const minimapDotsOf = (cam: PlainsCamera | null, view: FieldView | null, board: Board, area: MapBox): MinimapDots => {
  if (!cam || !view) return NO_DOTS;
  const k = minimapScale(board.width, area);
  const seen = plainsSight(cam.width, cam.height);
  const sight = { width: seen.across, depth: seen.deep };
  const sightAt = minimapDot(k, area, cam.focus.x - sight.width / 2, cam.focus.z - sight.depth / 2);
  return {
    step: Math.floor(view.now / MINIMAP_STEP_MS),
    k,
    sight: sightInBoard({ ...sightAt, width: sight.width * k, height: sight.depth * k * TILT }, board.width, board.height),
    me: boardDot(k, area, board, view.me.x, view.me.z),
    monsters: Object.fromEntries(view.monsters.map((m) => [String(m.id), boardDot(k, area, board, m.x, m.z)])),
    others: Object.fromEntries(view.others.map((f) => [f.id, boardDot(k, area, board, f.x, f.z)])),
  };
};

const minimapRosterOf = (view: FieldView | null): MinimapRoster =>
  view
    ? {
        monsters: view.monsters.map((m) => String(m.id)),
        bosses: view.monsters.map((m) => isBossKind(m.kind)),
        others: view.others.map((f) => f.id),
      }
    : NO_MINIMAP_ROSTER;

const minimapFade = (stage: Stage, bottomClear: number, box: Box) => {
  let step = Number.NaN;
  let fade = 1;
  return (view: FieldView | null) => {
    const cam = camFor(stage, view, bottomClear);
    if (!cam || !view) return 1;
    const now = Math.floor(view.now / MINIMAP_STEP_MS);
    if (now !== step) {
      step = now;
      // Only your own fighter fades it: a monster behind left its "Lv." label showing through the map (Daniel, 16 Dec).
      fade = ownFade(cam, view, box);
    }
    return fade;
  };
};

const Minimap = ({ frames, stage, bottomClear, map, at, onPress }: { frames: Frames<FieldView>; stage: Stage; bottomClear: number; map: PlainsMap; at: ReturnType<typeof minimapLayout>; onPress: () => void }) => {
  const { area, panel, mapBox: board, picture, name } = at;
  const joined = useFrame(frames, (view) => view !== null && stage.width > 0);
  const roster = useFrame(frames, minimapRosterOf, sameMinimapRoster);
  const dots = useDrawn(frames, (view) => minimapDotsOf(camFor(stage, view, bottomClear), view, board, area), sameMinimapDots);
  const k = minimapScale(board.width, area);
  const right = panel.left + panel.width;
  const fadeAt = useMemo(() => minimapFade(stage, bottomClear, { left: 0, top: 0, width: right, height: name.top + MAP_NAME_HEIGHT }), [stage, bottomClear, right, name.top]);
  const opacity = useEasedFrame(frames, fadeAt);
  const faded = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const sight = useAnimatedStyle(() => dots.value.sight);
  const shut = PLAINS[map].shut;
  const shutDot = shut ? boardDot(k, area, board, shut.x, shut.z) : null;
  if (!joined) return null;
  return (
    <Reanimated.View pointerEvents="box-none" style={[styles.minimapRow, { width: right, height: name.top + MAP_NAME_HEIGHT }, faded]} testID="plains-minimap">
      {/* The backing runs from the screen's corner; the board (drawing, camera, dots and tap target) sits in the safe area. */}
      <View pointerEvents="box-none" style={[styles.minimapPanel, { left: panel.left, top: panel.top, width: panel.width, height: panel.height, borderLeftWidth: panel.rimLeft, borderTopWidth: panel.rimTop }]} testID="plains-minimap-panel">
        <Pressable style={[styles.minimap, { left: 0, top: 0, width: board.width, height: board.height }]} accessibilityRole="button" accessibilityLabel="World map" onPress={onPress} testID="plains-minimap-board">
          <Image source={FIELD_ART[map]} style={[styles.minimapArt, picture]} testID="plains-minimap-art" />
          <Reanimated.View style={[styles.minimapView, sight]} testID="plains-minimap-sight" />
          {PLAINS[map].portals.map((p) => {
            const dot = boardDot(k, area, board, p.x, p.z);
            return <View key={p.to} style={[styles.dotPortal, { left: dot.left - 4.5, top: dot.top - 4.5 }]} testID={`plains-minimap-portal-${p.to}`} />;
          })}
          {shutDot ? <View style={[styles.dotPortal, styles.dotShut, { left: shutDot.left - 4.5, top: shutDot.top - 4.5 }]} testID="plains-minimap-shut" /> : null}
          {/* A cave's crystals, so you can find one in the dark to light it. */}
          {(PLAINS[map].cave?.crystals ?? []).map((crystal) => {
            const dot = boardDot(k, area, board, crystal.x, crystal.z);
            return <View key={crystal.id} style={[styles.dotCrystal, { left: dot.left - 3.5, top: dot.top - 3.5 }]} testID={`plains-minimap-crystal-${crystal.id}`} />;
          })}
          {roster.monsters.map((id, n) => (roster.bosses[n] ? <MinimapDot key={id} dots={dots} group="monsters" id={id} look={styles.dotBoss} half={5} /> : <MinimapDot key={id} dots={dots} group="monsters" id={id} look={styles.dotMonster} half={3} />))}
          {roster.others.map((id) => (
            <MinimapDot key={id} dots={dots} group="others" id={id} look={styles.dotOther} half={4} />
          ))}
          <MinimapDot dots={dots} group="me" id="" look={styles.dotMe} half={5} testID="plains-minimap-me" />
        </Pressable>
      </View>
      <View pointerEvents="none" style={[styles.mapName, { left: name.left, top: name.top, maxWidth: board.width }]}>
        <Text style={styles.mapNameText} numberOfLines={1}>
          {PLAINS[map].title}
        </Text>
        <Text style={styles.mapLevel}>{recommendedLabel(map)}</Text>
      </View>
    </Reanimated.View>
  );
};

const MinimapDot = ({ dots, group, id, look, half, testID }: { dots: SharedValue<MinimapDots>; group: "monsters" | "others" | "me"; id: string; look: StyleProp<ViewStyle>; half: number; testID?: string }) => {
  const placedDot = useAnimatedStyle(() => {
    const at = group === "me" ? dots.value.me : dots.value[group][id];
    return at ? { opacity: 1, transform: [{ translateX: at.left }, { translateY: at.top }] } : { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }] };
  });
  return <Reanimated.View style={[look, { left: -half, top: -half }, placedDot]} testID={testID} />;
};

const textShadow = { textShadowColor: colours.textShadow, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 };

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: "hidden", backgroundColor: colours.fieldSpot },
  sheet: { overflow: "hidden" },
  temple: { backgroundColor: colours.templeEdge },
  cellar: { backgroundColor: colours.cellarEdge },
  cloudtop: { backgroundColor: colours.cloudEdge },
  quarry: { backgroundColor: colours.quarryEdge },
  cavecamp: { backgroundColor: colours.caveCampEdge },
  metro1: { backgroundColor: colours.plainsEdges.metro1 },
  metro2: { backgroundColor: colours.plainsEdges.metro2 },
  metro3: { backgroundColor: colours.plainsEdges.metro3 },
  metro4: { backgroundColor: colours.plainsEdges.metro4 },
  hidden: { opacity: 0 },
  stickRing: { position: "absolute", width: STICK_RADIUS * 2, height: STICK_RADIUS * 2, borderRadius: STICK_RADIUS, backgroundColor: colours.well, borderWidth: 1.5, borderColor: colours.ring },
  stickKnob: { position: "absolute", width: 40, height: 40, borderRadius: 20, backgroundColor: colours.knob },
  topRight: { position: "absolute", flexDirection: "row", gap: 8 },
  cardButtonQuiet: { backgroundColor: hud.card, borderWidth: 1.5, borderColor: hud.primary },
  cardButtonQuietText: { color: hud.primary, fontSize: 15, fontWeight: "700" },
  cardLink: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  roundButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: colours.glass, borderWidth: 1.5, borderColor: colours.ring, alignItems: "center", justifyContent: "center" },
  barsRoom: { position: "absolute", paddingTop: LEVEL_CHIP_HEADROOM },
  bars: { flexDirection: "row", alignItems: "center", paddingTop: 6, paddingBottom: 4, paddingHorizontal: 10, borderRadius: 14, backgroundColor: colours.glassDeep, borderWidth: 1, borderColor: colours.glassLight },
  classNotice: { position: "absolute" },
  partyRow: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  partyToast: { position: "absolute", alignSelf: "center", top: 140, backgroundColor: colours.pill, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 },
  partyToastText: { color: hud.card, fontSize: 13, fontWeight: "800" },
  levelChipBox: { position: "absolute", left: 10 - LEVEL_CHIP_PAD, top: 0, paddingHorizontal: LEVEL_CHIP_PAD, alignItems: "flex-start" },
  levelChip: { height: 16, paddingHorizontal: 7, borderRadius: 9, overflow: "hidden", backgroundColor: colours.glassDeep, borderWidth: 1, borderColor: colours.exp, justifyContent: "center" },
  levelChipText: { lineHeight: 16, color: gold.light, fontSize: 11, fontWeight: "900", fontVariant: ["tabular-nums"] },
  barStack: { flex: 1, gap: 4 },
  barLine: { flexDirection: "row", alignItems: "center", gap: 5 },
  barNumber: { color: hud.card, fontSize: 11, fontWeight: "800", fontVariant: ["tabular-nums"], minWidth: 50, textAlign: "right", ...textShadow },
  mapName: { position: "absolute", flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8, height: MAP_NAME_HEIGHT, borderRadius: 10, backgroundColor: colours.pill },
  mapNameText: { flexShrink: 1, color: hud.card, fontSize: 11, fontWeight: "800" },
  mapLevel: { color: gold.light, fontSize: 10, fontWeight: "900" },
  small: { color: hud.card, fontSize: 11, fontWeight: "800", ...textShadow },
  hpTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colours.track, overflow: "hidden" },
  hpFill: { height: "100%", backgroundColor: colours.hp, borderTopWidth: 2, borderTopColor: colours.hpShine },
  hpLost: { position: "absolute", top: 0, bottom: 0, backgroundColor: colours.hpLost },
  expTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colours.track, borderWidth: 1, borderColor: tiles.line, overflow: "hidden" },
  expFill: { height: "100%", backgroundColor: colours.exp, borderTopWidth: 1, borderTopColor: colours.expShine },
  bagBox: { position: "absolute" },
  bag: { height: BAG_HEIGHT, paddingHorizontal: 8, borderRadius: 14, backgroundColor: colours.glass, flexDirection: "row", alignItems: "center", gap: 4 },
  bagCount: { color: hud.card, fontSize: 11, fontWeight: "800" },
  potions: { position: "absolute", gap: 8 },
  potionRing: { width: POTION_RING_SIZE, height: POTION_RING_SIZE, borderRadius: POTION_RING_SIZE / 2, borderWidth: 1.5, borderColor: colours.ring, backgroundColor: colours.well, alignItems: "center", justifyContent: "center" },
  dimmed: { opacity: 0.45 },
  potionWait: { borderColor: colours.well },
  potionResting: { opacity: COOLING_ICON_OPACITY },
  potionCount: { position: "absolute", right: -6, bottom: -4, minWidth: 18, paddingHorizontal: 3, borderRadius: 9, overflow: "hidden", backgroundColor: colours.pill, color: hud.card, fontSize: 11, fontWeight: "800", textAlign: "center" },
  drinkRing: { position: "absolute", borderWidth: 3 },
  drinkSpark: { position: "absolute" },
  drain: { position: "absolute", height: 3, borderRadius: 2, backgroundColor: colours.stompRing },
  heal: { position: "absolute", width: 80, textAlign: "center", color: colours.heal, fontSize: 20, fontWeight: "900", textShadowColor: colours.damageShadow, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 2 },
  hiddenWhileEditing: { opacity: 0 },
  skillBox: { position: "absolute", width: SKILL_BOX_SIZE, height: SKILL_BOX_SIZE, alignItems: "center", justifyContent: "center" },
  // A filled ring's key sits in a pill outside its top-left edge, readable at 1x (Plains QA on #762).
  skillKeyCorner: { position: "absolute", left: -7, top: -7, minWidth: 18, paddingHorizontal: 3, borderRadius: 9, overflow: "hidden", backgroundColor: colours.pill, fontSize: 11, textAlign: "center", opacity: 1 },
  badge: { position: "absolute", top: -4, right: -4, minWidth: 18, paddingHorizontal: 4, borderRadius: 9, overflow: "hidden", backgroundColor: colours.hp, color: hud.card, fontSize: 11, fontWeight: "900", textAlign: "center" },
  skillRing: { width: SKILL_RING_SIZE, height: SKILL_RING_SIZE, borderRadius: SKILL_RING_SIZE / 2, borderWidth: 1.5, borderColor: colours.ring, backgroundColor: colours.keyWell, alignItems: "center", justifyContent: "center" },
  skillRingCooling: { borderColor: colours.well },
  skillRingHeld: { borderColor: hud.accent, borderWidth: 2.5 },
  buttonFace: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  attackFace: { borderRadius: ATTACK_SIZE / 2 },
  cancelling: { backgroundColor: colours.cancelFill, borderColor: colours.cancelRim, borderWidth: 2.5 },
  skillKey: { color: hud.card, fontSize: 15, fontWeight: "800", opacity: 0.85 },
  tracker: { position: "absolute", gap: 6, padding: 10, borderRadius: 14, backgroundColor: colours.glass, borderWidth: 1.5, borderColor: colours.ring, minWidth: 160 },
  trackerRow: { gap: 2 },
  trackerTitle: { color: hud.card, fontSize: 12, fontWeight: "800" },
  trackerCount: { color: hud.card, fontSize: 13 },
  attack: {
    position: "absolute",
    width: ATTACK_SIZE,
    height: ATTACK_SIZE,
    borderRadius: ATTACK_SIZE / 2,
    backgroundColor: colours.attack,
    borderWidth: 2,
    borderBottomWidth: 4,
    borderColor: colours.rim,
    alignItems: "center",
    justifyContent: "center",
  },
  scrim: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: hud.scrim, alignItems: "center", justifyContent: "center" },
  connecting: { position: "absolute", alignSelf: "center", top: "45%", backgroundColor: hud.card, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 18 },
  stalled: { position: "absolute", alignSelf: "center", top: "30%", backgroundColor: hud.card, borderRadius: 12, paddingVertical: 6, paddingHorizontal: 14 },
  stalledText: { color: garden.ink, fontSize: 13, fontWeight: "700" },
  card: { backgroundColor: hud.card, borderRadius: 20, paddingVertical: 22, paddingHorizontal: 26, alignItems: "center", gap: 8, minWidth: 260 },
  cardTitle: { color: garden.ink, fontSize: 18, fontWeight: "800" },
  cardBody: { color: garden.ink, fontSize: 15 },
  cardButton: { marginTop: 8, minHeight: 44, paddingHorizontal: 20, borderRadius: 22, backgroundColor: hud.primary, alignItems: "center", justifyContent: "center" },
  cardButtonText: { color: hud.card, fontSize: 15, fontWeight: "700" },
  portalTrack: { position: "absolute", height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: colours.rim, backgroundColor: colours.track, overflow: "hidden" },
  portalFill: { height: "100%", backgroundColor: colours.portal },
  origin: { position: "absolute", left: 0, top: 0 },
  portalLabel: { position: "absolute", width: LABEL_WIDTH, alignItems: "center" },
  atOrigin: { left: 0, top: 0 },
  portalLevel: { marginTop: 2, color: colours.exp },
  shutNote: { backgroundColor: colours.mountainsSpot },
  dotShut: { opacity: 0.45 },
  tooLow: { position: "absolute", width: TOO_LOW_WIDTH, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, overflow: "hidden", backgroundColor: colours.tooLow, color: hud.card, fontSize: 11, fontWeight: "800", textAlign: "center" },
  signPost: { position: "absolute", backgroundColor: colours.signPost, borderWidth: 1.2, borderColor: garden.ink, borderRadius: 2 },
  signBoard: { position: "absolute", backgroundColor: colours.signBoard, borderWidth: 1.5, borderColor: garden.ink, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  signText: { color: garden.ink, fontWeight: "800" },
  portalText: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, overflow: "hidden", backgroundColor: colours.pill, color: hud.card, fontSize: 11, fontWeight: "700" },
  restRing: { position: "absolute", backgroundColor: "transparent" },
  reachRing: { position: "absolute", borderColor: colours.reachRing, backgroundColor: colours.reachFill },
  bossBanner: { position: "absolute", alignSelf: "center", backgroundColor: colours.bossBannerBg, borderWidth: 1.5, borderColor: colours.bossBannerRim, borderRadius: 16, paddingHorizontal: 18, paddingVertical: 8 },
  bossBannerText: { color: colours.exp, fontSize: 14, fontWeight: "900", ...textShadow },
  damage: { position: "absolute", width: 80, textAlign: "center", color: hud.card, fontSize: 22, fontWeight: "900", textShadowColor: colours.damageShadow, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 2 },
  numberAt: { left: -40, top: 0 },
  labelAt: { left: -100, top: 0 },
  expOverAt: { left: -50, top: 0 },
  expGainAt: { left: -120, top: 0 },
  critAt: { left: -50, top: -8 },
  sparkAt: { position: "absolute", left: 0, top: 4 },
  damageMine: { color: colours.hurt },
  damagePoison: { color: colours.poison, fontSize: 17 },
  damageShell: { color: colours.shellHit, fontSize: 15 },
  damageCrit: { width: 100, fontSize: 32, color: colours.crit },
  claimReward: { position: "absolute", width: 200, alignItems: "center", gap: 2 },
  claimCoinsRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 },
  claimCoins: { color: colours.markGold, fontSize: 20, fontWeight: "900", textShadowColor: colours.damageShadow, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 2 },
  claimExp: { color: colours.exp, fontSize: 19, fontWeight: "900", textShadowColor: colours.damageShadow, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 2 },
  floatLabel: { position: "absolute", width: 200, textAlign: "center", color: hud.card, fontSize: 11, fontWeight: "800", ...textShadow },
  expOver: { position: "absolute", width: 100, textAlign: "center", color: colours.exp, fontSize: 15, fontWeight: "900", ...textShadow },
  chat: { position: "absolute" },
  expGain: { position: "absolute", width: 120, textAlign: "right", color: colours.exp, fontSize: 13, fontWeight: "800", ...textShadow },
  gold: { color: colours.exp, fontSize: 14 },
  minimapRow: { position: "absolute", left: 0, top: 0 },
  minimapPanel: { position: "absolute", borderRightWidth: MINIMAP_RIM, borderBottomWidth: MINIMAP_RIM, borderBottomRightRadius: MINIMAP_CORNER + MINIMAP_RIM, borderColor: colours.rim, backgroundColor: colours.fieldSpot },
  minimap: { position: "absolute", overflow: "hidden", borderBottomRightRadius: MINIMAP_CORNER, backgroundColor: colours.fieldSpot },
  minimapArt: { position: "absolute" },
  minimapView: { position: "absolute", borderWidth: 1, borderColor: colours.ring, borderRadius: 2 },
  dotPortal: { position: "absolute", width: 9, height: 9, borderRadius: 5, backgroundColor: colours.portal, borderWidth: 1.5, borderColor: garden.ink },
  dotCrystal: { position: "absolute", width: 7, height: 7, transform: [{ rotate: "45deg" }], backgroundColor: colours.glow, borderWidth: 1, borderColor: garden.ink },
  dotMonster: { position: "absolute", width: 6, height: 6, borderRadius: 3, backgroundColor: colours.hp },
  dotBoss: { position: "absolute", width: 10, height: 10, borderRadius: 5, backgroundColor: colours.hp, borderWidth: 2, borderColor: colours.bossDot },
  dotOther: { position: "absolute", width: 8, height: 8, borderRadius: 4, backgroundColor: hud.card, borderWidth: 1.5, borderColor: garden.ink },
  dotMe: { position: "absolute", width: 10, height: 10, borderRadius: 5, backgroundColor: colours.exp, borderWidth: 1.5, borderColor: garden.ink },
});

const LABELS = {
  expOver: [styles.expOver, styles.expOverAt],
  expGain: [styles.expGain, styles.expGainAt],
  heal: [styles.heal, styles.numberAt],
  plain: [styles.floatLabel, styles.labelAt],
  gold: [styles.floatLabel, styles.gold, styles.labelAt],
};

const EDGE: Record<DungeonPlace, ViewStyle> & Partial<Record<PlainsMap, ViewStyle>> = { temple: styles.temple, cellar: styles.cellar, quarry: styles.quarry, cavecamp: styles.cavecamp, cloudtop: styles.cloudtop, cloudtop2: styles.cloudtop, cloudtop3: styles.cloudtop, metro1: styles.metro1, metro2: styles.metro2, metro3: styles.metro3, metro4: styles.metro4 };
