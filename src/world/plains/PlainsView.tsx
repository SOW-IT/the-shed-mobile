import Ionicons from "@expo/vector-icons/Ionicons";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Image, Platform, Pressable, StyleSheet, Text, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from "react-native";
import { Gesture, GestureDetector, type GestureTouchEvent } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Sideways, useSideways } from "@/components/games/Sideways";
import { GoldCoin } from "@/components/games/GoldCoin";
import { allMaxed, learnedOf, pointsLeft } from "@shared/plainsSkills";
import { atSignpost, castLasts, expToNext, gaitLift, HEAVY_MS, HIT_AT_MS, isBossKind, isPlainsMap, KNOCK_MS, MAP_ART, MAX_LEVEL, maxHp, MONSTERS, PIERCE_CHARGE_MS, PIERCE_MS, PLAINS, PORTAL_STAND_MS, portalAt, progressTotal, QUEST_IDS, questCount, questMark, questProgress, questProgressText, QUESTS, recommendedLabel, settledProgress, SPAWN_MS, STOMP_RADIUS, STOMP_WINDUP_MS, SWING_MS, swingMs, tooLowFor, treesOf, type PlainsMap, type QuestId, type QuestMark, type QuestState, type Signpost } from "@shared/plains";
import { castCooldownOf, castLevelOf, castName, chargeGrowth, cleaveArea, healCircle, isChargeSkill, isJobSkillId, jobDistance, jobOf, jobRadius, jobPointsLeft, jobSkillLevel, jobSkillRow, jobSlotsOf, learnedJobSkillsOf, type CastSkill } from "@shared/plainsJobs";
import { slotsFor } from "@shared/plainsHud";
import type { SeenFighter, SeenMonster } from "@shared/plainsRoom";
import type { Look } from "@shared/world";
import { Avatar, avatarLayers, bodyPoint, figureFor, useAvatarLayers, type Doing } from "../Person";
import { bodyLean, headLean, leanShift } from "./lean";
import { garden, hud, plains as colours } from "../palette";
import { depthOf, inView, originCamera, plainsCamera, sightAround, sightCell, TILT, type PlainsCamera } from "./plainsCamera";
import { Toggle } from "../SettingsPanel";
import { useBatterySaver, useWorldSetting, WORLD_SETTINGS } from "../settings";
import { zoneLasts } from "./fieldEffects";
import { BANNER_MS, usePlainsRoom, type Effect, type FieldView } from "./usePlainsRoom";
import { Birds, Butterflies, Ground, Plants } from "./Scenery";
import { WorldMapCard, type Teleport } from "./WorldMapCard";
import { QuestCard } from "./QuestCard";
import { thrustPose } from "./thrust";
import { FighterCard } from "./FighterCard";
import { gearedLook, weaponLook, type WeaponLook } from "./gearLook";
import { GEAR, gearSeen } from "@shared/plainsGear";
import { ArrowShot, Bow, bowTipReach, ClawShot, CleaveCharge, CritSpark, HealCharge, IronWallGlow, RainCharge, RushAura, SHOT_MS, StompDust, Weapon, ZoneFx } from "./ClassFx";
import { AT_REST, bowPose, mixPose, motionOf, ROLL_KNEEL, stompDrop, stompSquash, type BowDraw, type Pose } from "./classPoses";
import { GearThumb } from "./GearThumb";
import { JobBadge } from "./JobBadge";
import { HpBar, LABEL_TO_HP_BAR } from "./HpBar";
import { fighterHpShare, hpShare } from "./overheadHp";
import { PotionIcon } from "./PotionIcon";
import { POTION_IDS, POTIONS, RED_POTION, slotPotionOf, type PotionId } from "@shared/plainsPotions";
import { FieldsCard } from "./FieldsCard";
import { TapBox } from "./TapBox";
import { ATTACK_BOTTOM, ATTACK_EDGE, ATTACK_SIZE, BAG_BOTTOM, BAG_FROM_CENTRE, BARS_CLEAR, fitSpots, LABEL_HEIGHT, LABEL_WIDTH, labelSpot, portalInView, POTION_RING_SIZE, SKILL_BOX_SIZE, SKILL_ICON_SIZE, SKILL_RING_SIZE, SKILL_RINGS, type ButtonRow, type HudScreen } from "./hudLayout";
import { HudEditor } from "./HudEditor";
import { fadeFor } from "./fade";
import type { KillCount } from "./killCount";
import { everyMs, sameEntries, useFrame, type Frames } from "./frames";
import type { Id } from "../../../convex/_generated/dataModel";
import { Tree, treeFade, treeReach, treeTall } from "./Tree";
import { useEased } from "./useEased";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";

import { FIELD_ART, MONSTER_ART as ART, SPOIL_ART, SPOIL_ASPECT } from "./plainsArt";
import { MoveMark, MoveShot, moveProgress } from "./MoveFx";
import { SignpostMark } from "./SignpostMark";
import { LEVEL_UP_MS, LevelUpBurst } from "./LevelUpBurst";
import { ChargeGlow, CooldownPie, PierceAim, PortalAura, PortalRing, SkillTrail, TRAIL_MS } from "./SkillFx";
import { SkillsCard } from "./SkillsCard";
import { SKILL_ICONS } from "./skillIcons";
import { COOLING_ICON_OPACITY, cooldownLeft } from "./skillReady";
import { ReadyBorder, ReadyHalo, ReadyIcon, useReadyFlash } from "./ReadyFlash";
import { touchOf, unturnedTouches } from "./touches";

const PORTAL_ART = require("../../../assets/images/plains/portal.png") as ImageSourcePropType;

const STICK_RADIUS = 50;
const TAP_SLOP = 10;
const DAMAGE_MS = 800;
const SPOIL_FLY_MS = 650;
const SPOIL_BAG_MS = 300;
const LABEL_MS = 1500;
const FALL_MS = 700;
const MINIMAP = 176;
const MINIMAP_EDGE = 8;
const CHAT_MAX_WIDTH = 520;
const CHAT_GAP = 12;
const CHAT_MIN_WIDTH = 200;
const TOP_BUTTONS = 5;
const MINIMAP_SMALL = 120;
const MINIMAP_LABEL = 20;
/** How many tiles off an overlay starts to fade as you (or a snail) come near it. */
const OVERLAY_NEAR = 1.5;
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
/** How far up from the bottom edge the HP and EXP bars reach: the camera keeps the player above them. */
const CORPSE_MS = 700;
const MONSTER_REACH = 1;
const MONSTER_TALL = 2.2;
const EXP_FEED_MS = 1500;
const CLAIM_REWARD_MS = 1400;

type Props = {
  map: PlainsMap;
  look: Look;
  onLeave: (failed: () => void) => void;
  onTravel: (to: PlainsMap, failed: () => void, how: "portal" | "teleport") => void;
  from?: string | null;
  /** The World room's instance: the room copy to open first. */
  instance?: number;
  onExit: () => void;
  chatLog: ReactNode;
  /** Opens the chat box (Q17: chat in every map); the World draws it over the bottom of the field. */
  onChat?: () => void;
  backAsked?: boolean;
  onBackSeen?: () => void;
  /** Opens the World's person card for someone tapped in the field (their card's Profile button). */
  onProfile?: (memberId: Id<"worldMembers">, name: string) => void;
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
      <PlainsField {...props} sideways={sideways} />
    </Sideways>
  );
};

