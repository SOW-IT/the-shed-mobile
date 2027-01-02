#!/usr/bin/env node
import { creature as picture, drawPictures } from "./lib/drawPictures.mjs";

const INK = "#2b2230";
const COPPER = "#d98a55";
const COPPER_LIGHT = "#f3b983";
const COPPER_DARK = "#a85f39";

const plain = (body) => `<g stroke="none">${body}</g>`;
const steam = `<path d="M98 34 q-14 -12 0 -24 M126 28 q-14 -12 0 -24 M154 34 q-14 -12 0 -24" fill="none" stroke="#f7f3ee" stroke-width="8"/>`;
const kettle = ({ lid, eyes }) => {
  const up = lid === "open";
  const spout = `<path d="M196 160 q30 -8 32 -48 l20 -6 q2 66 -46 86 Z" fill="${COPPER}"/>${plain(`<path d="M204 166 q26 -10 30 -50 l8 -3 q-2 50 -36 68 Z" fill="${COPPER_DARK}" opacity="0.5"/>`)}`;
  const handle = `<path d="M56 116 q-46 6 -36 60 q8 30 40 26" fill="none" stroke="${INK}" stroke-width="21"/><path d="M56 116 q-46 6 -36 60 q8 30 40 26" fill="none" stroke="#6b4029" stroke-width="11"/>`;
  const feet = `<path d="M82 224 l-10 22 h24 l4 -20 Z M174 224 l10 22 h-24 l-4 -20 Z" fill="${COPPER_DARK}"/>`;
  const body = `<path d="M60 100 q68 -26 136 0 q28 40 16 90 q-10 42 -84 44 q-74 -2 -84 -44 q-12 -50 16 -90 Z" fill="${COPPER}"/>${plain(`<path d="M184 102 q30 42 16 94 q-12 30 -50 36 q46 -50 34 -130 Z" fill="${COPPER_DARK}" opacity="0.55"/><path d="M72 112 q-20 34 -10 74 q8 8 12 -2 q-6 -38 10 -70 q-4 -8 -12 -2 Z" fill="${COPPER_LIGHT}" opacity="0.9"/>`)}<path d="M58 104 q70 26 140 0" fill="none" stroke-width="5"/>`;
  const top = up
    ? `${steam}<ellipse cx="128" cy="96" rx="64" ry="15" fill="#4a2f2a"/>${plain(`<ellipse cx="128" cy="99" rx="50" ry="9" fill="#8a5434"/>`)}<g transform="rotate(-9 128 66)"><path d="M66 74 q62 -46 124 0 q-62 20 -124 0 Z" fill="${COPPER_LIGHT}"/><circle cx="128" cy="42" r="12" fill="#6b4029"/></g>`
    : `<path d="M60 102 q68 -50 136 0 q-68 24 -136 0 Z" fill="${COPPER_LIGHT}"/><circle cx="128" cy="64" r="12" fill="#6b4029"/><path d="M52 92 l14 22 M204 92 l-14 22" stroke-width="10"/><path d="M52 92 l14 22 M204 92 l-14 22" stroke="#d7dde0" stroke-width="4"/>`;
  const eye = (x, side) => (eyes === "cross" ? `<path d="M${x - 11} 146 l22 18 M${x + 11} 146 l-22 18" stroke-width="7"/>` : eyes === "shut" ? `<path d="M${x - 14} 152 q14 12 28 0" fill="none" stroke-width="7"/>` : `<ellipse cx="${x}" cy="156" rx="14" ry="16" fill="#fffaf0"/><ellipse cx="${x + side * 2}" cy="159" rx="7.5" ry="9" fill="${INK}" stroke="none"/><circle cx="${x + side * 2 - 2}" cy="155" r="3" fill="#fff" stroke="none"/><path d="M${x - side * 17} 134 l${side * 32} 12" stroke-width="9"/>`);
  const mouth = eyes === "cross" ? `<path d="M112 200 q16 -10 32 0" fill="none" stroke-width="6"/>` : `<path d="M104 200 q24 -20 48 0" fill="none" stroke-width="7"/>`;
  const cheeks = plain(`<ellipse cx="82" cy="184" rx="13" ry="8" fill="#ef7f6b" opacity="0.65"/><ellipse cx="174" cy="184" rx="13" ry="8" fill="#ef7f6b" opacity="0.65"/>`);
  return `${handle}${spout}${feet}${body}${top}${cheeks}${eye(102, 1)}${eye(154, -1)}${mouth}`;
};
const sugar = `<path d="M18 44 l46 -20 l46 20 v44 l-46 22 l-46 -22 Z" fill="#fffdf6"/><path d="M18 44 l46 20 l46 -20 M64 64 v46" fill="none"/><g stroke="none"><path d="M64 64 l46 -20 v44 l-46 22 Z" fill="#d9d3e0" opacity="0.6"/></g>`;

const creature = (name, body, size) => picture(name, body, INK, size);
await drawPictures([
  creature("cellar-kettle.png", kettle({ lid: "open", eyes: "open" })),
  creature("cellar-kettle-shut.png", kettle({ lid: "shut", eyes: "shut" })),
  creature("cellar-kettle-dying.png", kettle({ lid: "open", eyes: "cross" })),
  creature("cellar-sugar.png", sugar, 128),
]);
