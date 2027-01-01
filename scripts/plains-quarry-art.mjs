#!/usr/bin/env node
import { creature as picture, drawPictures } from "./lib/drawPictures.mjs";

const INK = "#232338";
const IRON = "#5a6076";
const IRON_LIGHT = "#8b93ab";
const IRON_DARK = "#3c4157";

const plain = (body) => `<g stroke="none">${body}</g>`;
const FLAMES = {
  gold: { glass: "#ffe39a", out: "#f28a3c", mid: "#ffc24b", heart: "#fff6cf" },
  blue: { glass: "#bfe6ff", out: "#3f7fe0", mid: "#67c3f7", heart: "#effbff" },
};
const lantern = ({ flame, shut = false, eyes = "open" }) => {
  const { glass, out, mid, heart } = FLAMES[flame];
  const lit = eyes !== "cross";
  const hook = `<path d="M106 40 q0 -28 22 -28 t22 28" fill="none" stroke="${INK}" stroke-width="19"/><path d="M106 40 q0 -28 22 -28 t22 28" fill="none" stroke="${IRON_LIGHT}" stroke-width="9"/>`;
  const arms = [-1, 1].map((side) => `<path d="M${128 + side * 66} 118 q${side * 40} 4 ${side * 36} 44" fill="none" stroke="${INK}" stroke-width="19"/><path d="M${128 + side * 66} 118 q${side * 40} 4 ${side * 36} 44" fill="none" stroke="${IRON}" stroke-width="10"/><circle cx="${128 + side * 101}" cy="170" r="14" fill="${IRON_LIGHT}"/>`).join("");
  const roof = `<path d="M50 88 L92 44 h72 L206 88 Z" fill="${IRON}"/>${plain(`<path d="M150 48 h12 L198 85 h-34 Z" fill="${IRON_DARK}" opacity="0.6"/><path d="M70 82 L98 51 h14 L90 82 Z" fill="${IRON_LIGHT}" opacity="0.8"/>`)}<rect x="44" y="86" width="168" height="15" rx="6" fill="${IRON_DARK}"/>`;
  const base = `<path d="M52 212 h152 l12 24 h-176 Z" fill="${IRON}"/>${plain(`<path d="M168 215 h34 l9 18 h-34 Z" fill="${IRON_DARK}" opacity="0.6"/>`)}<path d="M58 236 l-8 14 h28 l4 -14 Z M198 236 l8 14 h-28 l-4 -14 Z" fill="${IRON_DARK}"/>`;
  const pane = `<path d="M62 101 h132 l6 111 h-144 Z" fill="${lit ? glass : "#8b93ab"}"/>`;
  const fire = lit ? `<path d="M128 104 q46 42 36 76 q-6 28 -36 28 t-36 -28 q-5 -22 14 -42 q2 14 11 16 q-6 -24 11 -50 Z" fill="${out}"/>${plain(`<path d="M129 132 q28 28 20 50 q-6 18 -21 18 t-21 -16 q-3 -14 9 -26 q3 8 8 8 q-3 -16 5 -34 Z" fill="${mid}"/><ellipse cx="128" cy="190" rx="12" ry="9" fill="${heart}"/>`)}` : `<path d="M128 206 q-18 -18 0 -34 q20 -16 2 -36" fill="none" stroke="#d7dbe6" stroke-width="9" opacity="0.8"/>`;
  const face = eyes === "cross"
    ? `<path d="M88 146 l22 18 M110 146 l-22 18 M146 146 l22 18 M168 146 l-22 18" stroke-width="8"/><path d="M112 192 q16 -10 32 0" fill="none" stroke-width="7"/>`
    : `${[[98, 1], [158, -1]].map(([x, side]) => `<ellipse cx="${x}" cy="160" rx="15" ry="17" fill="#fffaf0"/><ellipse cx="${x + side * 3}" cy="163" rx="8" ry="10" fill="${INK}" stroke="none"/><circle cx="${x + side * 3 - 3}" cy="158" r="3.2" fill="#fff" stroke="none"/><path d="M${x - side * 19} 136 l${side * 35} 13" stroke-width="10"/>`).join("")}<path d="M104 200 q8 -14 16 0 q8 -14 16 0 q8 -14 16 0" fill="none" stroke-width="7"/>`;
  const slats = [0, 1, 2, 3, 4].map((n) => `<rect x="${59 - n * 0.8}" y="${103 + n * 22}" width="${138 + n * 1.6}" height="20" rx="4" fill="${n % 2 ? IRON : "#666d85"}"/>${plain(`<rect x="70" y="${107 + n * 22}" width="70" height="4" rx="2" fill="${IRON_LIGHT}" opacity="0.8"/>`)}`).join("");
  const leaks = plain(`<rect x="66" y="122.5" width="124" height="3.5" fill="${mid}"/><rect x="66" y="166.5" width="124" height="3.5" fill="${mid}"/>`);
  const asleep = `<path d="M84 152 q14 12 28 0 M144 152 q14 12 28 0" fill="none" stroke-width="8"/>`;
  const bars = `<path d="M62 101 l-6 111 M194 101 l6 111" stroke-width="15"/><path d="M62 101 l-6 111 M194 101 l6 111" stroke="${IRON_LIGHT}" stroke-width="6"/>`;
  return `${hook}${arms}${pane}${shut ? `${slats}${leaks}${asleep}` : `${fire}${face}`}${bars}${roof}${base}`;
};
const lamp = `<path d="M48 34 q0 -20 16 -20 t16 20" fill="none" stroke-width="7"/><path d="M36 44 L48 30 h32 L92 44 Z" fill="${IRON}"/><rect x="40" y="44" width="48" height="50" rx="5" fill="#ffe39a"/><path d="M64 50 q20 22 8 36 h-16 q-12 -16 8 -36 Z" fill="#f28a3c"/><rect x="34" y="94" width="60" height="13" rx="4" fill="${IRON}"/>`;

const creature = (name, body, size) => picture(name, body, INK, size);
await drawPictures([
  creature("quarry-lantern.png", lantern({ flame: "gold" })),
  creature("quarry-lantern-shut.png", lantern({ flame: "gold", shut: true })),
  creature("quarry-lantern-dying.png", lantern({ flame: "gold", eyes: "cross" })),
  creature("quarry-lantern-blue.png", lantern({ flame: "blue" })),
  creature("quarry-lamp.png", lamp, 128),
]);
