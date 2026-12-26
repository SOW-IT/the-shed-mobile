// The beam (BEAM in shared/plainsUltimates.ts): 8 s, 4.5 long, 0.6 each side, from 0.2 behind the Mage.
export const BEAM_MS = 8000;
const REACH = 4.5;
const HALF_WIDTH = 0.6;
// Held: in the beam's lane for this long (more than a tick, 250 ms), as the phone drew it.
const HELD_MS = 400;
export const WINDOW_MS = 150;
const WALK_PER_SECOND = 1;

/** Whether `m` stands in the beam cast from `me` along its heading (facing x = sin, z = cos, as the room's). */
const inLane = (me, m) => {
  const dir = { x: Math.sin(me.heading), z: Math.cos(me.heading) };
  const dx = m.x - me.x;
  const dz = m.z - me.z;
  const along = dx * dir.x + dz * dir.z;
  return along >= -0.2 && along <= REACH && Math.abs(dx * dir.z - dz * dir.x) <= HALF_WIDTH;
};

/**
 * From the frames taped over the beam: each monster the beam held, the most it came nearer the Mage over any
 * WINDOW_MS, and how far off it was drawn when first held and at the end.
 */
export const judgeBeam = (tape, castAt) => {
  const byMonster = new Map();
  for (const frame of tape)
    for (const m of frame.monsters) {
      const away = Math.hypot(m.x - frame.me.x, m.z - frame.me.z);
      const lane = frame.now <= castAt + BEAM_MS && inLane(frame.me, m);
      byMonster.set(m.id, [...(byMonster.get(m.id) ?? []), { now: frame.now, away, lane }]);
    }
  const held = [];
  for (const [id, frames] of byMonster) {
    let since = null;
    let reached = null;
    let first = null;
    let worst = 0;
    for (const [n, frame] of frames.entries()) {
      if (frame.lane && since === null) reached = frame;
      since = frame.lane ? (since ?? frame.now) : frame.now > castAt + BEAM_MS ? since : null;
      if (since === null || frame.now - since < HELD_MS) continue;
      // From where the beam reached it: by HELD_MS later it may have pushed it most of its way (3.02 to 3.11, #1039's CI).
      first ??= reached;
      const later = frames.slice(n + 1).find((next) => next.now >= frame.now + WINDOW_MS);
      if (later) {
        const walkedWhileNotDrawn = ((later.now - frame.now - WINDOW_MS) / 1000) * WALK_PER_SECOND;
        worst = Math.max(worst, frame.away - later.away - walkedWhileNotDrawn);
      }
    }
    if (first) held.push({ id, worst, from: first.away, to: frames.at(-1).away });
  }
  return held;
};
