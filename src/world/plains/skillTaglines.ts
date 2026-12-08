import type { CastSkill, Job } from "../../../shared/plainsJobs";

export const SKILL_TAGLINES: Record<CastSkill, string> = {
  heavy: "A big swing across the whole arc.",
  dash: "Burst forward the way you go.",
  pierce: "Hold, then lunge through.",
  twinclaw: "Two quick claw swipes.",
  tripleclaw: "Three claws on one monster.",
  fireball: "Burns a monster and those near it.",
  blink: "Vanish and reappear nearby.",
  warp: "Blink and leave a wormhole behind.",
  novastep: "Blink, and burst where you land.",
  sanctuary: "Lay a circle that keeps healing.",
  guardianlight: "A heal and a shield at once.",
  groupheal: "Hold to grow a healing circle.",
  doubleshot: "Two arrows, one after another.",
  rollshot: "Roll back and loose an arrow.",
  arrowrain: "Hold to aim a rain of arrows.",
  twinstab: "Lunge in and stab twice.",
  dodge: "Sidestep. Nothing touches you.",
  fanofknives: "Knives all around you.",
  cleave: "Hold to widen a great swing.",
  rush: "Rush in and knock them back.",
  ironwall: "Brace and take less damage.",
  arcanebeam: "A burning beam straight ahead.",
  galearrow: "Hold to aim, loose the gale.",
  rage: "Faster, tougher, unstoppable.",
  shadowveil: "Vanish from every monster.",
};

export const BASIC_TAGLINES: Record<Job, string> = {
  mage: "An arcane claw from range.",
  archer: "An arrow from range.",
  rogue: "A fast stab that can crit.",
  warrior: "A wide greatsword arc.",
};
