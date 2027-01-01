#!/usr/bin/env node
import { creature as picture, drawPictures } from "./lib/drawPictures.mjs";

const INK = "#1f2d38";
const MOSS = "#5f9e6b";
const CORAL = "#ef8f73";
const GOLD = "#f2c75c";

const plain = (body) => `<g stroke="none">${body}</g>`;

const STONE = "#79a39f";
const STONE_LIGHT = "#a5c8bf";
const STONE_DARK = "#557d82";

const idol = ({ eyes, glow, crown, cracks, beaten }) => {
  const back = `<path d="M44 112 q-18 -30 6 -54 q10 20 24 28 q-2 -36 28 -52 q2 26 26 26 q24 0 26 -26 q30 16 28 52 q14 -8 24 -28 q24 24 6 54 Z" fill="${crown}"/><path d="M62 92 q2 -14 -4 -22 M102 66 q-2 -14 2 -22 M154 66 q2 -14 -2 -22 M194 92 q-2 -14 4 -22" fill="none" stroke-width="4"/>`;
  const body = `<path d="M52 238 q-20 -66 18 -104 q58 -26 116 0 q38 38 18 104 Z" fill="${STONE}"/>${plain(`<path d="M172 134 q36 34 24 100 h-28 q18 -50 4 -100 Z" fill="${STONE_DARK}" opacity="0.62"/><path d="M76 144 q-22 32 -15 84 h15 q-8 -42 0 -84 Z" fill="${STONE_LIGHT}" opacity="0.72"/>`)}<path d="M92 236 q-4 -42 36 -44 q40 2 36 44 Z" fill="#cfe3d6"/><path d="M128 230 q-18 -4 -16 -18 q4 -12 16 -10 q11 3 8 12 q-4 8 -11 4" fill="none" stroke="#5e918f" stroke-width="5"/>`;
  const head = `<path d="M66 116 q0 -62 62 -62 q62 0 62 62 q0 50 -62 56 q-62 -6 -62 -56 Z" fill="${STONE_LIGHT}"/>${plain(`<path d="M168 72 q24 22 18 60 q-10 28 -46 38 q38 -40 28 -98 Z" fill="${STONE}" opacity="0.7"/>`)}<path d="M128 58 v22 M104 64 q4 10 0 18 M152 64 q-4 10 0 18" fill="none" stroke-width="4"/>`;
  const eye = (x) => (beaten ? `<path d="M${x - 14} 104 l28 18 M${x + 14} 104 l-28 18" stroke-width="7"/>` : eyes === "shut" ? `<path d="M${x - 17} 110 q17 14 34 0" fill="none" stroke-width="7"/>` : `<ellipse cx="${x}" cy="112" rx="19" ry="${eyes === "wide" ? 17 : 13}" fill="${INK}"/><ellipse cx="${x}" cy="112" rx="${eyes === "wide" ? 12 : 10}" ry="${eyes === "wide" ? 11 : 8}" fill="${glow}" stroke="none"/><ellipse cx="${x - 3}" cy="108" rx="3.5" ry="3" fill="#fffef4" stroke="none"/>`);
  const mouth = beaten || eyes === "shut" ? `<path d="M106 144 h44" stroke-width="6"/>` : `<path d="M100 138 h56 l-7 18 h-42 Z" fill="${INK}"/><path d="M112 139 v9 M128 139 v9 M144 139 v9" stroke="#e8f3ea" stroke-width="7"/>`;
  const brows = eyes === "wide" && !beaten ? `<path d="M80 86 l34 13 M176 86 l-34 13" stroke-width="8"/>` : "";
  const barnacles = `<circle cx="78" cy="196" r="8" fill="#dbe7da" stroke-width="3"/><circle cx="92" cy="184" r="6" fill="#dbe7da" stroke-width="3"/><circle cx="182" cy="204" r="8" fill="#dbe7da" stroke-width="3"/>${plain(`<circle cx="78" cy="196" r="3" fill="${INK}"/><circle cx="92" cy="184" r="2.2" fill="${INK}"/><circle cx="182" cy="204" r="3" fill="${INK}"/><path d="M52 172 q12 -22 28 -18 q-6 16 -28 18 Z M176 160 q20 -2 28 20 q-22 -2 -28 -20 Z" fill="${MOSS}"/>`)}`;
  const split = cracks ? `<path d="M60 206 l18 -12 l-6 -16 l20 -10 M196 186 l-20 -8 l8 -16 l-16 -10 M118 60 l10 14 l-8 12" fill="none" stroke="${glow}" stroke-width="6"/>` : "";
  return `${back}${body}${head}${eye(101)}${eye(155)}${mouth}${brows}${barnacles}${split}`;
};

