import { MONSTERS, topHp, type MonsterKind } from "../../../shared/plains";
import { DUNGEON_SPECS, isLastBoss, REVIVE_MS, type DungeonStage } from "../../../shared/plainsDungeon";
import { DUNGEON_COPY, reviveHint, roomBanner, roomClearedTitle, waveCount, type DungeonCopy } from "../../../shared/plainsDungeonCopy";
import { MAP_NAME_HEIGHT, type minimapLayout } from "./hudLayout";
import type { FieldView } from "./usePlainsRoom";

type Someone = Pick<FieldView["me"], "id" | "name" | "x" | "z" | "dead" | "reviveSince">;
export type TempleView = Pick<FieldView, "now" | "dungeon"> & { me: Someone; others: readonly Someone[]; monsters: readonly Pick<FieldView["monsters"][number], "kind" | "hp" | "top">[] };

type TempleSign = { stage: DungeonStage; title: string; count: string | null; hint: string | null; down: boolean };

type Told = Pick<TempleSign, "title" | "count" | "hint">;

const bossHealth = (view: TempleView) => {
  const boss = view.monsters.find((m) => isLastBoss(m.kind));
  return boss && boss.hp > 0 ? `${Math.max(1, Math.round((100 * boss.hp) / topHp(boss.kind, boss.top)))}% health` : null;
};

const armsHint = (arms: number, all: number, view: TempleView, copy: DungeonCopy) => {
  if (arms === all) return copy.bodySealed ?? null;
  return arms > 1 && view.monsters.some((m) => m.kind === "idol-mend") ? (copy.mending ?? null) : null;
};

const helpersLeft = (helper: MonsterKind, left: number) => `${left} ${left === 1 ? MONSTERS[helper].name.toLowerCase() : MONSTERS[helper].plural} left`;

const toldOf = ({ stage, chamber, wave, left, arms, awake, shut, until, dungeon = "temple" }: NonNullable<FieldView["dungeon"]>, view: TempleView): Told => {
  const spec = DUNGEON_SPECS[dungeon];
  const copy = DUNGEON_COPY[dungeon];
  if (stage === "rest") return { title: copy.title, count: until === undefined ? null : `${Math.max(0, Math.ceil((until - view.now) / 1000))}s`, hint: copy.rest };
  if (stage === "boss" && shut && spec.lid) return { title: copy.bossName, count: helpersLeft(spec.lid.helper, left), hint: copy.lidShut ?? null };
  if (stage === "boss" && awake) return { title: copy.bossName, count: bossHealth(view), hint: null };
  if (stage === "boss") return { title: copy.bossName, count: `${arms} ${arms === 1 ? "arm" : "arms"} left`, hint: armsHint(arms, spec.arms.length, view, copy) };
  if (stage === "chamber") return { title: roomBanner(chamber + 1, dungeon), count: waveCount(wave, spec.waves, left), hint: null };
  if (chamber < 0) return { title: roomBanner(1, dungeon), count: null, hint: copy.gather };
  return { title: roomClearedTitle(chamber + 1), count: null, hint: chamber + 1 < spec.chambers.length ? null : copy.toBoss };
};

export const templeSign = (view: TempleView | null): TempleSign | null => {
  if (!view?.dungeon) return null;
  const told = toldOf(view.dungeon, view);
  const friend = view.me.dead ? undefined : view.others.find((other) => other.dead);
  return { stage: view.dungeon.stage, ...told, hint: friend ? reviveHint(friend.name) : told.hint, down: view.me.dead };
};

export const sameSign = (a: TempleSign | null, b: TempleSign | null) => a === b || (a !== null && b !== null && a.stage === b.stage && a.title === b.title && a.count === b.count && a.hint === b.hint && a.down === b.down);

type Down = { id: string; x: number; z: number; share: number };

export const downIn = (view: TempleView | null, steps: number): readonly Down[] =>
  view?.dungeon === undefined || view.dungeon.stage === "lost"
    ? []
    : [view.me, ...view.others].flatMap((f) => (f.dead ? [{ id: f.id, x: f.x, z: f.z, share: f.reviveSince === undefined ? 0 : Math.min(1, Math.max(0, Math.round(((view.now - f.reviveSince) / REVIVE_MS) * steps) / steps)) }] : []));

export const sameDown = (a: readonly Down[], b: readonly Down[]) => a.length === b.length && a.every((one, i) => one.id === b[i].id && one.x === b[i].x && one.z === b[i].z && one.share === b[i].share);

const SIGN_GAP = 8;
const CHAT_ROOM = 68;
const SIGN_WIDTH = 230;

export const templeSignSpot = ({ name, chat }: Pick<ReturnType<typeof minimapLayout>, "name" | "chat">) => {
  const underName = name.top + MAP_NAME_HEIGHT + SIGN_GAP;
  return { left: Math.max(SIGN_GAP, name.left), top: chat.top > name.top ? Math.max(underName, chat.top + CHAT_ROOM) : underName, width: SIGN_WIDTH };
};
