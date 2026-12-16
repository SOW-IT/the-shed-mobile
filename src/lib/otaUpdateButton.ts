import { compareVersions, isAppVersion, type OtaState, updateRouteFor } from "../../shared/appLinks";
import { gameHoldsRestart, onRestartFree, restartFailed, restartHeld, saveBeforeRestart } from "./restartHold";

export const CHECK_INTERVAL_MS = 15 * 60_000;
export const CHECK_TICK_MS = 60_000;

type UpdateButtonKind = "restart" | "store";
type UpdatePhase = "idle" | "updating" | "ready" | "failed";
type ServerStatus = "ok" | "recommended" | "required" | undefined;

/**
 * The top bar's Update button. "restart" whenever an over-the-air update is
 * on the server for this build. "store" only when the server says the store
 * has a newer version (`status`, which follows the store alone), the store's
 * live version, where known, really is newer (`storeNewer`), and no update a
 * restart would apply is on its way. An over-the-air update this build can't
 * fetch shows nothing.
 */
export const updateButtonFor = ({
  dev,
  web,
  ota,
  status,
  latest,
  targetSeenAt,
  storeNewer,
}: {
  dev: boolean;
  web: boolean;
  ota: OtaState | null;
  status: ServerStatus;
  latest: string | null;
  targetSeenAt: number | null;
  storeNewer: boolean;
}): UpdateButtonKind | null => {
  if (dev || web) return null;
  if (ota?.available) return "restart";
  if (!storeNewer || (status !== "recommended" && status !== "required")) return null;
  return updateRouteFor(latest, ota, targetSeenAt) === "store" ? "store" : null;
};

type BehindSeen = { target: string; at: number };

let behindSeen: BehindSeen | null = null;
const behindListeners = new Set<() => void>();

export const behindKey = (status: ServerStatus, latest: string | null): string | null =>
  status === "recommended" || status === "required" ? `${status} ${latest ?? ""}` : null;

/**
 * The newest over-the-air version, when this one is behind it: the app checks
 * for it at once instead of at its next regular check. It never leads to the
 * store.
 */
export const otaBehindKey = (version: string | undefined, latestOta: string | null | undefined): string | null =>
  version && latestOta && isAppVersion(version) && isAppVersion(latestOta) && compareVersions(version, latestOta) < 0
    ? `ota ${latestOta}`
    : null;

/**
 * What the phone notes as behind: the store target and the newest
 * over-the-air version together, so a new update published while a store
 * prompt shows still makes it check at once (and the store button waits for
 * that check, since the update might reach the store's version).
 */
export const checkKeyFor = (storeKey: string | null, otaKey: string | null): string | null =>
  storeKey && otaKey ? `${storeKey} ${otaKey}` : (storeKey ?? otaKey);

export const noteBehind = (target: string, now: number = Date.now()): void => {
  if (behindSeen?.target === target) return;
  behindSeen = { target, at: now };
  behindListeners.forEach((listener) => listener());
};

export const subscribeBehind = (listener: () => void) => {
  behindListeners.add(listener);
  return () => {
    behindListeners.delete(listener);
  };
};

export const behindSnapshot = (): BehindSeen | null => behindSeen;

export const seenAtFor = (seen: BehindSeen | null, target: string | null): number | null =>
  target !== null && seen?.target === target ? seen.at : null;

export const freshCheckDue = (
  seen: BehindSeen | null,
  askedAt: number | null,
  lastCheckedAt: number | null
): boolean => seen !== null && (askedAt ?? -Infinity) < seen.at && (lastCheckedAt ?? -Infinity) < seen.at;

export const latestOf = (...times: (number | null | undefined)[]): number | null =>
  times.reduce<number | null>((latest, time) => (time == null || (latest !== null && latest >= time) ? latest : time), null);

export const checkDue = (lastCheckedAt: number | null, now: number): boolean =>
  lastCheckedAt === null || now - lastCheckedAt >= CHECK_INTERVAL_MS;

let phase: UpdatePhase = "idle";
const phaseListeners = new Set<() => void>();

const setPhase = (next: UpdatePhase) => {
  phase = next;
  phaseListeners.forEach((listener) => listener());
};

export const subscribeUpdatePhase = (listener: () => void) => {
  phaseListeners.add(listener);
  return () => {
    phaseListeners.delete(listener);
  };
};

export const updatePhase = (): UpdatePhase => phase;

