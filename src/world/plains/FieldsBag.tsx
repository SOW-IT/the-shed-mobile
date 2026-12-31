import Ionicons from "@expo/vector-icons/Ionicons";
import { fonts } from "@/theme";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { api } from "../../../convex/_generated/api";
import { WILFRED } from "@shared/world";
import { maxHp, SPOIL_NAMES, type SpoilId } from "@shared/plains";
import { jobOf, JOBS, type Job } from "@shared/plainsJobs";
import { SPOIL_ART } from "./plainsArt";
import { ArtImage } from "./ArtImage";
import { BARE, canEquip, classOnlyLabel, defenceOf, equippedFor, GEAR, GEAR_SLOTS, gearOfSlot, ownedCount, swordDamage, type Equipped, type GearId, type GearSlot, type GearSpec } from "@shared/plainsGear";
import { glass, gold, hud, tiles } from "../palette";
import { CountBadge, ItemTile, Pill, restoreIcon, StatChip, statIcon, TileGrid } from "./ItemTile";
import { JobBadge } from "./JobBadge";
import { GearThumb } from "./GearThumb";
import { POTION_IDS, POTIONS, potionsOf, slotPotionOf, type PotionId, type Potions } from "@shared/plainsPotions";
import { PotionIcon } from "./PotionIcon";
import { STAT_ICONS } from "./skillStats";
import { TapBox } from "./TapBox";
import { NO_LOOT, withLoot, type Loot } from "./unsavedLoot";
import { useHealingHp } from "./useHealingHp";


const WILFRED_FIRST = WILFRED.name.split(" ")[0];

export const SLOT_NAMES: Record<GearSlot, string> = { sword: "Sword", helmet: "Helmet", body: "Body armour" };

type Mine = { level: number; spoils: Record<string, number>; gear?: Record<string, number>; potions?: Record<string, number>; potionSlot?: string; equipped?: { sword: string; helmet: string | null; body: string | null }; job?: Job };

export const fieldsOf = (mine: Mine | null | undefined) => {
  const level = mine?.level ?? 1;
  const owned = mine?.gear ?? {};
  const job = jobOf(mine?.job);
  const worn: Equipped = mine ? equippedFor(mine.equipped, level, owned, job) : BARE;
  return { level, owned, worn, job };
};

export const useEquip = (onEquipped?: () => void) => {
  const equip = useMutation(api.plains.equip);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clear = () => setError(null);
  const send = async (slot: GearSlot, item: GearId | null) => {
    setBusy(true);
    setError(null);
    try {
      await equip({ slot, item });
      onEquipped?.();
    } catch (e) {
      setError(e instanceof ConvexError ? String(e.data) : "That didn't go through.");
    } finally {
      setBusy(false);
    }
  };
  return { send, busy, error, clear };
};

const useChoosePotion = () =>
  useMutation(api.plains.choosePotion).withOptimisticUpdate((store, { potion }) => {
    const mine = store.getQuery(api.plains.mine, {});
    if (mine) store.setQuery(api.plains.mine, {}, { ...mine, potionSlot: potion });
  });

const Stats = ({ level, worn, hp, job }: { level: number; worn: Equipped; hp: number; job?: Job }) => {
  const damage = swordDamage(level, worn.sword);
  const most = maxHp(level, job);
  const hpText = hp < most ? `${hp} / ${most}` : `${most}`;
  const items = [
    [null, "Lv.", `${level}`],
    [STAT_ICONS.damage, "Damage", `${damage.min}-${damage.max}`],
    [STAT_ICONS.guard, "Defence", `${defenceOf(worn)}`],
    [STAT_ICONS.hp, "HP", hpText],
  ] as const;
  return (
    <View style={styles.stats} accessible accessibilityLabel={`Level ${level}, damage ${damage.min} to ${damage.max}, defence ${defenceOf(worn)}, ${hp < most ? `${hp} of ${most}` : most} HP`} testID="fields-stats">
      {items.map(([icon, label, value]) => (
        <View key={label} style={styles.stat}>
          {icon === null ? <Text style={styles.statLevel}>Lv.</Text> : <Ionicons name={icon} size={14} color={icon === STAT_ICONS.hp ? tiles.hp : glass.muted} />}
          <Text style={styles.statValue} numberOfLines={1}>{value}</Text>
        </View>
      ))}
    </View>
  );
};