const PlainsField = ({ map, look, onLeave, onTravel, from = null, instance, onExit, chatLog, onChat, backAsked = false, onBackSeen, onProfile, sideways }: Props & { sideways: SidewaysView }) => {
  const safe = useSafeAreaInsets();
  const insets = sideways.insets ?? safe;
  const turnedRef = useRef(sideways.turned);
  const [size, setSize] = useState({ width: 0, height: 0 });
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
    void flushRef.current().then(() => onLeave(stayed));
  }, [onLeave, onBackSeen, stayed]);
  const through = useCallback(
    (to: string) => {
      if (!isPlainsMap(to)) return leave();
      if (leavingRef.current) return;
      leavingRef.current = true;
      setLeaving(true);
      void flushRef.current().then(() => onTravel(to, stayed, "portal"));
    },
    [leave, onTravel, stayed]
  );
  const [minimapSize] = useWorldSetting("plainsMinimap");
  const [autoLockSetting, setAutoLockSetting] = useWorldSetting("plainsAutoLock");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [askLeave, setAskLeave] = useState(false);
  const [questsOpen, setQuestsOpen] = useState<PlainsMap | "all" | null>(null);
  const [fighterOpen, setFighterOpen] = useState<string | null>(null);
  const [skillHeld, setSkillHeld] = useState<string | null>(null);
  const progress = useQuery(api.plains.mine, {});
  const game = usePlainsRoom(map, through, autoLockSetting === "on", from, instance);
  const { frames, setStick, setAttack, lockOnto, drink, flush, pressSkill, releaseSkill, relearn } = game;
  const joined = useFrame(frames, (view) => view !== null);
  const myLevel = useFrame(frames, (view) => view?.me.level ?? null);
  const myJob = useFrame(frames, (view) => view?.me.job) ?? jobOf(progress?.job);
  const hp = useFrame(frames, (view) => view?.me.hp ?? 0);
  const exp = useFrame(frames, (view) => view?.me.exp ?? 0);
  const bag = useFrame(frames, (view) => view?.bag ?? 0);
  const potions = useFrame(frames, (view) => view?.potions, sameEntries);
  const drinkReady = useFrame(frames, (view) => view?.drinkReady ?? false);
  const stillFlash = useBatterySaver();
  const stalled = useFrame(frames, (view) => view?.stalled ?? false);
  const [skillsOpen, setSkillsOpen] = useState(false);
  const learned = learnedOf(progress?.skills);
  const classed = jobOf(progress?.job);
  const jobLearned = learnedJobSkillsOf(progress?.jobSkills, classed);
  const savedHud = progress && "hud" in progress ? progress.hud : undefined;
  const slotPotion = slotPotionOf(progress?.potionSlot);
  const hudSlots = slotsFor(learned, savedHud);
  const slots: (CastSkill | null)[] = classed ? jobSlotsOf(jobLearned) : hudSlots;
  const [editingHud, setEditingHud] = useState(false);
  const editingRef = useRef(false);
  const slotsRef = useRef(slots);
  const skillsWaiting = !progress ? 0 : classed ? jobPointsLeft(settledProgress(progress).level, jobLearned) : allMaxed(learned) ? 0 : pointsLeft(settledProgress(progress).level, learned);
  const leaveOpen = askLeave || (backAsked && !game.defeated);
  const stay = () => {
    setAskLeave(false);
    onBackSeen?.();
  };
  const leaveBy = (then: () => void) => {
    if (leavingRef.current) return;
    onBackSeen?.();
    leavingRef.current = true;
    setLeaving(true);
    setAskLeave(false);
    // Saved in full, like walking out through the portal: leaving loses no EXP (Daniel, 4 Dec).
    void flush().then(then);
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
      if (!isPlainsMap(to)) onLeave(stayed);
      else onTravel(to, stayed, "teleport");
      return "ok";
    },
  };
  const minimap = minimapSize === "small" ? MINIMAP_SMALL : MINIMAP;
  const sign = PLAINS[map].signpost;
  const signMark: QuestMark = sign && progress ? questMark(progress.quests ?? {}, sign.quests, game.kills.unsavedBy) : null;
  const rightEdge = Platform.OS === "ios" ? (insets.right + ATTACK_EDGE) / 2 : insets.right + ATTACK_EDGE;
  const hudScreen: HudScreen = useMemo(() => ({ width: size.width, height: size.height, rightEdge, insets: { top: insets.top, bottom: insets.bottom } }), [size.width, size.height, rightEdge, insets.top, insets.bottom]);
  const savedSpots = savedHud?.spots;
  const spots = useMemo(() => fitSpots(savedSpots, hudScreen), [savedSpots, hudScreen]);
  useEffect(() => {
    flushRef.current = flush;
    rejoinRef.current = game.rejoin;
  });
  const [stick, setStickShown] = useState<Joystick | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [bagOpen, setBagOpen] = useState(false);
  const joystick = useRef<Joystick | null>(null);
  const taps = useRef(new Map<number, { x: number; y: number }>());
  const bottomClear = BARS_CLEAR + insets.bottom;
  const stageRef = useRef({ width: 0, height: 0, bottomClear });
  useEffect(() => {
    stageRef.current = { ...size, bottomClear };
    turnedRef.current = sideways.turned;
    slotsRef.current = slots;
    editingRef.current = editingHud;
  });
  const camNow = useCallback(() => camFor(stageRef.current, frames.get(), stageRef.current.bottomClear), [frames]);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const held = new Set<string>();
    const heldSkills = new Set<string>();
    const KEYS: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      a: [-1, 0],
      d: [1, 0],
      w: [0, -1],
      s: [0, 1],
    };
    const keyOf = (event: KeyboardEvent) => (event.key.length === 1 ? event.key.toLowerCase() : event.key);
    const apply = () => {
      let x = 0;
      let z = 0;
      for (const key of held) {
        const dir = KEYS[key];
        if (dir) {
          x += dir[0];
          z += dir[1];
        }
      }
      const length = Math.hypot(x, z);
      setStick(length > 0 ? { x: x / length, z: z / length } : null);
      setAttack(held.has(" "));
    };
    const typing = (event: KeyboardEvent) => event.target instanceof HTMLElement && (event.target.isContentEditable || ["INPUT", "TEXTAREA"].includes(event.target.tagName));
    const down = (event: KeyboardEvent) => {
      const key = keyOf(event);
      // Typing in chat isn't playing: the letters and spaces go to the text box, and the fighter stops (Greptile on #764).
      if (typing(event) || editingRef.current) {
        if (held.size > 0) {
          held.clear();
          apply();
        }
        return;
      }
      if (SKILL_KEYS.includes(key)) {
        if (event.repeat) return;
        heldSkills.add(key);
        setSkillHeld(key);
        const skill = slotsRef.current[SKILL_KEYS.indexOf(key)];
        if (skill) pressSkill(skill);
        return;
      }
      if (!(key in KEYS) && key !== " ") return;
      event.preventDefault();
      held.add(key);
      apply();
    };
    const up = (event: KeyboardEvent) => {
      const key = keyOf(event);
      if (SKILL_KEYS.includes(key)) {
        heldSkills.delete(key);
        setSkillHeld((was) => (was === key ? null : was));
        const skill = slotsRef.current[SKILL_KEYS.indexOf(key)];
        if (skill) releaseSkill(skill, editingRef.current);
      }
      if (held.has(key)) event.preventDefault();
      // Keys still down when the HUD editor opened mustn't steer or attack under it once one comes up.
      if (editingRef.current) held.clear();
      else held.delete(key);
      apply();
    };
    const clear = () => {
      held.clear();
      apply();
      for (const key of heldSkills) {
        const skill = slotsRef.current[SKILL_KEYS.indexOf(key)];
        if (skill) releaseSkill(skill, true);
      }
      heldSkills.clear();
      setSkillHeld(null);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, [setStick, setAttack, pressSkill, releaseSkill]);

  const showStick = useCallback((next: Joystick | null) => {
    joystick.current = next;
    setStickShown(next ? { ...next } : null);
  }, []);
  const monsterAt = useCallback((x: number, y: number) => {
    const view = camNow();
    if (!view) return null;
    let best: SeenMonster | null = null;
    let bestGap = Infinity;
    for (const m of frames.get()?.monsters ?? []) {
      const limit = Math.max(0.9, ART[m.kind].width * 0.65) * view.k;
      const foot = view.project([m.x, 0, m.z]);
      const gap = Math.hypot(foot.x - x, foot.y - 0.4 * view.k - y);
      if (gap < limit && gap < bestGap) {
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
    let bestGap = 0.7 * view.k;
    for (const f of frames.get()?.others ?? []) {
      const foot = view.project([f.x, 0, f.z]);
      const gap = Math.hypot(foot.x - x, foot.y - 0.75 * view.k - y);
      if (gap < bestGap) {
        best = f;
        bestGap = gap;
      }
    }
    return best;
  }, [camNow, frames]);
  // Daniel, 5 Dec: a tap never walks you in the Plains. A signpost opens its quests, a monster is locked on to with
  // one tap, another player opens their card, and the ground only lets go of a lock.
  const tapAt = useCallback(
    (x: number, y: number) => {
      const sign = signpostAt(camNow(), map, x, y);
      if (sign) {
        setQuestsOpen(sign.quests);
        return;
      }
      const target = monsterAt(x, y);
      if (target) {
        lockOnto(target.id);
        return;
      }
      const fighter = fighterAt(x, y);
      if (fighter) {
        setFighterOpen(fighter.id);
        return;
      }
      const locked = frames.get()?.me.lockedOn;
      if (locked !== null && locked !== undefined) lockOnto(null);
    },
    [lockOnto, map, monsterAt, fighterAt, camNow, setQuestsOpen, setFighterOpen, frames]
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
        .onTouchesUp((event, manager) => {
          if (event.numberOfTouches === 0) {
            setAttack(false);
            manager.end();
          }
        })
        .onTouchesCancelled((_event, manager) => {
          setAttack(false);
          manager.fail();
        })
        .simultaneousWithExternalGesture(stage),
    [stage, setAttack]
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
        const up = () => {
          setSkillHeld((was) => (was === spot.key ? null : was));
          const skill = skillHere();
          if (skill) releaseSkill(skill);
        };
        return Gesture.Manual()
          .runOnJS(true)
          .onTouchesDown((_event, manager) => {
            manager.activate();
            setSkillHeld(spot.key);
            const skill = skillHere();
            if (skill) pressSkill(skill);
          })
          .onTouchesUp((event, manager) => {
            if (event.numberOfTouches > 0) return;
            up();
            manager.end();
          })
          .onTouchesCancelled((_event, manager) => {
            up();
            manager.fail();
          })
          .simultaneousWithExternalGesture(stage);
      }),
    [stage, pressSkill, releaseSkill]
  );
  /* eslint-enable react-hooks/refs */

  const minimapLeft = Platform.OS === "ios" ? MINIMAP_EDGE : MINIMAP_EDGE + insets.left;
  const chatFrom = minimapLeft + minimap + CHAT_GAP;
  const buttonRow: ButtonRow = { left: size.width - (14 + insets.right + TOP_BUTTONS * 44 + (TOP_BUTTONS - 1) * 8), bottom: 14 + insets.top + 44 };
  const chatTo = buttonRow.left - CHAT_GAP;
  const besideMinimap = chatTo - chatFrom >= CHAT_MIN_WIDTH;
  const chatWidth = besideMinimap ? Math.min(CHAT_MAX_WIDTH, chatTo - chatFrom) : Math.min(CHAT_MAX_WIDTH, Math.max(0, chatTo - minimapLeft));
  const chatLeft = besideMinimap ? chatFrom + (chatTo - chatFrom - chatWidth) / 2 : minimapLeft;
  const chatTop = besideMinimap ? 10 + insets.top : 14 + insets.top + minimap + CHAT_GAP;
  const level = myLevel ?? 1;
  const editHud = () => {
    setSettingsOpen(false);
    setStick(null);
    setAttack(false);
    showStick(null);
    taps.current.clear();
    setEditingHud(true);
  };
  const slotCount = potions?.[slotPotion] ?? 0;
  const potionKinds = POTION_IDS.filter((id) => (potions?.[id] ?? 0) > 0);
  const potionsInAll = potionKinds.reduce((sum, id) => sum + (potions?.[id] ?? 0), 0);
  const slotLabel = `${POTIONS[slotPotion].name}, ${slotCount} left, heals ${POTIONS[slotPotion].amount}${potionKinds.length > 1 ? `, ${potionsInAll} potions in all` : ""}`;
  const topHp = maxHp(level, myJob);
  const need = expToNext(level);

  return (
    <View style={styles.fill} onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })} testID="plains">
      <GestureDetector gesture={stage} touchAction="none">
        <View style={styles.fill} accessibilityLabel={`${PLAINS[map].title}. Drag in the bottom left to walk, tap to walk somewhere.`}>
          <FieldStage frames={frames} size={size} bottomClear={bottomClear} map={map} look={look} mark={signMark} buttons={buttonRow} />
          {stick ? (
            <View pointerEvents="none" style={[styles.stickRing, { left: stick.x - STICK_RADIUS, top: stick.y - STICK_RADIUS }]} testID="plains-joystick">
              <View style={[styles.stickKnob, { left: STICK_RADIUS - 20 + stick.dx, top: STICK_RADIUS - 20 + stick.dy }]} />
            </View>
          ) : null}
        </View>
      </GestureDetector>

      <Minimap frames={frames} stage={size} bottomClear={bottomClear} map={map} size={minimap} top={14 + insets.top} left={minimapLeft} onPress={() => setMapOpen(true)} />
      <FadingChat frames={frames} stage={size} bottomClear={bottomClear} top={chatTop} left={chatLeft} width={chatWidth}>
        {chatLog}
      </FadingChat>

      <View style={[styles.topRight, { top: 14 + insets.top, right: 14 + insets.right }]}>
        <Pressable style={styles.roundButton} accessibilityRole="button" accessibilityLabel="Chat" onPress={onChat} disabled={!onChat} testID="plains-chat-open">
          <Ionicons name="chatbubble-ellipses-outline" size={20} color={hud.card} />
        </Pressable>
        <TapBox look={styles.roundButton} accessibilityRole="button" accessibilityLabel={skillsWaiting > 0 ? `Skills, ${skillsWaiting} points to spend` : "Skills"} onPress={() => setSkillsOpen(true)} testID="plains-skills">
          <Ionicons name="sparkles-outline" size={20} color={hud.card} />
          {skillsWaiting > 0 ? (
            <Text style={styles.badge} testID="plains-skills-badge">
              {skillsWaiting}
            </Text>
          ) : null}
        </TapBox>
        <Pressable style={styles.roundButton} accessibilityRole="button" accessibilityLabel="Settings" onPress={() => setSettingsOpen(true)} testID="plains-settings">
          <Ionicons name="settings-outline" size={20} color={hud.card} />
        </Pressable>
        <Pressable style={styles.roundButton} accessibilityRole="button" accessibilityLabel="Quests" onPress={() => setQuestsOpen("all")} testID="plains-quests">
          <Ionicons name="document-text-outline" size={20} color={hud.card} />
        </Pressable>
        <Pressable style={styles.roundButton} accessibilityRole="button" accessibilityLabel="Leave The Plains" onPress={() => (game.defeated ? leave() : setAskLeave(true))} testID="plains-leave">
          <Ionicons name="exit-outline" size={20} color={hud.card} />
        </Pressable>
      </View>

      <QuestTracker frames={frames} kills={game.kills} quests={progress?.quests} top={70 + insets.top} right={14 + insets.right} />
      <BossBanner frames={frames} top={68 + insets.top} />

      <View pointerEvents="none" style={[styles.bars, { bottom: 16 + insets.bottom }]} testID="plains-bars">
        <View style={styles.barText}>
          <View style={styles.barLevel}>
            {myJob ? <JobBadge job={myJob} size={14} /> : null}
            <Text style={styles.small}>{`Lv. ${level}`}</Text>
          </View>
          <Text style={styles.small}>{joined ? `${hp} / ${topHp}` : "…"}</Text>
        </View>
        <View style={styles.hpTrack}>
          <View style={[styles.hpFill, { width: `${(100 * hp) / topHp}%` }]} />
        </View>
        <View style={styles.expTrack} accessibilityLabel={level >= MAX_LEVEL ? "Top level" : `${exp} of ${need} EXP`}>
          <View style={[styles.expFill, { width: level >= MAX_LEVEL ? "100%" : `${(100 * exp) / need}%` }]} />
        </View>
      </View>
      <TapBox
        box={[styles.bagBox, { bottom: BAG_BOTTOM + insets.bottom, left: size.width / 2 + BAG_FROM_CENTRE }]}
        look={styles.bag}
        accessibilityRole="button"
        accessibilityLabel={`Bag, ${bag} spoils`}
        onPress={() => setBagOpen(true)}
        testID="plains-bag"
      >
        <Ionicons name="bag-handle-outline" size={16} color={hud.card} />
        <Text style={styles.bagCount}>{bag}</Text>
      </TapBox>

      <View pointerEvents="box-none" style={[styles.potions, { right: spots.potion.right, bottom: spots.potion.bottom }, editingHud ? styles.hiddenWhileEditing : null]} testID="plains-potions">
        {/* A gesture beside the joystick's, like the attack button, so you can drink while walking (Daniel, 4 Dec). */}
        <GestureDetector gesture={potionTap}>
          <View
            accessible
            accessibilityRole="button"
            accessibilityLabel={slotLabel}
            accessibilityState={{ disabled: slotCount === 0 }}
            onAccessibilityTap={() => drink(slotPotion)}
            testID="plains-potion"
            style={[styles.potionRing, !drinkReady && styles.potionWait, slotCount === 0 && styles.dimmed]}
          >
            <View style={drinkReady ? null : styles.potionResting}>
              <PotionIcon potion={slotPotion} size={28} testID={`plains-potion-${slotPotion}`} />
            </View>
            <Text style={styles.potionCount} testID="plains-potion-count">
              {slotCount}
            </Text>
          </View>
        </GestureDetector>
      </View>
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
        <View
          style={[styles.attack, { right: rightEdge, bottom: ATTACK_BOTTOM + insets.bottom }]}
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
      </GestureDetector>

      {game.defeated ? (
        <View style={styles.scrim} testID="plains-defeated">
          <View style={styles.card}>
            <Text style={styles.cardTitle}>You were defeated.</Text>
            <Text style={styles.cardBody}>{`You lost ${game.defeated.lost} EXP.`}</Text>
            <Pressable style={styles.cardButton} accessibilityRole="button" onPress={leave} disabled={leaving}>
              <Text style={styles.cardButtonText}>Back to the Garden</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {game.status === "denied" || game.status === "unavailable" || game.status === "replaced" ? (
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
          left={minimapLeft}
          turned={sideways.turned}
          learned={learned}
          slots={hudSlots}
          {...(classed ? { classSlots: slots } : {})}
          spots={spots}
          onCancel={() => setEditingHud(false)}
          onSaved={() => {
            setEditingHud(false);
            relearn();
          }}
        />
      ) : null}
      {mapOpen ? <WorldMapCard here={map} onClose={() => setMapOpen(false)} teleport={teleport} /> : null}
      {bagOpen ? <FieldsCard unsaved={game.loot} onClose={() => setBagOpen(false)} potionsNow={potions} hpNow={joined ? hp : undefined} /> : null}
      {skillsOpen ? <SkillsCard onClose={() => setSkillsOpen(false)} onLearned={relearn} /> : null}
      {fighterOpen ? <TappedFighter frames={frames} id={fighterOpen} onProfile={(memberId, name) => { setFighterOpen(null); onProfile?.(memberId, name); }} onClose={() => setFighterOpen(null)} /> : null}
      {questsOpen ? <PlainsQuestCard frames={frames} map={map} maps={questsOpen === "all" ? null : [questsOpen]} unsavedKills={game.kills.unsavedBy} onClaim={game.claimQuest} onClose={() => setQuestsOpen(null)} /> : null}
      {leaveOpen ? (
        <View style={styles.scrim} testID="plains-leave-dialog">
          <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Stay" onPress={stay} />
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{`Leave ${PLAINS[map].title}?`}</Text>
            <Text style={styles.cardBody}>Your EXP, kills and spoils are saved.</Text>
            <Pressable style={styles.cardButton} accessibilityRole="button" onPress={() => leaveBy(() => onLeave(stayed))} disabled={leaving} testID="plains-leave-garden">
              <Text style={styles.cardButtonText}>Back to the Garden</Text>
            </Pressable>
            <Pressable style={[styles.cardButton, styles.cardButtonQuiet]} accessibilityRole="button" onPress={() => leaveBy(onExit)} disabled={leaving} testID="plains-leave-world">
              <Text style={styles.cardButtonQuietText}>Leave the World</Text>
            </Pressable>
            <Pressable style={styles.cardLink} accessibilityRole="button" onPress={stay} testID="plains-leave-stay">
              <Text style={styles.cardBody}>Stay</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {settingsOpen ? (
        <View style={styles.scrim} testID="plains-settings-card">
          <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close settings" onPress={() => setSettingsOpen(false)} />
          <View style={[styles.card, styles.settingsCard]}>
            <Text style={styles.cardTitle}>Settings</Text>
            <View style={styles.settingRow}>
              <Text style={styles.cardBody}>Small minimap</Text>
              <Toggle on={minimapSize === "small"} label="Small minimap" onChange={(on) => WORLD_SETTINGS.plainsMinimap.set(on ? "small" : "big")} testID="plains-setting-minimap" />
            </View>
            <View style={styles.settingRow}>
              <Text style={styles.cardBody}>Auto-lock onto what you hit</Text>
              <Toggle on={autoLockSetting === "on"} label="Auto-lock onto what you hit" onChange={(on) => setAutoLockSetting(on ? "on" : "off")} testID="plains-setting-auto-lock" />
            </View>
            <Pressable style={[styles.cardButton, styles.cardButtonQuiet]} accessibilityRole="button" onPress={editHud} testID="plains-setting-edit-hud">
              <Text style={styles.cardButtonQuietText}>Edit HUD</Text>
            </Pressable>
            <Pressable style={styles.cardButton} accessibilityRole="button" onPress={() => setSettingsOpen(false)} testID="plains-settings-done">
              <Text style={styles.cardButtonText}>Done</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
};

const SKILL_KEYS: readonly string[] = SKILL_RINGS.map((spot) => spot.key);

const skillLevel = (view: FieldView | null, skill: CastSkill) => (view ? castLevelOf({ job: view.me.job, skills: view.skills.learned, jobSkills: view.skills.jobLearned }, skill) : 0);

const SkillCooldown = ({ skill, frames }: { skill: CastSkill; frames: Frames<FieldView> }) => {
  const level = useFrame(frames, (view) => skillLevel(view, skill));
  const left = useFrame(frames, (view) => (view ? cooldownLeft(view.skills.readyAt[skill], view.now) : 0));
  if (level < 1 || left <= 0) return null;
  return <CooldownPie size={SKILL_RING_SIZE} share={left / castCooldownOf(skill, level)} />;
};

type SkillRingProps = {
  spotKey: string;
  skill: CastSkill | null;
  frames: Frames<FieldView>;
  gesture: ReturnType<typeof Gesture.Manual>;
  box: StyleProp<ViewStyle>;
  held: boolean;
  still: boolean;
  onAccessibilityTap: () => void;
};

const SkillRing = ({ spotKey, skill, frames, gesture, box, held, still, onAccessibilityTap }: SkillRingProps) => {
  const state = useFrame(
    frames,
    (view) => ({ cooling: skill !== null && view !== null && skillLevel(view, skill) >= 1 && cooldownLeft(view.skills.readyAt[skill], view.now) > 0, rejoins: view?.skills.rejoins ?? 0 }),
    sameEntries
  );
  const { flash, fade } = useReadyFlash(state.cooling, state.rejoins, still);
  return (
    <GestureDetector gesture={gesture}>
      <View
        style={box}
        accessible
        accessibilityRole="button"
        accessibilityLabel={skill ? `${castName(skill)}, ${state.cooling ? "cooling down" : "ready"}` : "Empty skill slot"}
        accessibilityHint={skill && isChargeSkill(skill) ? "Activate to start charging, and again to let go" : undefined}
        onAccessibilityTap={onAccessibilityTap}
        testID={`plains-skill-${spotKey}`}
      >
        {skill ? <ReadyHalo flash={flash} still={still} /> : null}
        <View style={[styles.skillRing, state.cooling ? styles.skillRingCooling : null, held ? styles.skillRingHeld : null]}>
          {skill ? <SkillCooldown skill={skill} frames={frames} /> : null}
          {skill ? (
            <ReadyIcon flash={flash} fade={fade} still={still}>
              <Ionicons name={SKILL_ICONS[skill]} size={SKILL_ICON_SIZE} color={hud.card} />
            </ReadyIcon>
          ) : null}
          {skill ? <ReadyBorder flash={flash} still={still} /> : null}
          {Platform.OS === "web" ? <Text style={[styles.skillKey, skill ? styles.skillKeyCorner : null]}>{spotKey.toUpperCase()}</Text> : null}
        </View>
      </View>
    </GestureDetector>
  );
};
const TRACKER_MS = 6000;
const TRACKER_STEP_MS = 250;

type Stage = { width: number; height: number };

const camFor = (stage: Stage, view: FieldView | null, bottomClear: number): PlainsCamera | null => (stage.width > 0 && view ? plainsCamera(stage.width, stage.height, view.me, bottomClear) : null);

const BossBanner = ({ frames, top }: { frames: Frames<FieldView>; top: number }) => {
  const banner = useFrame(frames, (view) => {
    if (!view) return null;
    const found = view.effects.find((e): e is Extract<Effect, { kind: "banner" }> => e.kind === "banner" && view.now - e.at >= 0 && view.now - e.at < BANNER_MS);
    return found ? found.text : null;
  });
  if (!banner) return null;
  return (
    <View pointerEvents="none" style={[styles.bossBanner, { top }]} testID="plains-boss-banner">
      <Text style={styles.bossBannerText}>{banner}</Text>
    </View>
  );
};

const QuestTracker = ({ frames, kills, quests, top, right }: { frames: Frames<FieldView>; kills: KillCount; quests: Partial<Record<QuestId, QuestState>> | undefined; top: number; right: number }) => {
  const lastKill = kills.lastAt;
  const shownAt = useFrame(frames, (view) => (view && lastKill !== null && view.now - lastKill < TRACKER_MS ? Math.floor(view.now / TRACKER_STEP_MS) * TRACKER_STEP_MS : null));
  if (shownAt === null) return null;
  const tracked = QUEST_IDS.flatMap((id) => {
    const saved = quests?.[id];
    const done = questProgress(id, saved, kills.unsavedBy);
    if (done === null || (saved?.doneAt !== undefined && shownAt - saved.doneAt > TRACKER_MS)) return [];
    return [{ id, kills: done, claimed: saved?.doneAt !== undefined }];
  });
  if (tracked.length === 0) return null;
  return (
    <View pointerEvents="none" style={[styles.tracker, { top, right }]} testID="plains-quest-tracker">
      {tracked.map((quest) => (
        <View key={quest.id} style={styles.trackerRow}>
          <Text style={styles.trackerTitle} numberOfLines={1}>
            {QUESTS[quest.id].title}
          </Text>
          <Text style={styles.trackerCount} testID={`plains-quest-tracker-${quest.id}`}>
            {quest.claimed ? "Claimed" : progressTotal(quest.kills) >= questCount(quest.id) ? "Ready, return to the signpost" : questProgressText(quest.id, quest.kills)}
          </Text>
        </View>
      ))}
    </View>
  );
};

const FadingChat = ({ frames, stage, bottomClear, top, left, width, children }: { frames: Frames<FieldView>; stage: Stage; bottomClear: number; top: number; left: number; width: number; children: ReactNode }) => {
  const [height, setHeight] = useState(0);
  const fade = useFrame(frames, (view) => {
    const cam = camFor(stage, view, bottomClear);
    return cam && view && height > 0 ? overlayFade(cam, view, { left, top, width, height }) : 1;
  });
  const opacity = useEased(fade);
  return (
    <Animated.View pointerEvents="box-none" style={[styles.chat, { top, left, width, opacity }]} onLayout={(e) => setHeight(e.nativeEvent.layout.height)} testID="plains-chat">
      {children}
    </Animated.View>
  );
};

const FieldStage = ({ frames, size, bottomClear, map, look, mark, buttons }: { frames: Frames<FieldView>; size: Stage; bottomClear: number; map: PlainsMap; look: Look; mark: QuestMark; buttons: ButtonRow }) => {
  const view = useFrame(frames, (frame) => frame);
  const cam = camFor(size, view, bottomClear);
  if (!cam || !view) return null;
  return (
    <>
      <Scene cam={cam} map={map} view={view} look={look} mark={mark} buttons={buttons} />
      <Effects cam={cam} view={view} bagAt={{ x: cam.width / 2 + 160, y: cam.height - bottomClear + BARS_CLEAR - 26 }} />
    </>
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

const SignpostView = memo(function SignpostView({ cam, sign, mark, now }: { cam: PlainsCamera; sign: Signpost; mark: QuestMark; now: number }) {
  const foot = cam.project([sign.x, 0, sign.z]);
  const k = cam.k;
  const post = { width: 0.12 * k, height: 1.1 * k };
  const board = { width: 1.5 * k, height: 0.42 * k };
  return (
    <View pointerEvents="none" style={[styles.origin, { zIndex: depthOf(sign.z) }]} testID={`plains-signpost-${sign.quests}`}>
      <View style={[styles.shadow, { left: foot.x - 0.35 * k, top: foot.y - 0.07 * k, width: 0.7 * k, height: 0.14 * k, borderRadius: k }]} />
      <View style={[styles.signPost, { left: foot.x - post.width / 2, top: foot.y - post.height, width: post.width, height: post.height }]} />
      <View style={[styles.signBoard, { left: foot.x - board.width / 2, top: foot.y - post.height - 0.1 * k, width: board.width, height: board.height, borderRadius: 0.06 * k }]}>
        <Text style={[styles.signText, { fontSize: Math.max(8, 0.15 * k) }]} numberOfLines={1}>
          {PLAINS[sign.quests].title}
        </Text>
      </View>
      {mark ? <SignpostMark mark={mark} now={now} left={foot.x} bottom={foot.y - post.height - 0.18 * k} size={0.42 * k} /> : null}
    </View>
  );
});

const CLOUD_STEP_MS = 50;
const GROUND_DEPTH = depthOf(MAP_ART.minZ) - 1000;
const TOP_DEPTH = depthOf(MAP_ART.maxZ) + 1000;
const LABEL_GRAIN = 8;
const grained = (value: number) => Math.round(value * LABEL_GRAIN) / LABEL_GRAIN;

const FieldArt = memo(function FieldArt({ cam, map }: { cam: PlainsCamera; map: PlainsMap }) {
  const topLeft = cam.project([MAP_ART.minX, 0, MAP_ART.minZ]);
  const bottomRight = cam.project([MAP_ART.maxX, 0, MAP_ART.maxZ]);
  return <Image source={FIELD_ART[map]} style={{ position: "absolute", zIndex: GROUND_DEPTH, left: topLeft.x, top: topLeft.y, width: bottomRight.x - topLeft.x, height: bottomRight.y - topLeft.y }} />;
});

const PortalView = memo(function PortalView({ cam, portal, labelLeft, labelTop }: { cam: PlainsCamera; portal: Portal; labelLeft: number | null; labelTop: number | null }) {
  const at = cam.project([portal.x, 0, portal.z]);
  const width = 1.7 * cam.k;
  return (
    <View pointerEvents="none" style={[styles.origin, { zIndex: depthOf(portal.z - 0.5) }]}>
      <Image source={PORTAL_ART} style={{ position: "absolute", left: at.x - width / 2, top: at.y - width * (223 / 320) * 0.8, width, height: width * (223 / 320) }} />
      {labelLeft !== null && labelTop !== null ? (
        <View style={[styles.portalLabel, { left: labelLeft, top: labelTop }]} testID={`plains-portal-${portal.to}`}>
          <Text style={styles.portalText} numberOfLines={1}>
            {portal.title}
          </Text>
          {portal.to === "garden" ? null : (
            <Text style={[styles.portalText, styles.portalLevel]} numberOfLines={1}>
              {recommendedLabel(portal.to)}
            </Text>
          )}
        </View>
      ) : null}
    </View>
  );
});

const Scene = ({ cam, map, view, look, mark, buttons }: { cam: PlainsCamera; map: PlainsMap; view: FieldView; look: Look; mark: QuestMark; buttons: ButtonRow }) => {
  const { now } = view;
  const flat = useMemo(() => originCamera(cam.width, cam.height), [cam.width, cam.height]);
  const cell = sightCell(cam);
  const sight = useMemo(() => sightAround(cam.width, cam.height, { x: cell.x, z: cell.z }), [cam.width, cam.height, cell.x, cell.z]);
  const shift = cam.project([0, 0, 0]);
  const standing = view.me.portalSince;
  const onPortal = portalAt(map, view.me);
  const sign = PLAINS[map].signpost;
  const near = fieldPoints(flat, view);
  const rainAim = view.me.charged === "arrowrain" ? (view.skills.aim?.spot ?? null) : null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, { transform: [{ translateX: shift.x }, { translateY: shift.y }] }]} testID="plains-world">
        <FieldArt cam={flat} map={map} />
        <View pointerEvents="none" style={[styles.origin, { zIndex: GROUND_DEPTH + 1 }]}>
          <Ground cam={flat} now={stepped(now, CLOUD_STEP_MS)} />
        </View>
        <View pointerEvents="none" style={[styles.origin, { zIndex: GROUND_DEPTH + 2 }]}>
          {view.monsters.map((m) => (m.move ? <MoveMark key={`mark${m.id}`} cam={flat} kind={m.kind} move={m.move} now={now} /> : null))}
        </View>
        {view.monsters.map((m) => (m.move ? <MoveShot key={`shot${m.id}`} cam={flat} kind={m.kind} move={m.move} now={now} /> : null))}
        {PLAINS[map].portals.map((portal) => {
          const label = portalInView(cam.project([portal.x, 0, portal.z]), 1.7 * cam.k, cam) ? portalLabelAt(cam, portal, buttons) : null;
          return <PortalView key={`portal-${portal.to}`} cam={flat} portal={portal} labelLeft={label ? grained(label.left - shift.x) : null} labelTop={label ? grained(label.top - shift.y) : null} />;
        })}
        {sign ? <SignpostView cam={flat} sign={sign} mark={mark} now={mark === "gold" || mark === "ready" ? stepped(now, ART_STEP_MS) : 0} /> : null}
        {treesOf(map).map((tree) => (inView(cam, tree, treeReach(tree.kind), treeTall(tree.kind)) ? <Tree key={tree.id} cam={flat} at={tree} kind={tree.kind} fade={treeFade(flat, tree, near, tree.kind)} /> : null))}
        <Plants cam={flat} sight={sight} now={now} />
        {view.effects.map((e) => (e.kind === "corpse" && now - e.at <= corpseLasts(e) ? <CorpseView key={`c${e.id}`} cam={flat} corpse={e} now={now} /> : null))}
        {view.effects.map((e) =>
          e.kind === "trail" && now - e.at <= TRAIL_MS ? (
            <View key={`t${e.id}`} pointerEvents="none" style={[styles.origin, { zIndex: e.skill === "blink" ? GROUND_DEPTH + 2 : depthOf(Math.min(e.from.z, e.to.z)) - 1 }]}>
              <SkillTrail cam={flat} from={e.from} to={e.to} age={now - e.at} skill={e.skill} />
            </View>
          ) : null
        )}
        {view.effects.map((e) =>
          e.kind === "zone" && e.skill === "cleave" && now >= e.at && now - e.at <= zoneLasts(e.skill, e.lasts) ? (
            <View key={`z${e.id}`} pointerEvents="none" style={[styles.origin, { zIndex: GROUND_DEPTH + 2 }]}>
              <ZoneFx cam={flat} skill={e.skill} at={e} heading={e.heading} size={e.size} lasts={e.lasts} age={now - e.at} />
            </View>
          ) : null
        )}
        {view.effects.map((e) => {
          if (e.kind !== "shot" || e.shot !== "arrow" || now < e.at || now - e.at > SHOT_MS) return null;
          const shooter = e.by === view.me.id ? { look, gear: view.me.gear } : view.others.find((f) => f.id === e.by);
          return <FlyingArrow key={`a${e.id}`} cam={flat} from={e.from} to={e.to} rise={shotRise(view, e.monster, flat.k)} age={now - e.at} look={shooter?.look ?? null} size={weaponLook(gearSeen(shooter?.gear).sword).size} kneel={e.rolled ? ROLL_KNEEL : 0} />;
        })}
        {view.monsters.map((m) => (inView(cam, m, isBossKind(m.kind) ? STOMP_RADIUS + 1 : MONSTER_REACH, isBossKind(m.kind) ? 3.4 : MONSTER_TALL) ? <MonsterView key={`m${m.id}`} cam={flat} monster={m} now={now} shownAt={view.shownAt} locked={view.me.lockedOn === m.id} dim={view.dim} /> : null))}
        {view.others.map((other) => (
          <FighterView key={other.id} cam={flat} fighter={other} look={other.look} now={now} name={other.name} />
        ))}
        {rainAim && view.me.charging !== null && view.me.charging !== undefined ? (
          <View pointerEvents="none" style={[styles.origin, { zIndex: GROUND_DEPTH + 2 }]}>
            <RainCharge cam={flat} at={rainAim} radius={jobRadius("arrowrain", Math.max(1, jobSkillLevel(view.skills.jobLearned, "arrowrain")))} share={chargeGrowth("arrowrain", now - view.me.charging)} now={now} />
          </View>
        ) : null}
        <FighterView key={view.me.id} cam={flat} fighter={view.me} look={look} now={now} name={null} rank={view.me.charged && isJobSkillId(view.me.charged) ? Math.max(1, jobSkillLevel(view.skills.jobLearned, view.me.charged)) : 1} aim={view.skills.aim?.heading} />
        <View pointerEvents="none" style={[styles.origin, { zIndex: TOP_DEPTH }]}>
          <Butterflies cam={flat} now={stepped(now, ART_STEP_MS)} />
        </View>
        {PLAINS[map].portals.map((portal) => {
          if (standing === null || onPortal !== portal) return null;
          const at = flat.project([portal.x, 0, portal.z]);
          const width = 1.3 * flat.k;
          return (
            <View key={`timer-${portal.to}`} style={[styles.portalTrack, { zIndex: TOP_DEPTH, left: at.x - width / 2, top: at.y + 0.42 * flat.k, width }]} testID="plains-portal-timer">
              <View style={[styles.portalFill, { width: `${Math.min(100, (100 * (now - standing)) / PORTAL_STAND_MS)}%` }]} />
            </View>
          );
        })}
      </View>
      {onPortal && tooLowFor(view.me.level, onPortal.to) ? <TooLow cam={cam} portal={onPortal} buttons={buttons} /> : null}
      <Birds width={cam.width} height={cam.height} now={stepped(now, ART_STEP_MS)} />
    </View>
  );
};

const TOO_LOW_WIDTH = 240;
type Portal = (typeof PLAINS)[PlainsMap]["portals"][number];

/** Over the portal, kept on screen and clear of the top-right buttons (Plains QA on #760). */
const portalLabelAt = (cam: PlainsCamera, portal: Portal, buttons: ButtonRow) => {
  const at = cam.project([portal.x, 0, portal.z]);
  return labelSpot({ left: at.x - LABEL_WIDTH / 2, top: at.y - 1.7 * cam.k * 0.85 - (portal.to === "garden" ? 24 : 40) }, cam, buttons);
};

/** Just under the portal's label, so it is never under the top-right buttons either (Plains QA on #761). */
const TooLow = ({ cam, portal, buttons }: { cam: PlainsCamera; portal: Portal; buttons: ButtonRow }) => {
  const label = portalLabelAt(cam, portal, buttons);
  const { left, top } = labelSpot({ left: label.left + LABEL_WIDTH / 2 - TOO_LOW_WIDTH / 2, top: label.top + LABEL_HEIGHT }, cam, buttons, TOO_LOW_WIDTH);
  return (
    <Text style={[styles.tooLow, { left, top }]} testID="plains-too-low">
      Your level is too low for this area
    </Text>
  );
};

/** How long a corpse is on screen: its knockback (when the room sent it), then the fade. */
const corpseLasts = (corpse: Extract<Effect, { kind: "corpse" }>) => (corpse.to ? (corpse.wait ?? 0) + KNOCK_MS : 0) + CORPSE_MS;

/**
 * A killed snail is knocked back like any hit, its bar at 0, and only then fades (Daniel, 5 Dec: "they'll get hit
 * and you'll see that their health is on 0 as they get knocked back, and after that finishes they fade and die").
 * The kill, EXP and drops are still the room's, at the hit.
 */
const CorpseView = ({ cam, corpse, now }: { cam: PlainsCamera; corpse: Extract<Effect, { kind: "corpse" }>; now: number }) => {
  const art = ART[corpse.monster];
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
        <MonsterArt k={cam.k} kind={corpse.monster} right={corpse.to.x < corpse.x} hit lift={0} glide={0} hp={0} ring={null} stomp={null} />
      </View>
    );
  }
  const end = corpse.to ?? corpse;
  const foot = cam.project([end.x, 0, end.z]);
  const width = art.width * cam.k;
  const height = width * art.aspect;
  return (
    <Image
      source={art.dying}
      style={{ position: "absolute", zIndex: depthOf(end.z), left: foot.x - width / 2, top: foot.y - height, width, height, opacity: 1 - (age - knocked) / CORPSE_MS }}
      testID="plains-corpse"
    />
  );
};

const ART_STEP_MS = 33;
const stepped = (now: number, ms: number) => Math.floor(now / ms) * ms;
const SETTLED = Number.MAX_SAFE_INTEGER;
const HERE = { x: 0, z: 0 };

const sameCardFighter = (a: SeenFighter | null, b: SeenFighter | null) =>
  a === b || (a !== null && b !== null && a.id === b.id && a.name === b.name && a.level === b.level && a.hp === b.hp && a.dead === b.dead && a.gear === b.gear && a.job === b.job);

/** The tapped player's card, kept to what the room shows of them now; it closes when they leave the map. */
const TappedFighter = ({ frames, id, onProfile, onClose }: { frames: Frames<FieldView>; id: string; onProfile: (memberId: Id<"worldMembers">, name: string) => void; onClose: () => void }) => {
  const fighter = useFrame(frames, (view) => view?.others.find((f) => f.id === id) ?? null, sameCardFighter);
  return fighter ? <FighterCard fighter={fighter} onProfile={onProfile} onClose={onClose} /> : null;
};

const PlainsQuestCard = ({
  frames,
  map,
  maps,
  unsavedKills,
  onClaim,
  onClose,
}: {
  frames: Frames<FieldView>;
  map: PlainsMap;
  maps: readonly PlainsMap[] | null;
  unsavedKills: KillCount["unsavedBy"];
  onClaim: (quest: QuestId) => Promise<boolean>;
  onClose: () => void;
}) => {
  const nearSign = useFrame(frames, (view) => view !== null && !view.me.dead && atSignpost(map, view.me));
  return <QuestCard intro={false} maps={maps} unsavedKills={unsavedKills} acceptIn={map} atSignpost={nearSign} onClaim={onClaim} onClose={onClose} />;
};

const MonsterArt = memo(function MonsterArt({ k, kind, right, hit, lift, glide, hp, ring, stomp, windup = null }: { k: number; kind: SeenMonster["kind"]; right: boolean; hit: boolean; lift: number; glide: number; hp: number; ring: number | null; stomp: number | null; windup?: number | null }) {
  const spec = MONSTERS[kind];
  const art = ART[kind];
  const boss = isBossKind(kind);
  const width = art.width * k;
  const height = width * art.aspect;
  const windLift = stomp !== null ? Math.sin(Math.min(1, stomp) * Math.PI * 0.85) * 0.28 * k : 0;
  const bob = (spec.gait === "glide" || spec.gait === "slither" ? glide * k : lift * (spec.gait === "hop" || spec.gait === "leap" ? 0.45 : 0.16) * k) + windLift;
  // A special move's wind-up: it crouches and shakes, faster as the move nears (Q84).
  const squash = spec.gait === "bounce" ? 0.14 * (1 - lift) : windup !== null && windup < 1 ? 0.1 * windup : 0;
  const shake = windup !== null && windup < 1 ? Math.sin(windup * 38) * 0.05 * k * windup : 0;
  const stompWidth = STOMP_RADIUS * 2 * k;
  const stompHeight = stompWidth * TILT;
  return (
    <>
      {stomp !== null ? (
        <View
          style={[
            styles.stompRing,
            {
              left: -stompWidth / 2,
              top: -stompHeight / 2,
              width: stompWidth,
              height: stompHeight,
              borderRadius: stompWidth / 2,
            },
          ]}
          testID="plains-stomp-telegraph"
        >
          <View
            style={[
              styles.stompFill,
              {
                width: stompWidth * Math.max(0.1, stomp),
                height: stompHeight * Math.max(0.1, stomp),
                borderRadius: stompWidth / 2,
              },
            ]}
          />
        </View>
      ) : null}
      {ring !== null ? (
        <>
          <View style={[styles.lockRing, { left: -width * 0.75, top: -height * 0.5 - width * 0.55, width: width * 1.5, height: width * 1.1, borderRadius: width, transform: [{ scale: ring }] }]} testID="plains-lock-ring" />
          {/* A target arrow over the level tag, bobbing with the ring, so the lock reads at a glance. */}
          <View style={[styles.lockArrow, { left: -9, top: -height - 52 - (ring - 1) * 60 }]} testID="plains-lock-arrow" />
        </>
      ) : null}
      <View style={[styles.shadow, { left: -width * 0.4, top: -width * 0.08, width: width * 0.8, height: width * 0.16, borderRadius: width, transform: [{ scale: 1 - 0.3 * lift }] }]} />
      <Image
        source={art.source}
        style={{
          position: "absolute",
          left: -width / 2 + shake,
          top: -height - bob + (height * squash) / 2,
          width,
          height,
          opacity: hit ? 0.55 : 1,
          transform: [{ scaleX: (right ? -1 : 1) * (1 + squash) }, { scaleY: 1 - squash }],
        }}
      />
      <Text style={[styles.monsterLevel, boss && styles.bossLevel, { left: boss ? -70 : -40, top: -height - 30 }]}>{boss ? `${spec.name} Lv. ${spec.level}` : `Lv. ${spec.level}`}</Text>
      <HpBar k={k} top={-height - 30 + LABEL_TO_HP_BAR} share={hpShare(hp, spec.hp)} boss={boss} />
    </>
  );
});

/** How far a snail fades while the room is quiet: still there, plainly not live. */
const STALLED_FADE = 0.55;

const MonsterView = ({ cam, monster, now, shownAt, locked, dim }: { cam: PlainsCamera; monster: SeenMonster; now: number; shownAt: number; locked: boolean; dim: number }) => {
  const spec = MONSTERS[monster.kind];
  const foot = cam.project([monster.x, 0, monster.z]);
  const tick = stepped(now, ART_STEP_MS);
  const born = Math.max(0, Math.min(1, (tick - monster.bornAt) / SPAWN_MS));
  const lift = (spec.gait === "hop" || spec.gait === "leap") && !monster.moving ? 0 : gaitLift(monster.kind, monster.id, stepped(shownAt, ART_STEP_MS));
  const glide = (spec.gait === "glide" || spec.gait === "slither") && monster.moving ? Math.abs(Math.sin(tick / (spec.gait === "slither" ? 90 : 140) + monster.id)) * 0.04 : 0;
  const stomp = monster.stompAt !== undefined && monster.stompAt !== null ? Math.max(0, Math.min(1, (tick - monster.stompAt) / STOMP_WINDUP_MS)) : null;
  const windup = monster.move && spec.move ? moveProgress(monster.move, spec.move.windupMs, spec.move.flightMs, tick).wound : null;
  return (
    <View
      pointerEvents="none"
      style={[styles.origin, { zIndex: depthOf(monster.z), opacity: born * (1 - STALLED_FADE * dim), transform: [{ translateX: foot.x }, { translateY: foot.y }] }]}
      testID={locked ? "plains-monster-locked" : "plains-monster"}
    >
      <MonsterArt k={cam.k} kind={monster.kind} right={Math.sin(monster.heading) > 0} hit={now - monster.hitAt < 160} lift={lift} glide={glide} hp={monster.hp} ring={locked ? 1 + Math.sin(tick / 160) * 0.04 : null} stomp={stomp} windup={windup} />
    </View>
  );
};

const LOOSED = bowPose({ raise: 1, draw: 1, nocked: true, sky: false });

const OPEN_SHOT_RISE = 0.76;

const shotRise = (view: FieldView, monster: number | undefined, k: number) => {
  const kind = monster === undefined ? undefined : (view.monsters.find((m) => m.id === monster)?.kind ?? view.effects.find((e): e is Extract<Effect, { kind: "corpse" }> => e.kind === "corpse" && e.of === monster)?.monster);
  return kind ? (ART[kind].width * ART[kind].aspect * k) / 2 : OPEN_SHOT_RISE * k;
};

const FlyingArrow = ({ cam, from, to, rise, age, look, size, kneel }: { cam: PlainsCamera; from: { x: number; z: number }; to: { x: number; z: number }; rise: number; age: number; look: Look | null; size: number; kneel: number }) => {
  const heading = Math.atan2(to.x - from.x, to.z - from.z);
  const side = Math.sin(heading) < -0.2 ? -1 : 1;
  const figure = figureFor(cam, { ...from, walking: false, heading, arrivesAt: 0, stridePhase: 0, strideAmp: 0 });
  const upright = look ? bodyPoint(figure, look, side * LOOSED.hand[0], LOOSED.hand[1], side * LOOSED.lean) : { x: figure.foot.x + side * LOOSED.hand[0] * figure.s, y: figure.foot.y - LOOSED.hand[1] * figure.up };
  const hip = figure.foot.y - ROLL_HIP * cam.k;
  const hand = { x: upright.x, y: hip + (upright.y - hip) * (1 - ROLL_SQUASH * kneel) + kneel * ROLL_DROP * cam.k };
  const ahead = cam.project([from.x + Math.sin(heading), 0, from.z + Math.cos(heading)]);
  const aim = Math.hypot(ahead.x - figure.foot.x, ahead.y - figure.foot.y) || 1;
  const reach = bowTipReach(cam.k, size);
  const start = { x: hand.x + side * LOOSED.lunge * cam.k + ((ahead.x - figure.foot.x) / aim) * reach, y: hand.y + ((ahead.y - figure.foot.y) / aim) * reach };
  const away = Math.cos(heading) < 0;
  return (
    <View pointerEvents="none" style={[styles.origin, { zIndex: away ? depthOf(from.z) - 1 : depthOf(Math.max(from.z, to.z)) + 1 }]}>
      <ArrowShot cam={cam} start={start} to={to} rise={rise} age={age} />
    </View>
  );
};

type FighterArtProps = { cam: PlainsCamera; fighter: SeenFighter; look: Look; now: number; name: string | null; rank?: number; aim?: number };

const artClock = (fighter: SeenFighter, now: number) => {
  const swinging = fighter.swingAt !== null && now < fighter.swingAt + swingMs(fighter.job);
  const casting = fighter.cast !== null && fighter.cast !== undefined && now < fighter.cast.at + Math.max(HEAVY_MS, castLasts(fighter.cast.skill));
  const charging = fighter.charging !== null && fighter.charging !== undefined;
  const walled = fighter.wallUntil !== undefined && now < fighter.wallUntil;
  const travelling = fighter.portalSince !== null;
  return fighter.dead || fighter.walking || swinging || casting || charging || walled || travelling || now < fighter.guardUntil ? now : SETTLED;
};

const sameFighterArt = (a: FighterArtProps, b: FighterArtProps) =>
  a.cam === b.cam &&
  a.look === b.look &&
  a.now === b.now &&
  a.name === b.name &&
  a.fighter.heading === b.fighter.heading &&
  a.fighter.walking === b.fighter.walking &&
  a.fighter.dead === b.fighter.dead &&
  a.fighter.hp === b.fighter.hp &&
  a.fighter.level === b.fighter.level &&
  a.fighter.swingAt === b.fighter.swingAt &&
  a.fighter.guardUntil === b.fighter.guardUntil &&
  a.fighter.charging === b.fighter.charging &&
  a.fighter.charged === b.fighter.charged &&
  a.fighter.chargedRank === b.fighter.chargedRank &&
  a.fighter.wallUntil === b.fighter.wallUntil &&
  a.rank === b.rank &&
  a.aim === b.aim &&
  a.fighter.portalSince === b.fighter.portalSince &&
  a.fighter.gear === b.fighter.gear &&
  a.fighter.job === b.fighter.job &&
  a.fighter.cast?.at === b.fighter.cast?.at &&
  a.fighter.cast?.skill === b.fighter.cast?.skill &&
  a.fighter.cast?.heading === b.fighter.cast?.heading &&
  a.fighter.cast?.moveMs === b.fighter.cast?.moveMs;

const FighterView = ({ cam, fighter, look, now, name, rank, aim }: FighterArtProps) => {
  const foot = cam.project([fighter.x, 0, fighter.z]);
  return (
    <View pointerEvents="none" style={[styles.origin, { zIndex: depthOf(fighter.z), transform: [{ translateX: foot.x }, { translateY: foot.y }] }]} testID={name ? "plains-other" : "plains-me"}>
      <FighterArt cam={cam} fighter={fighter} look={look} now={artClock(fighter, now)} name={name} rank={rank} aim={aim} />
    </View>
  );
};

const FighterArt = memo(function FighterArt({ cam, fighter, look: plainLook, now, name, rank: myRank, aim }: FighterArtProps) {
  const rank = myRank ?? fighter.chargedRank ?? 1;
  const gear = gearSeen(fighter.gear);
  const { look, capColour } = gearedLook(plainLook, gear);
  const [deadAt, setDeadAt] = useState<number | null>(null);
  const [anchor, setAnchor] = useState<{ swingAt: number; side: number; aim: number | null } | null>(null);
  if (fighter.dead && deadAt === null) setDeadAt(now);
  if (!fighter.dead && deadAt !== null) setDeadAt(null);
  const stride = { stridePhase: fighter.walking ? now / 1000 : 0, strideAmp: fighter.walking ? 1 : 0 };
  const pose = { ...HERE, walking: fighter.walking, heading: fighter.heading, arrivesAt: 0 };
  const figure = figureFor(cam, { ...pose, ...stride });
  const fall = deadAt === null ? 0 : Math.min(1, (now - deadAt) / FALL_MS);
  const pierce = fighter.cast && fighter.cast.skill === "pierce" && now >= fighter.cast.at && now < fighter.cast.at + PIERCE_MS ? fighter.cast : null;
  const motion = fighter.dead || pierce ? null : motionOf(fighter, now);
  const swinging = motion?.kind === "swing" ? motion : null;
  const bow = motion?.kind === "bow" ? motion.bow : null;
  const swingAt = swinging ? swinging.at : null;
  const hitShare = swinging ? swinging.hitShare : HIT_SHARE;
  const side = Math.sin(pierce ? pierce.heading : fighter.heading) < -0.2 ? -1 : 1;
  const swing = swinging ? Math.min(1, (now - swinging.at) / swinging.ms) : null;
  const hurt = now < fighter.guardUntil && Math.floor(now / 100) % 2 === 0;
  const aimNow = sweepAim(cam, { ...HERE, heading: fighter.heading });
  const anchored = anchor !== null && anchor.swingAt === swingAt ? anchor : null;
  const swingAim = anchored ? anchored.aim : aimNow;
  const swingSide = anchored ? anchored.side : side;
  const sweeping = swing !== null && swingAim !== null;
  const posed = pierce ? thrustPose(now - pierce.at, AT_REST) : motion?.kind === "pose" ? motion.pose : bow ? bowPose(bow) : swordPose(swing, hitShare);
  const held = sweeping ? { ...posed, lunge: 0 } : posed;
  const bladeAngle = sweeping ? sweepAngle(swing, swingAim, swingSide, hitShare) : side * held.angle;
  const towardCamera = Math.cos(fighter.heading) >= 0;
  const doing: Doing = fighter.dead ? null : { kind: "hold", hand: side > 0 ? 1 : -1, at: [side * held.hand[0], held.hand[1]], front: towardCamera, lean: side * held.lean };
  const lunge = side * held.lunge * cam.k;
  const hand = bodyPoint(figure, look, side * held.hand[0], held.hand[1], side * held.lean);
  if (swingAt !== null && anchor?.swingAt !== swingAt) setAnchor({ swingAt, side, aim: aimNow });
  const swoosh = fighter.dead || !anchor || anchor.swingAt !== swingAt ? null : anchor.aim === null ? swooshOf(swing, anchor.side, hitShare) : sweepSwooshOf(swing, anchor.aim, anchor.side, hitShare);
  const pivot = anchor ? swooshPivot(cam, look, { ...HERE, side: anchor.side }, fighter.heading) : null;
  const weapon = weaponLook(gear.sword);
  const sword = fighter.dead ? null : weapon.kind === "sword" ? <Sword cam={cam} hand={hand} angle={bladeAngle} look={weapon} /> : weapon.kind === "bow" ? <Bow cam={cam} hand={hand} angle={bowAngle(cam, fighter.heading, side, bow)} look={weapon} draw={bow?.draw ?? 0} nocked={bow?.nocked ?? false} /> : <Weapon cam={cam} hand={hand} angle={bladeAngle} kind={weapon.kind} look={weapon} />;
  const charging = fighter.charging !== undefined && fighter.charging !== null && !fighter.dead ? fighter.charging : null;
  const charged: CastSkill = fighter.charged ?? "pierce";
  const chargeFull = isJobSkillId(charged) ? (jobSkillRow(charged).fullMs ?? PIERCE_CHARGE_MS) : PIERCE_CHARGE_MS;
  const heldFor = charging === null ? 0 : now - charging;
  const walled = fighter.wallUntil !== undefined && now < fighter.wallUntil && !fighter.dead;
  const portal = fighter.portalSince !== null && !fighter.dead ? fighter.portalSince : null;
  const previewHeading = aim ?? fighter.heading;
  const roll = motion?.kind === "bow" ? (motion.roll ?? null) : null;
  const drop = (swinging?.stomp ? stompDrop(now - swinging.at, swinging.hitShare * swinging.ms, swinging.ms) : roll ? roll.tuck * ROLL_DROP : 0) * cam.k;
  const stomp = swinging?.stomp ? { age: now - swinging.at, hitMs: swinging.hitShare * swinging.ms } : null;
  const squash = stomp ? stompSquash(stomp.age, stomp.hitMs) : 0;
  const body = roll ? [{ translateY: -ROLL_HIP * cam.k }, { rotate: `${-side * 360 * roll.spin}deg` }, { scaleY: 1 - ROLL_SQUASH * roll.tuck }, { translateY: ROLL_HIP * cam.k }] : squash > 0 ? [{ scaleX: 1 + STOMP_WIDEN * squash }, { scaleY: 1 - STOMP_SQUASH * squash }] : NO_TRANSFORM;
  const hpLeft = name ? fighterHpShare(fighter) : null;
  const rush = !fighter.dead && fighter.cast?.skill === "rush" && now < fighter.cast.at + castLasts("rush") ? (now - fighter.cast.at) / castLasts("rush") : null;
  return (
    <View pointerEvents="none" style={[styles.origin, { opacity: (hurt ? 0.6 : 1) * (1 - fall * 0.6), transformOrigin: "0px 0px", transform: [{ rotate: `${fall * 90 * side}deg` }] }]}>
      {portal !== null ? <PortalAura cam={cam} since={portal} now={now} /> : null}
      {charging !== null && charged === "groupheal" ? <HealCharge cam={cam} at={HERE} radius={healCircle(rank, heldFor).radius} full={heldFor >= chargeFull} now={now} /> : null}
      {charging !== null && charged === "cleave" ? <CleaveCharge cam={cam} at={HERE} heading={previewHeading} reach={cleaveArea(rank, heldFor).reach} /> : null}
      {charging !== null ? <ChargeGlow cam={cam} at={HERE} since={charging} now={now} fullMs={chargeFull} /> : null}
      {!name && charging !== null && charged === "pierce" ? <PierceAim cam={cam} at={HERE} heading={previewHeading} since={charging} now={now} /> : null}
      {!name && charging !== null && charged === "twinstab" ? <PierceAim cam={cam} at={HERE} heading={previewHeading} since={charging} now={now} fullMs={chargeFull} distance={jobDistance("twinstab", rank)} /> : null}
      {walled ? <IronWallGlow cam={cam} at={HERE} now={now} /> : null}
      {rush !== null ? <RushAura cam={cam} share={rush} now={now} side={side} /> : null}
      {stomp ? <StompDust cam={cam} at={HERE} age={stomp.age - stomp.hitMs} front={false} /> : null}
      <View pointerEvents="none" style={[styles.origin, { transform: [{ translateX: lunge }, { translateY: drop }] }]}>
        <View pointerEvents="none" style={[styles.origin, { transform: body }]}>
          {towardCamera ? null : sword}
          {doing !== null && SPLIT_HOLD ? <HoldAvatar figure={figure} pose={pose} look={look} stride={stride} doing={doing} capColour={capColour} /> : <Avatar figure={figure} pose={pose} look={look} t={0} seed={1} stride={stride} doing={doing} capColour={capColour} />}
          {towardCamera ? sword : null}
        </View>
        {name || fighter.job ? (
          <View style={[styles.fighterTag, { left: figure.foot.x - 60, top: figure.foot.y - 1.9 * cam.k }]}>
            {fighter.job ? <JobBadge job={fighter.job} size={14} /> : null}
            <Text style={styles.fighterName} numberOfLines={1}>
              {name ?? fighter.name}
            </Text>
          </View>
        ) : null}
        {hpLeft !== null ? (
          <HpBar k={cam.k} x={figure.foot.x} top={figure.foot.y - 1.9 * cam.k + LABEL_TO_HP_BAR} share={hpLeft} testID="plains-fighter-hp" />
        ) : null}
      </View>
      {stomp ? <StompDust cam={cam} at={HERE} age={stomp.age - stomp.hitMs} front /> : null}
      {portal !== null ? <PortalRing cam={cam} since={portal} now={now} /> : null}
      {swoosh && pivot && anchor ? <Swoosh cam={cam} hand={pivot} from={swoosh.from} to={swoosh.to} fade={swoosh.fade} big={swinging?.big ?? false} /> : null}
    </View>
  );
}, sameFighterArt);

type SwordPose = Pose;

const HIT_SHARE = HIT_AT_MS / SWING_MS;
const ROLL_HIP = 0.5;
const NO_TRANSFORM: never[] = [];
const ROLL_DROP = 0.2;
const ROLL_SQUASH = 0.3;
const STOMP_SQUASH = 0.14;
const STOMP_WIDEN = 0.08;

const screenAim = (cam: PlainsCamera, heading: number) => {
  const from = cam.project([0, 0, 0]);
  const to = cam.project([Math.sin(heading), 0, Math.cos(heading)]);
  return (Math.atan2(to.x - from.x, -(to.y - from.y)) * 180) / Math.PI;
};

const bowAngle = (cam: PlainsCamera, heading: number, side: number, bow: BowDraw | null) => {
  const rest = side > 0 ? -12 : 192;
  if (!bow) return rest;
  const target = (bow.sky ? side * 45 : screenAim(cam, heading)) - 90;
  return rest + (nearest(target, rest) - rest) * bow.raise;
};

const SPLIT_HOLD = Platform.OS !== "android";
const STILL_HOLD: Extract<Doing, { kind: "hold" }> = { kind: "hold", hand: 1, at: [AT_REST.hand[0], AT_REST.hand[1]], front: true, lean: 0 };

type AvatarInputs = Parameters<typeof avatarLayers>[0];

const HoldAvatar = ({ figure, pose, look, stride, doing, capColour }: Pick<AvatarInputs, "figure" | "pose" | "look" | "stride" | "capColour"> & { doing: Extract<Doing, { kind: "hold" }> }) => {
  const still = { figure, pose, look, t: 0, seed: 1, stride, capColour };
  const shift = leanShift(figure, look, doing.lean);
  // One build for the upright body's three layers, one for the arms: walking redraws both, swinging on the spot only the arms.
  const body = useAvatarLayers({ ...still, doing: STILL_HOLD });
  const arms = useAvatarLayers({ ...still, doing });
  return (
    <>
      <View pointerEvents="none" style={[styles.origin, bodyLean(shift)]}>
        {body.behind}
      </View>
      {arms.backArm}
      <View pointerEvents="none" style={[styles.origin, bodyLean(shift)]}>
        {body.torso}
      </View>
      {arms.frontArm}
      <View pointerEvents="none" style={[styles.origin, headLean(shift)]}>
        {body.head}
      </View>
      {arms.overArm}
    </>
  );
};
const RAISED: SwordPose = { hand: [0.62, 1.08], angle: -70, lean: -0.14, lunge: -0.06 };
const CHOPPED: SwordPose = { hand: [0.56, 0.3], angle: 150, lean: 0.2, lunge: 0.2 };


const blend = mixPose;

const easeInOut = (k: number) => k * k * (3 - 2 * k);

const swordPose = (swing: number | null, hitShare: number): SwordPose => {
  if (swing === null) return AT_REST;
  const raiseShare = hitShare * 0.7;
  if (swing < raiseShare) return blend(AT_REST, RAISED, easeInOut(swing / raiseShare));
  if (swing < hitShare) {
    const k = (swing - raiseShare) / (hitShare - raiseShare);
    return blend(RAISED, CHOPPED, k * k);
  }
  const back = Math.min(1, (swing - hitShare) / ((1 - hitShare) * 0.75));
  return blend(CHOPPED, AT_REST, easeInOut(back));
};

const SWOOSH_POINTS = 32;
const SWOOSH_WIDTH = 0.12;
const SWOOSH_FADE = 0.3;
const BLADE = 0.74;
const GRIP = 0.16;

const swooshOf = (swing: number | null, side: number, hitShare: number) => {
  if (swing === null) return null;
  const startShare = hitShare * 0.7;
  if (swing < startShare || swing > hitShare + SWOOSH_FADE) return null;
  const to = swing < hitShare ? swordPose(swing, hitShare).angle : CHOPPED.angle;
  const fade = swing <= hitShare ? 1 : 1 - (swing - hitShare) / SWOOSH_FADE;
  return { from: side * RAISED.angle, to: side * to, fade };
};

const SWEEP = 75;
const SIDEWAYS_SHARE = 0.35;

const sweepAim = (cam: PlainsCamera, fighter: { x: number; z: number; heading: number }) => {
  const from = cam.project([fighter.x, 0, fighter.z]);
  const to = cam.project([fighter.x + Math.sin(fighter.heading), 0, fighter.z + Math.cos(fighter.heading)]);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length === 0 || Math.abs(dy) < SIDEWAYS_SHARE * length) return null;
  return (Math.atan2(dx, -dy) * 180) / Math.PI;
};

const nearest = (angle: number, to: number) => angle + 360 * Math.round((to - angle) / 360);

const sweepEnds = (aim: number, side: number) => {
  const rest = side * AT_REST.angle;
  const start = nearest(aim - SWEEP * side, rest);
  const end = start + 2 * SWEEP * side;
  return { rest, start, end, back: nearest(rest, end) };
};

const sweepAngle = (swing: number, aim: number, side: number, hitShare: number) => {
  const { rest, start, end, back } = sweepEnds(aim, side);
  const raiseShare = hitShare * 0.7;
  if (swing < raiseShare) return rest + (start - rest) * easeInOut(swing / raiseShare);
  if (swing < hitShare) {
    const k = (swing - raiseShare) / (hitShare - raiseShare);
    return start + (end - start) * k * k;
  }
  return end + (back - end) * easeInOut(Math.min(1, (swing - hitShare) / ((1 - hitShare) * 0.75)));
};

const sweepSwooshOf = (swing: number | null, aim: number, side: number, hitShare: number) => {
  if (swing === null) return null;
  const startShare = hitShare * 0.7;
  if (swing < startShare || swing > hitShare + SWOOSH_FADE) return null;
  const { start, end } = sweepEnds(aim, side);
  const fade = swing <= hitShare ? 1 : 1 - (swing - hitShare) / SWOOSH_FADE;
  return { from: start, to: swing < hitShare ? sweepAngle(swing, aim, side, hitShare) : end, fade };
};

const swooshPivot = (cam: PlainsCamera, look: Look, at: { x: number; z: number; side: number }, heading: number) => {
  const still = figureFor(cam, { x: at.x, z: at.z, walking: false, heading, arrivesAt: 0, stridePhase: 0, strideAmp: 0 });
  const mid = blend(RAISED, CHOPPED, 0.5);
  const lunged = { ...still, foot: { ...still.foot, x: still.foot.x + at.side * mid.lunge * cam.k } };
  return bodyPoint(lunged, look, at.side * mid.hand[0], mid.hand[1], at.side * mid.lean);
};

const taper = (share: number) => Math.pow(Math.sin(Math.PI * Math.min(1, share * 1.05)), 0.7) * (0.3 + 0.7 * share);

const HEAVY_REACH_SCALE = 1.55;
const HEAVY_THICK_SCALE = 1.8;

const SwooshSegment = memo(function SwooshSegment({ left, top, width, height, colour, opacity, turn }: { left: number; top: number; width: number; height: number; colour: string; opacity: number; turn: number }) {
  return <View style={{ position: "absolute", left, top, width, height, backgroundColor: colour, opacity, transform: [{ rotate: `${turn}rad` }] }} />;
});

const SWOOSH_SHARES = Array.from({ length: SWOOSH_POINTS }, (_, n) => n / SWOOSH_POINTS);

const Swoosh = ({ cam, hand, from, to, fade, big }: { cam: PlainsCamera; hand: { x: number; y: number }; from: number; to: number; fade: number; big: boolean }) => {
  const reach = (BLADE + GRIP / 2) * cam.k * (big ? HEAVY_REACH_SCALE : 1);
  const point = (share: number) => {
    const angle = ((from + (to - from) * share) * Math.PI) / 180;
    return { x: hand.x + Math.sin(angle) * reach, y: hand.y - Math.cos(angle) * reach };
  };
  return (
    <View pointerEvents="none" style={[styles.origin, { opacity: fade }]} testID={big ? "plains-swoosh-heavy" : "plains-swoosh"}>
      {SWOOSH_SHARES.map((share) => {
        const a = point(share);
        const b = point(share + 1 / SWOOSH_POINTS);
        const length = Math.hypot(b.x - a.x, b.y - a.y) + 1.5;
        const thick = Math.max(1, SWOOSH_WIDTH * cam.k * taper(share) * (big ? HEAVY_THICK_SCALE : 1));
        return (
          <SwooshSegment
            key={share}
            left={(a.x + b.x) / 2 - length / 2}
            top={(a.y + b.y) / 2 - thick / 2}
            width={length}
            height={thick}
            colour={big ? colours.heavyTrail : colours.trail}
            opacity={0.9 * (0.3 + 0.7 * share)}
            turn={Math.atan2(b.y - a.y, b.x - a.x)}
          />
        );
      })}
    </View>
  );
};

const SwordArt = memo(function SwordArt({ k, look }: { k: number; look: WeaponLook }) {
  const long = BLADE * k * look.size;
  const width = 0.07 * k * look.size;
  return (
    <>
      <View style={{ width, height: long - 0.05 * k, backgroundColor: look.main, borderColor: garden.ink, borderWidth: 1.2, borderTopLeftRadius: 0.04 * k, borderTopRightRadius: 0.04 * k }} />
      <View style={{ width: 0.24 * k * look.size, height: 0.05 * k, backgroundColor: look.guard, borderColor: garden.ink, borderWidth: 1, borderRadius: 2 }} />
      <View style={{ width: 0.05 * k, height: GRIP * k, backgroundColor: colours.grip }} />
    </>
  );
});

const Sword = ({ cam, hand, angle, look }: { cam: PlainsCamera; hand: { x: number; y: number }; angle: number; look: WeaponLook }) => {
  const k = cam.k;
  const blade = BLADE * k * look.size;
  const grip = GRIP * k;
  return (
    <View
      style={{
        position: "absolute",
        left: hand.x - 0.05 * k,
        top: hand.y - blade - grip / 2,
        width: 0.1 * k,
        height: blade + grip,
        transformOrigin: `${0.05 * k}px ${blade + grip / 2}px`,
        transform: [{ rotate: `${angle}deg` }],
        alignItems: "center",
      }}
    >
      <SwordArt k={k} look={look} />
    </View>
  );
};

const Effects = ({ cam, view, bagAt }: { cam: PlainsCamera; view: FieldView; bagAt: { x: number; y: number } }) => {
  const { now, effects, me } = view;
  const head = cam.project([me.x, 1.55, me.z]);
  let labels = 0;
  let gains = 0;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {effects.map((e) => {
        const age = now - e.at;
        if (e.kind === "corpse" || e.kind === "banner" || e.kind === "trail") return null;
        if (e.kind === "stomp") {
          if (age < 0 || age > STOMP_FX_MS) return null;
          const share = age / STOMP_FX_MS;
          const at = cam.project([e.x, 0, e.z]);
          const w = e.radius * 2 * cam.k * (0.6 + 0.55 * share);
          const h = w * TILT;
          return <View key={e.id} style={[styles.stompWave, { left: at.x - w / 2, top: at.y - h / 2, width: w, height: h, borderRadius: w / 2, opacity: 1 - share }]} testID="plains-stomp-wave" />;
        }
        if (e.kind === "shot") return e.shot === "arrow" || age < 0 || age > SHOT_MS ? null : <ClawShot key={e.id} cam={cam} to={e.to} rise={shotRise(view, e.monster, cam.k)} age={age} crossed={(e.nth ?? 0) % 2 === 1} />;
        if (e.kind === "zone") return age < 0 || age > zoneLasts(e.skill, e.lasts) || e.skill === "cleave" ? null : <ZoneFx key={e.id} cam={cam} skill={e.skill} at={e} heading={e.heading} size={e.size} lasts={e.lasts} age={age} />;
        if (e.kind === "levelup") {
          const who = e.fighter === me.id ? me : view.others.find((f) => f.id === e.fighter);
          if (!who || age < 0 || age > LEVEL_UP_MS) return null;
          return <LevelUpBurst key={e.id} cam={cam} at={who} level={e.level} age={age} />;
        }
        if (e.kind === "claimReward") {
          if (age < 0 || age > CLAIM_REWARD_MS) return null;
          const rise = (age / CLAIM_REWARD_MS) * 38;
          const fade = Math.min(1, 2.5 * (1 - age / CLAIM_REWARD_MS));
          return (
            <View key={e.id} pointerEvents="none" style={[styles.claimReward, { left: head.x - 100, top: head.y - 46 - rise, opacity: fade }]} testID="plains-claim-reward">
              <View style={styles.claimCoinsRow}>
                <GoldCoin size={18} />
                <Text style={styles.claimCoins}>{`+${e.coins} coins`}</Text>
              </View>
              <Text style={styles.claimExp}>{`+${e.exp} EXP`}</Text>
            </View>
          );
        }
        if (e.kind === "exp") {
          if (age > EXP_FEED_MS) return null;
          const row = gains++;
          const over = cam.project([e.x, 1.2, e.z]);
          const fade = Math.min(1, 3 * (1 - age / EXP_FEED_MS));
          return [
            <Text key={`${e.id}-over`} style={[styles.expOver, { left: over.x - 50, top: over.y - 20 - (age / EXP_FEED_MS) * 26, opacity: fade }]} testID="plains-exp-over">
              {`+${e.amount} EXP`}
            </Text>,
            <Text key={e.id} style={[styles.expGain, { right: 18, top: cam.height * 0.42 - row * 18 - (age / EXP_FEED_MS) * 10, opacity: Math.min(1, 3 * (1 - age / EXP_FEED_MS)) }]} testID="plains-exp-gain">
              {`+${e.amount} EXP`}
            </Text>,
          ];
        }
        if (e.kind === "heal") {
          const who = e.fighter === me.id ? me : view.others.find((f) => f.id === e.fighter);
          if (!who || age > DAMAGE_MS) return null;
          const at = cam.project([who.x, 1.7, who.z]);
          return (
            <View key={e.id} pointerEvents="none" style={StyleSheet.absoluteFill}>
              <DrinkAura cam={cam} at={who} age={age} potion={e.potion} />
              <Text style={[styles.heal, { left: at.x - 40, top: at.y - 30 - (age / DAMAGE_MS) * 30, opacity: 1 - age / DAMAGE_MS }]} testID="plains-heal">
                {`+${e.amount}`}
              </Text>
            </View>
          );
        }
        if (e.kind === "damage") {
          if (age < 0 || age > DAMAGE_MS) return null;
          const at = cam.project([e.x, 1.1, e.z]);
          const rise = at.y - 30 - (age / DAMAGE_MS) * 30;
          if (e.crit) {
            return (
              <View key={e.id} pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: 1 - age / DAMAGE_MS }]} testID="plains-crit">
                <CritSpark x={at.x} y={rise + 4} size={0.9 * cam.k * (1 + 0.3 * Math.max(0, 1 - age / 200))} />
                <Text style={[styles.damage, styles.damageCrit, { left: at.x - 50, top: rise - 8 }]}>{e.text}</Text>
              </View>
            );
          }
          return (
            <Text key={e.id} style={[styles.damage, e.mine ? styles.damageMine : null, { left: at.x - 40, top: rise, opacity: 1 - age / DAMAGE_MS }]}>
              {e.text}
            </Text>
          );
        }
        if (e.kind === "label") {
          if (age > LABEL_MS) return null;
          const row = labels++;
          return (
            <Text key={e.id} style={[styles.floatLabel, e.tone === "gold" ? styles.gold : null, { left: head.x - 100, top: head.y - 24 - row * 18 - (age / LABEL_MS) * 16, opacity: Math.min(1, 2 * (1 - age / LABEL_MS)) }]}>
              {e.text}
            </Text>
          );
        }
        if (e.kind === "drop") {
          const to = e.to === me.id ? me : view.others.find((f) => f.id === e.to);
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
              <View key={`${e.id}-fly`} style={{ position: "absolute", left: x - size / 2, top: y - size / 2, transform: [{ scale: flying ? 1 : 1 - 0.7 * p }] }} testID="plains-gear-drop">
                <GearThumb item={e.item} size={size} />
              </View>
            ) : null,
            age < LABEL_MS ? (
              <Text key={e.id} style={[styles.floatLabel, styles.gold, { left: over.x - 100, top: over.y - 42 - (age / LABEL_MS) * 16, opacity: Math.min(1, 2 * (1 - age / LABEL_MS)) }]} testID="plains-gear-label">
                {`+1 ${GEAR[e.item].name}`}
              </Text>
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
        return <Image key={e.id} source={SPOIL_ART[e.item]} style={{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size * SPOIL_ASPECT, transform: [{ scale }, { rotate: `${age / 3}deg` }] }} testID="plains-spoil" />;
      })}
    </View>
  );
};