export type UpdateDriver = {
  fetch: () => Promise<boolean>;
  reload: () => Promise<void>;
  isActive: () => boolean;
};

let reloading = false;
let stopWaiting: (() => void) | null = null;

/**
 * Restarts into the update; false when it didn't. An open game saves itself
 * first, and carries on after the restart. `needsSaved`: a restart the
 * player didn't ask for, going ahead of an open game (back after a long time
 * away), waits if a game couldn't be saved: the game still holds it.
 */
const reload = (driver: UpdateDriver, { needsSaved = false }: { needsSaved?: boolean } = {}): boolean => {
  if (reloading) return true;
  if (!saveBeforeRestart() && needsSaved) {
    restartFailed();
    return false;
  }
  reloading = true;
  stopWaiting?.();
  stopWaiting = null;
  setPhase("updating");
  driver.reload().catch(() => {
    restartFailed();
    reloading = false;
    setPhase("failed");
  });
  return true;
};

/**
 * Restarts into the downloaded update once nothing holds it back and the app
 * is in front. `awayLong`: the app is just back from a long time in the
 * background, so an open game (saved on the phone) doesn't hold it.
 */
export const restartWhenFree = (driver: UpdateDriver, { awayLong = false }: { awayLong?: boolean } = {}): void => {
  if (reloading) return;
  if (!restartHeld({ awayLong }) && driver.isActive() && reload(driver, { needsSaved: gameHoldsRestart() })) return;
  setPhase("ready");
  stopWaiting ??= onRestartFree(() => restartWhenFree(driver));
};

const download = (driver: UpdateDriver, then: () => void) => {
  if (reloading || phase === "updating" || phase === "ready") return;
  setPhase("updating");
  driver.fetch().then(
    (fetched) => (fetched ? then() : setPhase("idle")),
    () => setPhase("failed")
  );
};

export const downloadUpdate = (driver: UpdateDriver): void => download(driver, () => restartWhenFree(driver));

export const updateNow = (driver: UpdateDriver, downloaded: boolean): void => {
  if (downloaded) reload(driver);
  else download(driver, () => reload(driver));
};

export const updateButtonState = ({
  kind,
  phase: current,
  downloading,
  downloaded,
}: {
  kind: UpdateButtonKind;
  phase: UpdatePhase;
  downloading: boolean;
  downloaded: boolean;
}): "store" | "update" | "updating" | "ready" | "failed" => {
  if (kind === "store") return "store";
  if (current === "updating" || (downloading && current !== "ready")) return "updating";
  if (current === "failed") return "failed";
  if (current === "ready" || downloaded) return "ready";
  return "update";
};

type UpdateButtonPreview = { kind: UpdateButtonKind; phase: UpdatePhase };

const PREVIEWS = new Map<string, UpdateButtonPreview>([
  ["restart", { kind: "restart", phase: "idle" }],
  ["updating", { kind: "restart", phase: "updating" }],
  ["ready", { kind: "restart", phase: "ready" }],
  ["failed", { kind: "restart", phase: "failed" }],
  ["store", { kind: "store", phase: "idle" }],
]);

export const previewFromSearch = (search: string | undefined): UpdateButtonPreview | null =>
  PREVIEWS.get(new URLSearchParams(search ?? "").get("otaPreview") ?? "") ?? null;

export const startPreview = (preview: UpdateButtonPreview | null): void => {
  if (preview && preview.phase !== "idle") setPhase(preview.phase);
};

type BlockerCheck = {
  storeOnly: boolean;
  failed: boolean;
  route: "restart" | "store" | "wait" | null;
  message: string | null;
  version: string | undefined;
  latest: string | null;
  storeVersion: string | null;
  store: string;
};

/**
 * The full-screen blocker's text. An install older than the minimum store
 * build hears that its version is no longer supported and which store to
 * update in, or the policy's own message when one is set.
 */
export const blockerText = (check: BlockerCheck): string => {
  if (check.storeOnly) {
    return check.message ?? `This version of The SHED is no longer supported. Update in the ${check.store} to keep using it.`;
  }
  if (check.failed) return "The update didn't download. Check your connection and try again.";
  if (check.route === "restart") {
    return `This version (${check.version}) is no longer supported. Version ${check.latest ?? "the latest version"} is ready: restart The SHED to start using it.`;
  }
  if (check.message) return check.message;
  return `This version (${check.version}) is no longer supported. Update to ${check.storeVersion ?? "the latest version"} in the ${check.store} to keep using The SHED.`;
};
