import type { TrackVoice } from "../audioOut";

const LOAD_WAIT_MS = 4000;
const START_WAIT_MS = 1500;
const STALL_MS = 1000;
const SNAP_SECONDS = 0.06;
const PULL = 0.25;
const READ_MS = 100;
const MOVED = 0.001;
const START_JUMP_SECONDS = 1.5;

type Stage = "idle" | "lead" | "starting" | "heard" | "silent";

export type SongPlayer = {
  begin: (from: number, now: number) => void;
  tick: (now: number) => number;
  at: (now: number) => number;
  silent: () => boolean;
  pause: (now: number) => void;
  stop: () => void;
};

export const createSongPlayer = (load: () => Promise<TrackVoice | null>): SongPlayer => {
  let voice: TrackVoice | null | undefined;
  let stopped = false;
  let stage: Stage = "idle";
  let wall = 0;
  let song = 0;
  let since = 0;
  let asked = false;
  let reading = 0;
  let readAt = 0;

  load().then(
    (loaded) => {
      if (stopped) loaded?.stop();
      else voice = loaded;
    },
    () => {
      voice = null;
    }
  );

  const at = (now: number) => (stage === "idle" || stage === "starting" ? song : song + (now - wall) / 1000);

  const goSilent = (now: number) => {
    voice?.pause();
    song = at(now);
    wall = now;
    stage = "silent";
  };

  const start = (now: number) => {
    if (!asked) {
      if (voice === null || (voice === undefined && now - since > LOAD_WAIT_MS)) return goSilent(now);
      if (voice === undefined) return;
      voice.play(song);
      asked = true;
      since = now;
      return;
    }
    const heard = voice?.position() ?? song;
    if (heard > song + MOVED && heard < song + START_JUMP_SECONDS) {
      song = heard;
      reading = heard;
      wall = now;
      since = now;
      readAt = now;
      stage = "heard";
    } else if (now - since > START_WAIT_MS) goSilent(now);
  };

  const follow = (now: number) => {
    if (now - readAt < READ_MS) return;
    readAt = now;
    const heard = voice?.position() ?? reading;
    if (heard === reading) {
      if (now - since > STALL_MS) goSilent(now);
      return;
    }
    const expected = at(now);
    const off = heard - expected;
    song = Math.abs(off) > SNAP_SECONDS ? heard : expected + off * PULL;
    wall = now;
    since = now;
    reading = heard;
  };

  return {
    begin: (from, now) => {
      voice?.pause();
      song = from;
      wall = now;
      since = now;
      asked = false;
      stage = from < 0 ? "lead" : "starting";
    },
    tick: (now) => {
      if (stage === "lead" && at(now) >= 0) {
        song = 0;
        since = now;
        stage = "starting";
      }
      if (stage === "starting") start(now);
      else if (stage === "heard") follow(now);
      return at(now);
    },
    at,
    silent: () => stage === "silent",
    pause: (now) => {
      song = at(now);
      stage = "idle";
      voice?.pause();
    },
    stop: () => {
      stopped = true;
      stage = "idle";
      voice?.stop();
      voice = null;
    },
  };
};