type Box = { left: number; top: number; width: number; height: number };

/** Whether you or a monster (feet, middle or head) is under a box of the HUD, which then fades so they show through. */
/** You and the snails, as points on screen (feet, middle, head), for fading what's over them. */
const fieldPoints = (cam: PlainsCamera, view: FieldView) => [view.me, ...view.monsters].flatMap((thing) => [0, 0.8, 1.5].map((y) => cam.project([thing.x, y, thing.z])));

/** An overlay's opacity: faded over you or a snail, clear from a tile and a half away, gradual between (Daniel, 4 Dec). */
const overlayFade = (cam: PlainsCamera, view: FieldView, box: Box) => fadeFor(fieldPoints(cam, view), box, OVERLAY_NEAR * cam.k);

const MINIMAP_STEP_MS = 100;
const sameMinimapFrame = everyMs(MINIMAP_STEP_MS);

const Minimap = ({ frames, stage, bottomClear, ...rest }: { frames: Frames<FieldView>; stage: Stage; bottomClear: number; map: PlainsMap; size: number; top: number; left: number; onPress: () => void }) => {
  const view = useFrame(frames, (frame) => frame, sameMinimapFrame);
  const cam = camFor(stage, view, bottomClear);
  return cam && view ? <MinimapArt cam={cam} view={view} {...rest} /> : null;
};

