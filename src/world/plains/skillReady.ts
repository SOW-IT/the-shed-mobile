export const FLASH_MS = 450;
export const STILL_FLASH_MS = 300;
export const FADE_MS = 120;
export const COOLING_ICON_OPACITY = 0.35;
const COOLDOWN_STEP_MS = 50;

const HOLD_SHARE = 150 / FLASH_MS;

type FlashLook = { icon: number; halo: number; haloOpacity: number; border: number; gold: number };

export const cooldownLeft = (readyAt: number | undefined, now: number, step = COOLDOWN_STEP_MS) => Math.max(0, Math.ceil(((readyAt ?? 0) - now) / step) * step);

export const flashes = (was: boolean, now: boolean, reconnected: boolean) => was && !now && !reconnected;

const easeOut = (share: number) => {
  "worklet";
  return 1 - (1 - share) * (1 - share);
};

export const flashAt = (t: number): FlashLook => {
  "worklet";
  const share = Math.min(1, Math.max(0, t));
  if (share <= HOLD_SHARE) return { icon: 1.18, halo: 1 + 0.15 * easeOut(share / HOLD_SHARE), haloOpacity: 0.9, border: 2.5, gold: 1 };
  const left = 1 - easeOut((share - HOLD_SHARE) / (1 - HOLD_SHARE));
  return { icon: 1 + 0.18 * left, halo: 1.45 - 0.3 * left, haloOpacity: 0.9 * left, border: 1.5 + left, gold: left };
};

export const stillFlashAt = (t: number): FlashLook => {
  "worklet";
  const lit = t < 1;
  return { icon: 1, halo: 1, haloOpacity: 0, border: lit ? 2.5 : 1.5, gold: lit ? 1 : 0 };
};
