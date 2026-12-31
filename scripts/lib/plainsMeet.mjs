// How a web check's Warrior gets a monster to attack: strike it, then stand by it. A monster hurt by someone who has
// left still shows its lost HP but chases nobody, and never attacks: with a check's runs sharing one room, the second
// waited by a hare the first had struck until its time was up (plains-terraces-monsters, #1141's CI). So only this
// run's own strike counts, and it wears off, as a chase can be lost.

/** Strikes from this near. */
const STRIKE_FROM = 1;
/** Once struck it comes to the Warrior; further off than this, the Warrior goes to it, as a stray kite can't leave its string. */
const STAY_WITHIN = 2.5;
/** An attack comes 5 to 8 s after the last at most. With none by now, it has lost the chase: strike again. */
const STRUCK_FOR_MS = 10_000;

/**
 * What to do next about the monsters of one kind, from `me`: `{ act: "walk" | "strike" | "wait", near }`, or null with
 * none about. `struck` is this run's last strike that landed, `{ id, at }`, or null.
 */
export const nextOnMeet = ({ me, monsters, now }, kind, struck) => {
  const off = (m) => Math.hypot(m.x - me.x, m.z - me.z);
  const mine = (m) => m.id === struck?.id && now - struck.at < STRUCK_FOR_MS;
  const lapsed = (m) => m.id === struck?.id && !mine(m);
  const near = monsters.filter((m) => m.kind === kind).sort((a, b) => Number(mine(b)) - Number(mine(a)) || Number(lapsed(a)) - Number(lapsed(b)) || off(a) - off(b))[0];
  if (!near) return null;
  if (off(near) > (mine(near) ? STAY_WITHIN : STRIKE_FROM)) return { act: "walk", near };
  return { act: mine(near) ? "wait" : "strike", near };
};