const MinimapArt = ({ map, cam, view, size, top, left, onPress }: { map: PlainsMap; cam: PlainsCamera; view: FieldView; size: number; top: number; left: number; onPress: () => void }) => {
  const widthUnits = MAP_ART.maxX - MAP_ART.minX;
  const depthUnits = MAP_ART.maxZ - MAP_ART.minZ;
  const k = size / widthUnits;
  const artWidth = size;
  const artHeight = depthUnits * k * TILT;
  const { me } = view;
  const dot = (x: number, z: number) => ({ left: (x - MAP_ART.minX) * k, top: (z - MAP_ART.minZ) * k * TILT });
  const sight = { width: cam.width / cam.k, depth: cam.height / (cam.k * TILT) };
  const sightAt = dot(cam.focus.x - sight.width / 2, cam.focus.z - sight.depth / 2);
  const opacity = useEased(overlayFade(cam, view, { left, top, width: artWidth, height: artHeight + MINIMAP_LABEL }));
  return (
    <AnimatedPressable style={[styles.minimapRow, { top, left, opacity }]} accessibilityRole="button" accessibilityLabel="World map" onPress={onPress} testID="plains-minimap">
      <View style={[styles.minimap, { width: artWidth, height: artHeight, borderRadius: 12 }]}>
        <Image source={FIELD_ART[map]} style={{ position: "absolute", left: 0, top: 0, width: artWidth, height: artHeight }} />
        <View style={[styles.minimapView, { left: sightAt.left, top: sightAt.top, width: sight.width * k, height: sight.depth * k * TILT }]} />
        {PLAINS[map].portals.map((p) => {
          const at = dot(p.x, p.z);
          return <View key={p.to} style={[styles.dotPortal, { left: at.left - 4.5, top: at.top - 4.5 }]} testID={`plains-minimap-portal-${p.to}`} />;
        })}
        {view.monsters.map((m) => {
          const at = dot(m.x, m.z);
          return isBossKind(m.kind) ? <View key={m.id} style={[styles.dotBoss, { left: at.left - 5, top: at.top - 5 }]} /> : <View key={m.id} style={[styles.dotMonster, { left: at.left - 3, top: at.top - 3 }]} />;
        })}
        {view.others.map((f) => {
          const at = dot(f.x, f.z);
          return <View key={f.id} style={[styles.dotOther, { left: at.left - 4, top: at.top - 4 }]} />;
        })}
        {(() => {
          const at = dot(me.x, me.z);
          return <View style={[styles.dotMe, { left: at.left - 5, top: at.top - 5 }]} testID="plains-minimap-me" />;
        })()}
      </View>
      <Text style={styles.small}>{PLAINS[map].title}</Text>
    </AnimatedPressable>
  );
};

