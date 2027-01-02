export const LOOK_MS = 200;
export const READY_MS = 15_000;
export const STILL_MS = 1_000;
export const BUILD_MS = 60_000;
export const SLOW_MS = 45_000;

const LOOK_COUNTS_MS = LOOK_MS * 1.25;
const SHOWN_CHARS = 60;

const ICONS = /\p{Co}/gu;
const clip = (text) => {
  const words = text.replace(ICONS, "").replace(/\s+/g, " ").trim();
  return words.length > SHOWN_CHARS ? `${words.slice(0, SHOWN_CHARS)}…` : words;
};

export const changeBetween = (was, now) => {
  const a = was.split(" ");
  const b = now.split(" ");
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a.at(-1 - end) === b.at(-1 - end)) end += 1;
  return `"${clip(a.slice(start, a.length - end).join(" "))}" became "${clip(b.slice(start, b.length - end).join(" "))}"`;
};

export const settleWatch = ({ now = Date.now } = {}) => {
  const spent = { counted: 0, building: 0, slow: 0 };
  let lookedAt = now();
  let last = null;
  let still = 0;
  let waitsFor = "nothing has been drawn";
  let changed = null;

  const look = ({ building = false, text = "", busy = false, notReady = null }) => {
    const passed = now() - lookedAt;
    lookedAt = now();
    if (building && spent.building < BUILD_MS) {
      spent.building += passed;
      still = 0;
      return null;
    }
    const over = Math.max(0, passed - LOOK_COUNTS_MS);
    const forgiven = Math.min(over, SLOW_MS - spent.slow);
    spent.slow += forgiven;
    const counted = passed - forgiven;
    spent.counted += counted;
    const moved = last !== null && text !== last;
    if (moved && last !== "") changed = changeBetween(last, text);
    waitsFor = text === "" ? "nothing has been drawn" : busy ? "it still shows a spinner" : notReady;
    still = last === null || moved || waitsFor ? 0 : still + counted;
    last = text;
    if (still >= STILL_MS) return true;
    return spent.counted >= READY_MS ? false : null;
  };

  return { look, spent, why: () => [waitsFor, changed && `last change: ${changed}`].filter(Boolean).join("; ") || "it never held still for a second" };
};

export const OTHERS_IN_THE_WORLD = [
  '[data-testid="world-stage"]',
  '[data-testid="world-chat-log"]',
  '[data-testid="world-ping"]',
  '[data-testid="world-people"]',
  '[data-testid^="world-person-"]',
  '[data-testid^="world-elsewhere-"]',
  '[data-testid^="world-away-"]',
  '[data-testid^="world-invite-"]',
  '[data-testid^="world-knock-"]',
];

export const readScreen = ({ world, others }) => {
  const plain = (text) => text.replace(/\s+/g, " ").trim();
  const busy = Boolean(document.querySelector('[aria-busy="true"], [role="progressbar"]'));
  if (!world) return { text: plain(document.body.innerText), busy, notReady: null };
  const byId = (id) => document.querySelector(`[data-testid="${id}"]`);
  const words = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => {
      if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
      if (node.matches(others.join(", ")) || ["SCRIPT", "STYLE", "NOSCRIPT"].includes(node.tagName)) return NodeFilter.FILTER_REJECT;
      return node.checkVisibility({ visibilityProperty: true }) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  const isPressed = (element) => element.getAttribute("role") === "button" && getComputedStyle(element).pointerEvents !== "none";
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.nodeType === Node.TEXT_NODE) words.push(node.data);
    else if (isPressed(node)) words.push(`[${node.getAttribute("aria-label") ?? ""}${node.getAttribute("aria-disabled") === "true" ? ", disabled" : ""}]`);
  }
  const oldestLine = byId("world-chat-line");
  if (oldestLine) words.push(oldestLine.textContent);
  const status = byId("world-chat-status");
  const notReady = status
    ? `the World says "${plain(status.innerText)}"`
    : byId("world-chat-loading")
      ? "the chat is still loading older lines"
      : byId("world-me")
        ? null
        : "your character isn't in the World yet";
  return { text: plain(words.join(" ")).replace(/\d+ online/g, "online"), busy, notReady };
};