export const FieldsBag = ({ unsaved = NO_LOOT, potionsNow, hpNow: hpInMap, clock, onEquipped }: { unsaved?: Loot; potionsNow?: Potions; hpNow?: number; clock?: () => number; onEquipped?: () => void }) => {
  const mine = useQuery(api.plains.mine);
  const { level, owned: saved, worn, job } = fieldsOf(mine);
  const owned = withLoot(saved, unsaved.gear);
  const restingHp = useHealingHp(!mine || !("hp" in mine) ? {} : mine, maxHp(level, job), clock);
  const { send, busy, error } = useEquip(onEquipped);
  const spoils = Object.entries(withLoot(mine?.spoils, unsaved.spoils)).filter((entry): entry is [SpoilId, number] => Object.hasOwn(SPOIL_NAMES, entry[0]) && entry[1] > 0);
  const held = potionsNow ?? potionsOf(mine?.potions);
  const slotPotion = slotPotionOf(mine?.potionSlot);
  const holdsAny = POTION_IDS.some((id) => (held[id] ?? 0) > 0);
  const potions = POTION_IDS.filter((id) => (held[id] ?? 0) > 0 || (holdsAny && id === slotPotion));
  const choosePotion = useChoosePotion();
  const [potionError, setPotionError] = useState<string | null>(null);
  const putInSlot = (id: PotionId) => {
    setPotionError(null);
    choosePotion({ potion: id }).catch((e: unknown) => setPotionError(e instanceof ConvexError ? String(e.data) : "That didn't go through."));
  };
  return (
    <View style={styles.body} testID="fields-bag">
      <Stats level={level} worn={worn} hp={hpInMap ?? restingHp} job={job} />
      <Text style={styles.section} accessibilityRole="header">
        Spoils
      </Text>
      {spoils.length === 0 ? (
        <Text style={styles.empty}>No spoils yet. Beat monsters in the fields.</Text>
      ) : (
        <TileGrid min={78}>
          {(width) =>
            spoils.map(([id, count]) => (
              <View key={id} accessible accessibilityLabel={`${SPOIL_NAMES[id]}, ${count}`} testID={`fields-spoil-${id}`}>
                <ItemTile width={width} art={<ArtImage picture={SPOIL_ART[id]} style={styles.shell} />} name={SPOIL_NAMES[id]} lines={2} badge={<CountBadge count={`×${count}`} />} />
              </View>
            ))
          }
        </TileGrid>
      )}
      <Text style={styles.section} accessibilityRole="header">
        Potions
      </Text>
      {potions.length === 0 ? (
        <Text style={styles.empty}>{`No potions. ${WILFRED_FIRST} sells them in the Garden.`}</Text>
      ) : (
        <>
          <TileGrid min={78}>
            {(width) =>
              potions.map((id) => {
                const inSlot = id === slotPotion;
                const count = held[id] ?? 0;
                return (
                  <TapBox
                    key={id}
                    onPress={() => putInSlot(id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: inSlot }}
                    accessibilityLabel={`${POTIONS[id].name}, ${count}, heals ${POTIONS[id].amount}${inSlot ? ", in your potion slot" : ", put it in your potion slot"}`}
                    testID={`fields-potion-${id}`}
                    look={null}
                  >
                    <ItemTile
                      width={width}
                      look={inSlot ? "on" : "plain"}
                      art={<PotionIcon potion={id} size={36} />}
                      name={POTIONS[id].name}
                      lines={2}
                      badge={<CountBadge count={`×${count}`} />}
                      stat={<StatChip icon={restoreIcon(POTIONS[id].restores)} value={`+${POTIONS[id].amount}`} />}
                      footer={
                        inSlot ? (
                          <View style={styles.slotChip}>
                            <Ionicons name="flask" size={11} color={tiles.badge} />
                            <Text style={styles.slotText} testID={`fields-potion-${id}-in-slot`}>
                              In slot
                            </Text>
                          </View>
                        ) : (
                          <View style={styles.slotEmpty}>
                            <Text style={styles.slotEmptyText}>Use</Text>
                          </View>
                        )
                      }
                    />
                  </TapBox>
                );
              })
            }
          </TileGrid>
          {potionError ? <Text style={styles.error}>{potionError}</Text> : null}
        </>
      )}
      <Text style={styles.section} accessibilityRole="header">
        Gear
      </Text>
      <TileGrid>
        {(width) =>
          GEAR_SLOTS.flatMap((slot) =>
            gearOfSlot(slot)
              .filter((id) => ownedCount(owned, id) > 0)
              .map((id) => {
                const spec: GearSpec = GEAR[id];
                const wearing = worn[slot] === id;
                const allowed = canEquip(id, level, job);
                const saving = ownedCount(saved, id) < 1;
                const ready = allowed && !saving;
                const blockedLabel = allowed ? "Saving" : level < spec.level ? `Lv. ${spec.level} to equip` : spec.job ? classOnlyLabel(spec.job) : "Can't equip";
                const blockedShort = allowed ? "Saving" : level < spec.level ? `Lv. ${spec.level}` : spec.job ? JOBS[spec.job].name : "Locked";
                const count = ownedCount(owned, id);
                const value = spec.damage ? `${spec.damage.min}-${spec.damage.max}` : `${spec.defence ?? 0}`;
                return (
                  <ItemTile
                    key={id}
                    width={width}
                    testID={`fields-gear-${id}`}
                    look={wearing ? "on" : "plain"}
                    art={<GearThumb item={id} size={44} />}
                    name={spec.name}
                    lines={2}
                    corner={<Pill text={`Lv. ${spec.level}`} tone={level < spec.level ? "low" : "dark"} />}
                    badge={spec.job ? <JobBadge job={spec.job} size={18} /> : count > 1 ? <CountBadge count={`×${count}`} /> : null}
                    stat={<StatChip icon={statIcon(slot === "sword")} value={value} />}
                    footer={
                      wearing ? (
                        slot !== "sword" ? (
                          <TapBox onPress={() => void send(slot, null)} disabled={busy} accessibilityRole="button" accessibilityLabel={`Take off the ${spec.name}`} testID={`fields-unequip-${id}`} look={[styles.chip, styles.chipOn]}>
                            <Ionicons name="checkmark-circle" size={13} color={gold.light} />
                            <Text style={styles.chipOnText}>Equipped</Text>
                          </TapBox>
                        ) : (
                          <View style={styles.chipBox}>
                            <View style={[styles.chip, styles.chipOn]} testID={`fields-equipped-${id}`}>
                              <Ionicons name="checkmark-circle" size={13} color={gold.light} />
                              <Text style={styles.chipOnText}>Equipped</Text>
                            </View>
                          </View>
                        )
                      ) : (
                        <TapBox
                          onPress={() => void send(slot, id)}
                          disabled={busy || !ready}
                          accessibilityRole="button"
                          accessibilityLabel={ready ? `Equip the ${spec.name}` : blockedLabel}
                          testID={`fields-equip-${id}`}
                          look={styles.chip}
                          dim={busy || !ready}
                        >
                          {ready || allowed ? null : <Ionicons name="lock-closed" size={11} color={hud.onAccent} />}
                          <Text style={styles.chipText} numberOfLines={1}>
                            {ready ? "Equip" : blockedShort}
                          </Text>
                        </TapBox>
                      )
                    }
                  />
                );
              }),
          )
        }
      </TileGrid>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  body: { gap: 8, paddingHorizontal: 12, paddingBottom: 12 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  // Sized to their numbers, then sharing what's left, and a second row where they don't fit: four equal chips broke
  // the damage range in two on a phone held upright ("523-" over "566").
  stat: { flexGrow: 1, flexShrink: 0, flexBasis: "auto", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 12, backgroundColor: tiles.tile, borderWidth: 1, borderColor: tiles.edge },
  statLevel: { color: gold.light, fontWeight: "900", fontSize: 12 },
  statValue: { color: glass.text, fontFamily: fonts.display, fontSize: 16 },
  section: { color: glass.muted, fontWeight: "800", fontSize: 12, letterSpacing: 0.6, textTransform: "uppercase", paddingTop: 6 },
  empty: { color: glass.muted, fontSize: 13, fontWeight: "600" },
  shell: { width: 40, height: 35 },
  slotChip: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, height: 24, borderRadius: 12, backgroundColor: gold.light },
  slotText: { color: tiles.badge, fontWeight: "900", fontSize: 11 },
  slotEmpty: { alignItems: "center", justifyContent: "center", height: 24, borderRadius: 12, backgroundColor: glass.rowPressed },
  slotEmptyText: { color: glass.text, fontWeight: "800", fontSize: 11 },
  chipBox: { minHeight: 44, justifyContent: "center" },
  chip: { flexDirection: "row", gap: 4, height: 30, paddingHorizontal: 8, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: hud.accent, alignSelf: "stretch" },
  chipText: { color: hud.onAccent, fontWeight: "800", fontSize: 12 },
  chipOn: { backgroundColor: "transparent", borderWidth: 1.5, borderColor: gold.light },
  chipOnText: { color: gold.light, fontWeight: "800", fontSize: 12 },
  error: { color: glass.error, fontSize: 12.5, textAlign: "center" },
});