const STOMP_FX_MS = 400;
const textShadow = { textShadowColor: colours.textShadow, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 };

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: "hidden", backgroundColor: garden.lawn },
  stickRing: { position: "absolute", width: STICK_RADIUS * 2, height: STICK_RADIUS * 2, borderRadius: STICK_RADIUS, backgroundColor: colours.well, borderWidth: 1.5, borderColor: colours.ring },
  stickKnob: { position: "absolute", width: 40, height: 40, borderRadius: 20, backgroundColor: colours.knob },
  topRight: { position: "absolute", flexDirection: "row", gap: 8 },
  settingsCard: { alignItems: "stretch", minWidth: 300 },
  settingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16, minHeight: 44 },
  cardButtonQuiet: { backgroundColor: hud.card, borderWidth: 1.5, borderColor: hud.primary },
  cardButtonQuietText: { color: hud.primary, fontSize: 15, fontWeight: "700" },
  cardLink: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  lockRing: { position: "absolute", borderWidth: 3.5, borderColor: colours.lock },
  lockArrow: { position: "absolute", width: 0, height: 0, borderLeftWidth: 9, borderRightWidth: 9, borderTopWidth: 12, borderLeftColor: "transparent", borderRightColor: "transparent", borderTopColor: colours.lock },
  roundButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: colours.glass, borderWidth: 1.5, borderColor: colours.ring, alignItems: "center", justifyContent: "center" },
  bars: { position: "absolute", left: "50%", marginLeft: -140, width: 280, gap: 4 },
  barText: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  barLevel: { flexDirection: "row", alignItems: "center", gap: 4 },
  small: { color: hud.card, fontSize: 11, fontWeight: "800", ...textShadow },
  hpTrack: { height: 8, borderRadius: 4, backgroundColor: colours.track, overflow: "hidden" },
  hpFill: { height: "100%", backgroundColor: colours.hp },
  expTrack: { height: 4, borderRadius: 2, backgroundColor: colours.track, overflow: "hidden" },
  expFill: { height: "100%", backgroundColor: colours.exp },
  bagBox: { position: "absolute" },
  bag: { height: 28, paddingHorizontal: 8, borderRadius: 14, backgroundColor: colours.glass, flexDirection: "row", alignItems: "center", gap: 4 },
  bagCount: { color: hud.card, fontSize: 11, fontWeight: "800" },
  potions: { position: "absolute", gap: 8 },
  potionRing: { width: POTION_RING_SIZE, height: POTION_RING_SIZE, borderRadius: POTION_RING_SIZE / 2, borderWidth: 1.5, borderColor: colours.ring, backgroundColor: colours.well, alignItems: "center", justifyContent: "center" },
  dimmed: { opacity: 0.45 },
  potionWait: { borderColor: colours.well },
  potionResting: { opacity: COOLING_ICON_OPACITY },
  potionCount: { position: "absolute", right: -6, bottom: -4, minWidth: 18, paddingHorizontal: 3, borderRadius: 9, overflow: "hidden", backgroundColor: colours.pill, color: hud.card, fontSize: 11, fontWeight: "800", textAlign: "center" },
  drinkRing: { position: "absolute", borderWidth: 3 },
  drinkSpark: { position: "absolute" },
  heal: { position: "absolute", width: 80, textAlign: "center", color: colours.heal, fontSize: 20, fontWeight: "900", textShadowColor: colours.damageShadow, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  hiddenWhileEditing: { opacity: 0 },
  skillBox: { position: "absolute", width: SKILL_BOX_SIZE, height: SKILL_BOX_SIZE, alignItems: "center", justifyContent: "center" },
  // A filled ring's key sits in a pill outside its top-left edge, readable at 1x (Plains QA on #762).
  skillKeyCorner: { position: "absolute", left: -7, top: -7, minWidth: 18, paddingHorizontal: 3, borderRadius: 9, overflow: "hidden", backgroundColor: colours.pill, fontSize: 11, textAlign: "center", opacity: 1 },
  badge: { position: "absolute", top: -4, right: -4, minWidth: 18, paddingHorizontal: 4, borderRadius: 9, overflow: "hidden", backgroundColor: colours.hp, color: hud.card, fontSize: 11, fontWeight: "900", textAlign: "center" },
  skillRing: { width: SKILL_RING_SIZE, height: SKILL_RING_SIZE, borderRadius: SKILL_RING_SIZE / 2, borderWidth: 1.5, borderColor: colours.ring, backgroundColor: colours.well, alignItems: "center", justifyContent: "center" },
  skillRingCooling: { borderColor: colours.well },
  skillRingHeld: { borderColor: hud.accent, borderWidth: 2.5 },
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
  portalLevel: { marginTop: 2, color: colours.exp },
  tooLow: { position: "absolute", width: TOO_LOW_WIDTH, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, overflow: "hidden", backgroundColor: colours.tooLow, color: hud.card, fontSize: 11, fontWeight: "800", textAlign: "center" },
  signPost: { position: "absolute", backgroundColor: colours.signPost, borderWidth: 1.2, borderColor: garden.ink, borderRadius: 2 },
  signBoard: { position: "absolute", backgroundColor: colours.signBoard, borderWidth: 1.5, borderColor: garden.ink, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  signText: { color: garden.ink, fontWeight: "800" },
  portalText: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, overflow: "hidden", backgroundColor: colours.pill, color: hud.card, fontSize: 11, fontWeight: "700" },
  shadow: { position: "absolute", backgroundColor: garden.shadow },
  fighterTag: { position: "absolute", width: 120, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3 },
  fighterName: { color: garden.ink, fontSize: 11, fontWeight: "800" },
  monsterLevel: { position: "absolute", width: 80, textAlign: "center", color: garden.ink, fontSize: 10, fontWeight: "800" },
  bossLevel: { width: 140, fontSize: 11 },
  stompRing: { position: "absolute", borderWidth: 2.5, borderColor: colours.stompRing, backgroundColor: colours.stompFill, alignItems: "center", justifyContent: "center" },
  stompFill: { backgroundColor: colours.stompFill },
  stompWave: { position: "absolute", borderWidth: 4, borderColor: colours.stompRing },
  bossBanner: { position: "absolute", alignSelf: "center", backgroundColor: colours.bossBannerBg, borderWidth: 1.5, borderColor: colours.bossBannerRim, borderRadius: 16, paddingHorizontal: 18, paddingVertical: 8 },
  bossBannerText: { color: colours.exp, fontSize: 14, fontWeight: "900", ...textShadow },
  damage: { position: "absolute", width: 80, textAlign: "center", color: hud.card, fontSize: 22, fontWeight: "900", textShadowColor: colours.damageShadow, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  damageMine: { color: colours.hurt },
  damageCrit: { width: 100, fontSize: 32, color: colours.crit },
  claimReward: { position: "absolute", width: 200, alignItems: "center", gap: 2 },
  claimCoinsRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 },
  claimCoins: { color: colours.markGold, fontSize: 20, fontWeight: "900", textShadowColor: colours.damageShadow, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  claimExp: { color: colours.exp, fontSize: 19, fontWeight: "900", textShadowColor: colours.damageShadow, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  floatLabel: { position: "absolute", width: 200, textAlign: "center", color: hud.card, fontSize: 11, fontWeight: "800", ...textShadow },
  expOver: { position: "absolute", width: 100, textAlign: "center", color: colours.exp, fontSize: 15, fontWeight: "900", ...textShadow },
  chat: { position: "absolute" },
  expGain: { position: "absolute", width: 120, textAlign: "right", color: colours.exp, fontSize: 13, fontWeight: "800", ...textShadow },
  gold: { color: colours.exp, fontSize: 14 },
  minimapRow: { position: "absolute", alignItems: "flex-start", gap: 4 },
  minimap: { overflow: "hidden", borderWidth: 2, borderColor: colours.rim, backgroundColor: garden.lawn },
  minimapView: { position: "absolute", borderWidth: 1, borderColor: colours.ring, borderRadius: 2 },
  dotPortal: { position: "absolute", width: 9, height: 9, borderRadius: 5, backgroundColor: colours.portal, borderWidth: 1.5, borderColor: garden.ink },
  dotMonster: { position: "absolute", width: 6, height: 6, borderRadius: 3, backgroundColor: colours.hp },
  dotBoss: { position: "absolute", width: 10, height: 10, borderRadius: 5, backgroundColor: colours.hp, borderWidth: 2, borderColor: colours.bossDot },
  dotOther: { position: "absolute", width: 8, height: 8, borderRadius: 4, backgroundColor: hud.card, borderWidth: 1.5, borderColor: garden.ink },
  dotMe: { position: "absolute", width: 10, height: 10, borderRadius: 5, backgroundColor: colours.exp, borderWidth: 1.5, borderColor: garden.ink },
});