const ARMS = {
  slam: { tint: "#c9795f", light: "#e8a184" },
  sweep: { tint: "#4f9fb5", light: "#8fd0dc" },
  fire: { tint: "#c9504a", light: "#ef8a5e" },
  frost: { tint: "#7fb4e0", light: "#cdeafc" },
  mend: { tint: "#5fae70", light: "#a8dfa6" },
  call: { tint: "#9a7cc4", light: "#cbb4ea" },
};

const fingers = (light, spots) => spots.map(([x, y, turn, long]) => `<rect x="${x - 13}" y="${y - long}" width="26" height="${long + 14}" rx="13" fill="${light}" transform="rotate(${turn} ${x} ${y})"/>`).join("");
const openHand = (light) => `${fingers(light, [[88, 88, -22, 54], [114, 78, -7, 64], [142, 78, 7, 62], [167, 88, 20, 50]])}<path d="M78 84 q50 -20 100 0 q8 38 -20 60 h-58 q-30 -22 -22 -60 Z" fill="${light}"/>${fingers(light, [[78, 124, -62, 38]])}<path d="M80 92 q46 -20 94 0" fill="none" stroke="${light}" stroke-width="11"/>`;
const HANDS = {
  slam: (light) => `<path d="M72 48 q56 -26 112 0 q16 46 -4 90 q-52 20 -104 0 q-20 -44 -4 -90 Z" fill="${light}"/><path d="M100 40 v44 M128 36 v48 M156 40 v44" fill="none"/><path d="M72 88 q56 18 112 -2" fill="none"/><path d="M70 104 q42 -10 64 12 q-16 22 -58 14 Z" fill="${light}"/>`,
  sweep: (light) => `${openHand(light)}<path d="M24 96 q-14 -34 10 -66 M44 104 q-10 -24 4 -48 M232 96 q14 -34 -10 -66 M212 104 q10 -24 -4 -48" fill="none" stroke="#dff7f8" stroke-width="7"/><path d="M128 126 q-14 -2 -12 -14 q4 -10 14 -8 q9 4 5 11" fill="none"/>`,
  fire: (light) => `${openHand(light)}<path d="M128 26 q34 34 20 62 q-8 20 -22 20 q-22 0 -26 -24 q-2 -14 10 -24 q2 12 10 12 q-4 -26 8 -46 Z" fill="#ffb13d"/><path d="M128 64 q14 16 6 30 q-8 8 -15 0 q-6 -10 9 -30 Z" fill="#fff1a8" stroke="none"/>`,
  frost: (light) => `${openHand(light)}<path d="M128 26 l22 34 l-8 46 h-28 l-8 -46 Z" fill="#eefaff"/><path d="M106 60 h44 M128 26 l-8 34 l8 46 l8 -46 Z" fill="none" stroke-width="4"/><path d="M64 38 l10 16 l-10 16 l-10 -16 Z M198 42 l8 14 l-8 14 l-8 -14 Z" fill="#eefaff" stroke-width="4"/>`,
  mend: (light) => `${openHand(light)}<path d="M128 110 q-34 -12 -30 -46 q28 0 30 26 q2 -30 34 -34 q4 42 -34 54 Z" fill="#e9ffd9"/><path d="M128 110 q-6 -24 -18 -34 M128 110 q4 -26 20 -40" fill="none" stroke="#3f8d55" stroke-width="4"/>`,
  call: (light) => `<path d="M74 34 q58 -34 104 14 q26 30 14 46 q-40 -34 -76 -14 q-34 20 -26 46 q-46 -44 -16 -92 Z" fill="#fff0d9"/><path d="M96 40 q-8 20 -4 38 M126 32 q-6 20 -2 40 M156 42 q-10 16 -8 30" fill="none" stroke-width="4"/><path d="M190 92 q16 -6 26 4 M196 70 q18 -8 32 4" fill="none" stroke="#fff0d9" stroke-width="7"/><path d="M80 96 q48 -18 96 0 q6 32 -18 50 h-58 q-26 -18 -20 -50 Z" fill="${light}"/><path d="M102 92 v26 M126 88 v30 M150 90 v28" fill="none"/>`,
};

