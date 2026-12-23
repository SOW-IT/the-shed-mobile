import { useLatest } from "@/components/games/GameFrame";
import { between, canZoom, draggedBy, FIT, isFit, leanTo, lookAhead, openOn, pinned, zoomStep, zoomTo, type View as Look } from "@/lib/golf/golfView";
import { spacing } from "@/theme";
import { useEffect, useMemo, useRef, useState } from "react";
import { PanResponder, Platform, StyleSheet, View, type GestureResponderEvent } from "react-native";
import type { Hole } from "../../../shared/golf/physics";
import type { Vec3 } from "../camera";
import { GolfButton } from "./GolfButton";
import { orbitCamera, shownThrough, type Room } from "./golfCamera";

type Size = { width: number; height: number };
type Pt = { x: number; y: number };

const GLIDE_MS = 260;
const COAST_MS = 115;
const COAST_FROM = 0.12;
const STILL_MS = 60;
const FOLLOW = 9;
const KEY_TURN = 15;
const KEY_TILT = 6;

const fingersOf = ({ nativeEvent }: GestureResponderEvent) => {
  const [a, b] = [...nativeEvent.touches].sort((p, q) => Number(p.identifier) - Number(q.identifier));
  return { spread: Math.max(1, Math.hypot(b.pageX - a.pageX, b.pageY - a.pageY)), mid: { x: (a.pageX + b.pageX) / 2, y: (a.pageY + b.pageY) / 2 } };
};

