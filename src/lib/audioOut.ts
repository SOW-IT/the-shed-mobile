import { requireOptionalNativeModule } from "expo";
import { Asset } from "expo-asset";
import { Platform } from "react-native";

/**
 * Where the app's sound comes out: expo-audio on a phone, the Web Audio API
 * in a browser. Web Audio rather than expo-audio's web player because a
 * browser's <audio> leaves a gap each time a track loops and can't set its
 * volume on an iPhone; a decoded buffer loops to the sample and plays
 * through a gain.
 *
 * On a phone the audio session mixes with whatever is already playing
 * (music, a podcast; a call is never interrupted) and keeps to the silent
 * switch: on iOS, `playsInSilentMode: false` is the ambient category, so the
 * mute switch silences the app. A phone on a build from before the audio
 * module gets no sound, and nothing breaks.
 */

/** A track looping until it's stopped. `position`: how far into the track it is, in seconds. */
export type LoopVoice = { setVolume: (gain: number) => void; pause: () => void; resume: () => void; stop: () => void; position: () => number };

export type TrackVoice = { play: (from: number) => void; pause: () => void; stop: () => void; position: () => number };

type AudioOut = {
  available: boolean;
  /** Starts `source` looping at `gain`, `from` seconds in, or null if it can't. */
  startLoop: (source: number, gain: number, from?: number) => Promise<LoopVoice | null>;
  loadTrack: (source: number, gain: number) => Promise<TrackVoice | null>;
  /** Plays `source` once at `gain`, saying whether it did. */
  playOnce: (source: number, gain: number) => Promise<boolean>;
  /** Gets `source` ready to play once, so its first play isn't late. */
  preload: (source: number) => void;
  /** Lets go of every sound `playOnce` kept ready: they're made again when next played. */
  releaseOnce: () => void;
  /** The app went to the background (false) or came back (true). */
  setActive: (active: boolean) => void;
};

// ---------------------------------------------------------------- phone

type ExpoAudio = typeof import("expo-audio"); // native-guarded: a type only, nothing loads
type Player = ReturnType<ExpoAudio["createAudioPlayer"]>;

const nativeOut = (): AudioOut => {
  const available = requireOptionalNativeModule("ExpoAudio") !== null;
  let audio: Promise<ExpoAudio | null> | null = null;
  // The audio module with its session set up, once. A setup that fails gives null and is forgotten, so the next sound tries again.
  const load = () =>
    (audio ??= available
      ? import("expo-audio") // native-guarded: only once ExpoAudio is known to be there
          .then(async (module) => {
            await module.setAudioModeAsync({ playsInSilentMode: false, interruptionMode: "mixWithOthers", shouldPlayInBackground: false, allowsRecording: false });
            return module;
          })
          .catch(() => {
            audio = null;
            return null;
          })
      : Promise.resolve(null));
  const effects = new Map<number, Player>();
  /** How many times the effects were let go: a play or preload that waited across one is left out. */
  let releases = 0;
  const loops = new Set<{ player: Player; playing: boolean }>();
  let active = true;
  return {
    available,
    startLoop: async (source, gain, from = 0) => {
      const module = await load();
      if (!module) return null;
      try {
        const player = module.createAudioPlayer(source);
        player.loop = true;
        player.volume = gain;
        // A seek that fails leaves it at the beginning, which is only a loss of place.
        if (from > 0) await player.seekTo(from).catch(() => undefined);
        const loop = { player, playing: true };
        loops.add(loop);
        if (active) player.play();
        return {
          setVolume: (value) => {
            player.volume = value;
          },
          pause: () => {
            loop.playing = false;
            player.pause();
          },
          resume: () => {
            loop.playing = true;
            if (active) player.play();
          },
          stop: () => {
            loops.delete(loop);
            player.pause();
            player.remove();
          },
          position: () => player.currentTime,
        };
      } catch {
        return null;
      }
    },
    loadTrack: async (source, gain) => {
      const module = await load();
      if (!module) return null;
      try {
        const player = module.createAudioPlayer(source);
        player.volume = gain;
        let wanted = 0;
        let seekingTo: number | null = null;
        return {
          play: (from) => {
            const turn = ++wanted;
            seekingTo = from;
            const start = () => {
              if (turn !== wanted) return;
              seekingTo = null;
              player.play();
            };
            void player.seekTo(from, 0, 0).then(start, start);
          },
          pause: () => {
            wanted += 1;
            player.pause();
          },
          stop: () => {
            wanted += 1;
            player.pause();
            player.remove();
          },
          position: () => seekingTo ?? player.currentTime,
        };
      } catch {
        return null;
      }
    },
    playOnce: async (source, gain) => {
      const since = releases;
      const module = await load();
      // Let go while the module loaded (the World closed): left out, so no player is made after the release.
      if (!module || !active || since !== releases) return false;
      try {
        let player = effects.get(source);
        if (!player) {
          player = module.createAudioPlayer(source);
          effects.set(source, player);
        } else if (player.currentTime > 0) {
          // A new player starts at its beginning; one played before goes back there (and stops what it was playing).
          await player.seekTo(0);
        }
        player.volume = gain;
        player.play();
        return true;
      } catch {
        // A sound that can't play is left out; the app goes on without it.
        return false;
      }
    },
    preload: (source) => {
      const since = releases;
      void load().then((module) => {
        if (!module || since !== releases || effects.has(source)) return;
        try {
          effects.set(source, module.createAudioPlayer(source));
        } catch {
          // Made when it's first played instead.
        }
      });
    },
    releaseOnce: () => {
      releases += 1;
      for (const player of effects.values()) player.remove();
      effects.clear();
    },
    setActive: (now) => {
      active = now;
      for (const loop of loops) {
        if (!loop.playing) continue;
        if (now) loop.player.play();
        else loop.player.pause();
      }
    },
  };
};