const arm = (kind) => {
  const { tint, light } = ARMS[kind];
  return `<ellipse cx="128" cy="232" rx="70" ry="17" fill="${STONE_DARK}"/><path d="M92 232 q-12 -42 6 -94 h60 q18 52 6 94 q-36 14 -72 0 Z" fill="${STONE}"/>${plain(`<path d="M142 138 h16 q18 52 6 94 q-10 6 -22 7 q14 -52 0 -101 Z" fill="${STONE_DARK}" opacity="0.6"/>`)}<path d="M88 178 q40 14 80 0 l2 20 q-42 14 -84 0 Z" fill="${tint}"/><path d="M92 142 q36 13 72 0 l3 16 q-39 14 -78 0 Z" fill="${GOLD}"/><path d="M84 224 q6 -14 18 -8 M160 222 q8 -12 18 0" fill="none" stroke="${MOSS}" stroke-width="8"/>${HANDS[kind](light)}`;
};
const fallenArm = (kind) => {
  const { tint, light } = ARMS[kind];
  return `<path d="M20 190 l26 -20 l34 6 l8 26 l-26 22 l-36 -6 Z" fill="${STONE}"/><path d="M94 184 l40 -14 l26 18 l-6 34 l-46 8 l-20 -20 Z" fill="${STONE}"/><path d="M112 178 l22 -8 l8 6 l-6 48 l-22 3 Z" fill="${tint}"/><path d="M166 176 q28 -22 58 -6 q18 24 4 50 q-32 14 -62 0 q-12 -22 0 -44 Z" fill="${light}"/><path d="M170 186 l-20 -16 M184 174 l-10 -26 M204 168 l2 -26 M222 174 l14 -20" fill="none" stroke="${INK}" stroke-width="19"/><path d="M170 186 l-20 -16 M184 174 l-10 -26 M204 168 l2 -26 M222 174 l14 -20" fill="none" stroke="${light}" stroke-width="10"/><circle cx="60" cy="152" r="8" fill="${STONE_LIGHT}"/><circle cx="106" cy="156" r="6" fill="${STONE_LIGHT}"/>`;
};

const SEALED = { eyes: "shut", glow: GOLD, crown: CORAL, cracks: false, beaten: false };
const AWAKE = { eyes: "open", glow: GOLD, crown: CORAL, cracks: false, beaten: false };
const ANGRY = { eyes: "wide", glow: "#ff6a3d", crown: "#d8564a", cracks: true, beaten: false };

const creature = (name, body) => picture(name, body, INK);
const PICTURES = [
  creature("temple-idol-asleep.png", idol(SEALED)),
  creature("temple-idol.png", idol(AWAKE)),
  creature("temple-idol-dying.png", idol({ ...AWAKE, beaten: true })),
  creature("temple-idol-angry.png", idol(ANGRY)),
  creature("temple-idol-angry-dying.png", idol({ ...ANGRY, beaten: true })),
  ...Object.keys(ARMS).flatMap((kind) => [creature(`idol-${kind}.png`, arm(kind)), creature(`idol-${kind}-dying.png`, fallenArm(kind))]),
];

await drawPictures(PICTURES);