export const useGolfView = ({ hole, ball, size, top, bottom, on, aiming, onPull, onLetGo, onCancel }: {
  hole: Hole;
  ball: Vec3;
  size: Size;
  top: number;
  bottom: number;
  on: boolean;
  aiming: boolean;
  onPull: (dx: number, dy: number) => void;
  onLetGo: (dx: number, dy: number) => void;
  onCancel: () => void;
}) => {
  const [view, setView] = useState<Look>(FIT);
  const handling = useRef(false);
  const gliding = useRef(0);
  const due = useRef<{ act: () => void; frame: number } | null>(null);
  const room = useMemo((): Room => ({ width: size.width, height: size.height, top, bottom }), [size, top, bottom]);
  const { turn, tilt } = view;
  const drawn = useMemo(() => (room.width > 0 ? orbitCamera(hole, room, turn, tilt) : null), [hole, room, turn, tilt]);
  const cam = useMemo(() => drawn && shownThrough(drawn, view), [drawn, view]);
  const latest = useLatest({ on, aiming, view, size, cam, ball, onPull, onLetGo, onCancel });

  const settle = () => {
    if (!due.current) return;
    const { act, frame } = due.current;
    cancelAnimationFrame(frame);
    due.current = null;
    act();
  };
  const drop = () => {
    if (due.current) cancelAnimationFrame(due.current.frame);
    due.current = null;
  };
  const settling = useLatest(settle);
  const later = (act: () => void) => {
    due.current = { act, frame: due.current?.frame ?? requestAnimationFrame(() => settling.current()) };
  };

  useEffect(
    () => () => {
      cancelAnimationFrame(gliding.current);
      if (due.current) cancelAnimationFrame(due.current.frame);
    },
    []
  );

  const ballIn = (look: Look) => orbitCamera(hole, room, look.turn, look.tilt).project(ball);
  const place = (next: Look, to: Pt) => setView(pinned(next, ballIn(next), to));

  const hold = (on: boolean) => {
    if (on) cancelAnimationFrame(gliding.current);
    handling.current = on;
  };

  const coast = (from: Look, to: Pt, vx: number, vy: number, began: number) => {
    cancelAnimationFrame(gliding.current);
    const step = (time: number) => {
      const age = Math.max(0, time - began);
      const gone = COAST_MS * (1 - Math.exp(-age / COAST_MS));
      placing.current.place(draggedBy(from, vx * gone, vy * gone), to);
      if (age < COAST_MS * 5) gliding.current = requestAnimationFrame(step);
    };
    gliding.current = requestAnimationFrame(step);
  };
  const placing = useLatest({ place, hold, later, settle, drop, coast });

  const glide = (to: Look, around?: Pt) => {
    cancelAnimationFrame(gliding.current);
    const from = view;
    const began = performance.now();
    const step = (time: number) => {
      const share = Math.min(1, Math.max(0, (time - began) / GLIDE_MS));
      const now = between(from, to, 1 - (1 - share) ** 3);
      setView(around ? pinned(now, ballIn(now), around) : now);
      if (share < 1) gliding.current = requestAnimationFrame(step);
    };
    gliding.current = requestAnimationFrame(step);
  };

  const [responder] = useState(() => {
    let pinch: (ReturnType<typeof fingersOf> & { from: Look }) | null = null;
    let look: { from: Look; to: Pt } | null = null;
    let pinched = false;
    let movedAt = 0;
    const isOn = () => latest.current.on;
    const stopPull = () => {
      placing.current.drop();
      if (latest.current.aiming) latest.current.onCancel();
    };
    const done = () => {
      placing.current.hold(false);
      if (latest.current.aiming) latest.current.onCancel();
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: isOn,
      onMoveShouldSetPanResponder: isOn,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const { aiming: pulls, view: from, cam: seen, ball: around } = latest.current;
        placing.current.hold(true);
        look = pulls || !seen ? null : { from, to: seen.project(around) };
        pinch = null;
        pinched = false;
      },
      onPanResponderStart: ({ nativeEvent }) => {
        if (pinched || nativeEvent.touches.length < 2) return;
        pinched = true;
        stopPull();
      },
      onPanResponderMove: (event, { dx, dy }) => {
        const now = latest.current;
        if (event.nativeEvent.touches.length > 1) {
          const fingers = fingersOf(event);
          if (!pinched) stopPull();
          pinched = true;
          pinch ??= { ...fingers, from: now.view };
          const { from, spread, mid } = pinch;
          placing.current.later(() => setView(zoomTo(from, (from.zoom * fingers.spread) / spread, mid, fingers.mid, now.size)));
          return;
        }
        pinch = null;
        if (pinched) return;
        movedAt = performance.now();
        if (look) {
          const { from, to } = look;
          placing.current.later(() => placing.current.place(draggedBy(from, dx, dy), to));
        } else if (now.aiming) placing.current.later(() => latest.current.onPull(dx, dy));
      },
      onPanResponderRelease: (_, { dx, dy, vx, vy }) => {
        placing.current.settle();
        if (pinched || look) {
          done();
          if (look && !pinched && performance.now() - movedAt < STILL_MS && Math.hypot(vx, vy) > COAST_FROM) placing.current.coast(draggedBy(look.from, dx, dy), look.to, vx, vy, performance.now());
          return;
        }
        placing.current.hold(false);
        if (latest.current.aiming) latest.current.onLetGo(dx, dy);
      },
      onPanResponderTerminate: () => {
        placing.current.hold(false);
        stopPull();
      },
    });
  });

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const onWheel = (event: WheelEvent) => {
      if (!latest.current.on || !(event.target instanceof Element) || !event.target.closest('[data-testid="golf-touch"]')) return;
      event.preventDefault();
      const at = { x: event.clientX, y: event.clientY };
      setView((from) => zoomTo(from, from.zoom * Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.002)), at, at, latest.current.size));
    };
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => window.removeEventListener("wheel", onWheel);
  }, [latest]);

  const middle = { x: size.width / 2, y: size.height / 2 };
  const zoomBy = (closer: boolean) => {
    const next = zoomStep(view, closer, middle, size);
    glide(lookAhead(next, ballIn(next), size));
  };
  const leanBy = (turns: number, tilts: number) => {
    const next = leanTo(view, view.turn + turns, view.tilt + tilts);
    glide(next, cam?.project(ball));
  };
  const byKey: Record<string, () => void> = {
    "+": () => zoomBy(true),
    "=": () => zoomBy(true),
    "-": () => zoomBy(false),
    q: () => leanBy(KEY_TURN, 0),
    e: () => leanBy(-KEY_TURN, 0),
    r: () => leanBy(0, KEY_TILT),
    f: () => leanBy(0, -KEY_TILT),
  };

  return {
    cam,
    touch: responder.panHandlers,
    openAt: (start: { hole: Hole; ball: Vec3 } | null) => {
      cancelAnimationFrame(gliding.current);
      setView(start && room.width > 0 ? openOn(orbitCamera(start.hole, room, FIT.turn, FIT.tilt).project(start.ball), size) : FIT);
    },
    settle,
    follow: (dt: number) => {
      if (!drawn || handling.current) return;
      setView((now) => {
        if (now.turn !== turn || now.tilt !== tilt) return now;
        const wanted = lookAhead(now, drawn.project(ball), size);
        return Math.hypot(wanted.x - now.x, wanted.y - now.y) < 0.5 ? wanted : between(now, wanted, 1 - Math.exp(-dt * FOLLOW));
      });
    },
    keys: (key: string): boolean => {
      const act = byKey[key.toLowerCase()];
      act?.();
      return act !== undefined;
    },
    buttons: (
      <>
        <View style={[styles.buttons, { top }]} pointerEvents="box-none">
          <GolfButton icon="add" label="Zoom in" onPress={() => zoomBy(true)} disabled={!canZoom(view, true)} testID="golf-zoom-in" />
          <GolfButton icon="remove" label="Zoom out" onPress={() => zoomBy(false)} disabled={!canZoom(view, false)} testID="golf-zoom-out" />
          {isFit(view) ? (
            <GolfButton icon="locate" label="Go to the ball" onPress={() => glide(openOn(ballIn(view), size, view))} testID="golf-to-ball" />
          ) : (
            <GolfButton icon="contract" label="See the whole hole" onPress={() => glide(FIT)} testID="golf-reset-view" />
          )}
        </View>
      </>
    ),
  };
};

const styles = StyleSheet.create({
  buttons: { position: "absolute", right: spacing.md, gap: spacing.sm },
});