// ---------------------------------------------------------------- browser

const webOut = (): AudioOut => {
  const available = typeof window !== "undefined" && typeof window.AudioContext === "function";
  let context: AudioContext | null = null;
  let active = true;
  // Made by the first sound asked for, not before: a page that never plays one has no context.
  const ctx = () => {
    if (context) return context;
    context = new window.AudioContext();
    // Made while the page is hidden: it waits, like one suspended then, until the page is seen again.
    if (!active) void context.suspend().catch(() => undefined);
    return context;
  };
  // A browser lets a page make sound only after a tap or key press on it: a context starts suspended,
  // and the next such press resumes it. Music asked for before then starts there.
  const unlock = () => {
    if (active && context) void context.resume().catch(() => undefined);
  };
  if (available) for (const kind of ["pointerdown", "keydown", "touchend"] as const) window.addEventListener(kind, unlock, { capture: true, passive: true });
  const decode = (source: number) =>
    fetch(Asset.fromModule(source).uri)
      .then((reply) => (reply.ok ? reply.arrayBuffer() : Promise.reject(new Error(`${reply.status}`))))
      .then((bytes) => ctx().decodeAudioData(bytes))
      .catch(() => null);
  // Effects are short and played again and again, so each is decoded once and kept. A track is
  // decoded for its voice only (a minute of music is about 20 MB decoded), and let go when it stops.
  const effects = new Map<number, Promise<AudioBuffer | null>>();
  /** Each effect's voice still sounding, stopped when it plays again. */
  const sounding = new Map<number, AudioBufferSourceNode>();
  /** How many times the effects were let go: a play that waited across one is left out. */
  let released = 0;
  const effect = (source: number) => {
    let found = effects.get(source);
    if (!found) {
      found = decode(source).then((data) => {
        if (!data) effects.delete(source); // try again next time
        return data;
      });
      effects.set(source, found);
    }
    return found;
  };
  const play = (data: AudioBuffer, gain: number, loop: boolean, offset = 0) => {
    const audio = ctx();
    const node = audio.createBufferSource();
    node.buffer = data;
    node.loop = loop;
    const level = audio.createGain();
    level.gain.value = gain;
    node.connect(level).connect(audio.destination);
    node.start(0, offset);
    return { node, level, audio, startedAt: audio.currentTime - offset };
  };
  return {
    available,
    startLoop: async (source, gain, from = 0) => {
      if (!available) return null;
      let data: AudioBuffer | null = await decode(source);
      if (!data) return null;
      let now: ReturnType<typeof play> | null = play(data, gain, true, from % data.duration);
      let volume = gain;
      // Where in the track a paused loop stopped, so it carries on from there.
      let place = 0;
      const halt = () => {
        if (!now) return;
        now.node.stop();
        now.node.disconnect();
        now.level.disconnect();
        now = null;
      };
      return {
        setVolume: (value) => {
          volume = value;
          now?.level.gain.setTargetAtTime(value, now.audio.currentTime, 0.02);
        },
        pause: () => {
          if (!now || !data) return;
          place = (now.audio.currentTime - now.startedAt) % data.duration;
          halt();
        },
        resume: () => {
          if (!now && data) now = play(data, volume, true, place);
        },
        stop: () => {
          halt();
          data = null;
        },
        position: () => (now && data ? (now.audio.currentTime - now.startedAt) % data.duration : place),
      };
    },
    loadTrack: async (source, gain) => {
      if (!available) return null;
      ctx();
      unlock();
      let data: AudioBuffer | null = await decode(source);
      if (!data) return null;
      let now: ReturnType<typeof play> | null = null;
      let place = 0;
      const latency = (audio: AudioContext) => audio.outputLatency || audio.baseLatency || 0;
      const position = () => (now ? now.audio.currentTime - now.startedAt - latency(now.audio) : place);
      const halt = () => {
        if (!now) return;
        place = position();
        now.node.stop();
        now.node.disconnect();
        now.level.disconnect();
        now = null;
      };
      return {
        play: (from) => {
          halt();
          if (data) now = play(data, gain, false, from);
        },
        pause: halt,
        stop: () => {
          halt();
          data = null;
        },
        position,
      };
    },
    playOnce: async (source, gain) => {
      if (!available || !active) return false;
      const since = released;
      const data = await effect(source);
      if (!data || since !== released || ctx().state !== "running") return false;
      // As on the phone, where each sound has one player: playing it again stops the one still sounding.
      try {
        sounding.get(source)?.stop();
      } catch {
        // Already ended.
      }
      const { node } = play(data, gain, false);
      sounding.set(source, node);
      node.onended = () => {
        if (sounding.get(source) === node) sounding.delete(source);
      };
      return true;
    },
    preload: (source) => {
      if (available) void effect(source);
    },
    releaseOnce: () => {
      released += 1;
      effects.clear();
      sounding.forEach((node) => node.stop());
      sounding.clear();
    },
    setActive: (now) => {
      active = now;
      if (!context) return;
      // Coming back resumes only a context a press had already let play: the browser holds the rest until the next press.
      if (now) void context.resume().catch(() => undefined);
      else void context.suspend().catch(() => undefined);
    },
  };
};

export const audioOut: AudioOut = Platform.OS === "web" ? webOut() : nativeOut();
