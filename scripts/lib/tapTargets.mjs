// The sweep's tap-target audit: on every screen it opens, at phone size, it
// measures each element you can tap and reports the ones under 44×44.
// react-native-web ignores `hitSlop`, so on the web the element's own box is
// the whole target; the night UI sweeps kept finding 24pt bells and 27pt
// pills (#626, #631). A target that has to stay small is listed in
// scripts/verify/tap-targets-allow.json with the reason.

export const MIN_TARGET = 44;
export const AUDIT_VIEWPORT = { width: 390, height: 844 };

// Runs in the page (page.evaluate), so it uses nothing from outside itself.
// A target is anything a pointer can press: a link, button, form control,
// ARIA widget role, anything in the tab order, or an element React gave a
// click or press handler (react-native-web's Pressable with
// focusable={false} has no role and no tabindex, only the handler).
export const findSmallTargets = (min) => {
  const SELECTOR = [
    "a[href]",
    "button",
    "input:not([type=hidden])",
    "select",
    "textarea",
    "summary",
    '[tabindex]:not([tabindex="-1"])',
    ...["button", "link", "switch", "checkbox", "radio", "tab", "menuitem", "option", "slider"].map(
      (role) => `[role="${role}"]`
    ),
  ].join(",");
  const reactProps = (el) => {
    const key = Object.keys(el).find((name) => name.startsWith("__reactProps$"));
    return key ? el[key] : null;
  };
  const pressable = (el) => {
    if (el.matches(SELECTOR)) return true;
    const props = reactProps(el);
    return Boolean(props && (typeof props.onClick === "function" || typeof props.onPress === "function"));
  };
  // Not a target: nothing on screen, hidden from everyone, or set to let
  // clicks through (a switch inside a bigger box that takes its clicks).
  const tappable = (el, rect) => {
    if (rect.width < 1 || rect.height < 1) return false;
    if (el.closest('[aria-hidden="true"], [inert]')) return false;
    const style = getComputedStyle(el);
    return style.visibility !== "hidden" && style.pointerEvents !== "none" && style.display !== "contents";
  };
  // Icon fonts draw with private-use characters, which read as nothing: an
  // icon-only button with no accessibilityLabel has no label.
  const text = (value) => (value ?? "").replace(/[\uE000-\uF8FF]/g, "").replace(/\s+/g, " ").trim();
  const label = (el) =>
    (
      text(el.getAttribute("aria-label")) ||
      text(el.getAttribute("title")) ||
      text(el.getAttribute("placeholder")) ||
      text(el.innerText)
    ).slice(0, 80);
  const sameBox = (a, b) =>
    Math.abs(a.left - b.left) < 1 &&
    Math.abs(a.top - b.top) < 1 &&
    Math.abs(a.width - b.width) < 1 &&
    Math.abs(a.height - b.height) < 1;

  const targets = [...document.body.querySelectorAll("*")].filter(pressable);
  const found = new Set(targets);
  const small = [];
  for (const el of targets) {
    const rect = el.getBoundingClientRect();
    if (!tappable(el, rect)) continue;
    if (rect.width >= min && rect.height >= min) continue;
    // A link wrapping a button (expo-router's Link asChild) is one target:
    // count the outer one only.
    let parent = el.parentElement;
    while (parent && !found.has(parent)) parent = parent.parentElement;
    if (parent && sameBox(parent.getBoundingClientRect(), rect)) continue;
    small.push({
      label: label(el),
      role: el.getAttribute("role") || el.tagName.toLowerCase(),
      testId: el.getAttribute("data-testid") || null,
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    });
  }
  return small;
};

// One allow-list entry covers a target when its label (or test id) matches
// `label` exactly, or the `pattern` regex, on `routes` (route templates as in
// feature-map.json; none means every screen).
export const allowedBy = (target, template, allowList) =>
  allowList.find((entry) => {
    if (entry.routes && !entry.routes.includes(template)) return false;
    if (entry.role && entry.role !== target.role) return false;
    const names = [target.label, target.testId].filter(Boolean);
    if (entry.label !== undefined) return names.includes(entry.label);
    return names.some((name) => new RegExp(entry.pattern).test(name));
  }) ?? null;

export const checkAllowList = (allowList) => {
  const problems = [];
  allowList.forEach((entry, index) => {
    const at = `tap-targets-allow.json entry ${index + 1}`;
    if (typeof entry.reason !== "string" || entry.reason.trim().length < 10) problems.push(`${at} has no reason`);
    if ((entry.label === undefined) === (entry.pattern === undefined)) problems.push(`${at} needs one of label or pattern`);
    if (entry.pattern !== undefined) {
      try {
        new RegExp(entry.pattern);
      } catch {
        problems.push(`${at} has a bad pattern`);
      }
    }
    if (entry.routes !== undefined && (!Array.isArray(entry.routes) || entry.routes.length === 0)) {
      problems.push(`${at}: routes must be a non-empty list`);
    }
  });
  return problems;
};

export const describeTarget = ({ width, height, role, label, testId }) =>
  `${width}×${height} ${role} "${label || testId || "(no label)"}"`;

// Splits what the page found into the targets that fail the screen and the
// ones the allow-list lets through.
export const judgeTargets = (targets, template, allowList) => {
  const failing = [];
  const allowed = [];
  for (const target of targets) {
    if (allowedBy(target, template, allowList)) allowed.push(target);
    else failing.push(target);
  }
  return { failing, allowed };
};
