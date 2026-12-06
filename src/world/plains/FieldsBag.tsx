import { fonts } from "@/theme";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { api } from "../../../convex/_generated/api";
import { WILFRED } from "@shared/world";
import { maxHp, SPOIL_NAMES, type SpoilId } from "@shared/plains";
import { jobOf, JOBS, type Job } from "@shared/plainsJobs";
import { SPOIL_ART } from "./plainsArt";
import { BARE, canEquip, defenceOf, equippedFor, GEAR, GEAR_SLOTS, gearOfSlot, ownedCount, statOf, swordDamage, type Equipped, type GearId, type GearSlot, type GearSpec } from "@shared/plainsGear";
import { glass, gold, hud } from "../palette";
import { GearThumb } from "./GearThumb";
import { POTION_IDS, POTIONS, potionsOf, slotPotionOf, type PotionId, type Potions } from "@shared/plainsPotions";
import { PotionIcon } from "./PotionIcon";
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

export const useEquip = () => {
  const equip = useMutation(api.plains.equip);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clear = () => setError(null);
  const send = async (slot: GearSlot, item: GearId | null) => {
    setBusy(true);
    setError(null);
    try {
      await equip({ slot, item });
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
    ["Lv.", `${level}`],
    ["Damage", `${damage.min}-${damage.max}`],
    ["Defence", `${defenceOf(worn)}`],
    ["HP", hpText],
  ] as const;
  return (
    <View style={styles.stats} accessible accessibilityLabel={`Level ${level}, damage ${damage.min} to ${damage.max}, Defence ${defenceOf(worn)}, ${hp < most ? `${hp} of ${most}` : most} HP`} testID="fields-stats">
      {items.map(([label, value]) => (
        <View key={label} style={styles.stat}>
          <Text style={styles.statLabel}>{label}</Text>
          <Text style={styles.statValue}>{value}</Text>
        </View>
      ))}
    </View>
  );
};

export const FieldsBag = ({ readOnly = false, inMap = false, unsaved = NO_LOOT, potionsNow, hpNow: hpInMap, clock }: { readOnly?: boolean; inMap?: boolean; unsaved?: Loot; potionsNow?: Potions; hpNow?: number; clock?: () => number }) => {
  const mine = useQuery(api.plains.mine);
  const { level, owned: saved, worn, job } = fieldsOf(mine);
  const owned = withLoot(saved, unsaved.gear);
  const restingHp = useHealingHp(!mine || !("hp" in mine) ? {} : mine, maxHp(level, job), clock);
  const { send, busy, error } = useEquip();
  const spoils = Object.entries(withLoot(mine?.spoils, unsaved.spoils)).filter((entry): entry is [SpoilId, number] => Object.hasOwn(SPOIL_NAMES, entry[0]) && entry[1] > 0);
  const locked = readOnly || inMap;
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
        <Text style={styles.empty}>No spoils yet. Beat monsters in The Plains.</Text>
      ) : (
        <View style={styles.spoils}>
          {spoils.map(([id, count]) => (
            <View key={id} style={styles.spoil} accessible accessibilityLabel={`${SPOIL_NAMES[id]}, ${count}`} testID={`fields-spoil-${id}`}>
              <Image source={SPOIL_ART[id]} style={styles.shell} />
              <Text style={styles.name} numberOfLines={1}>
                {SPOIL_NAMES[id]}
              </Text>
              <Text style={styles.count}>×{count}</Text>
            </View>
          ))}
        </View>
      )}
      <Text style={styles.section} accessibilityRole="header">
        Potions
      </Text>
      {potions.length === 0 ? (
        <Text style={styles.empty}>{`No potions. ${WILFRED_FIRST} sells them in the Garden.`}</Text>
      ) : (
        <>
          {readOnly ? null : <Text style={styles.note}>Tap a potion to put it in your potion slot.</Text>}
          <View style={styles.spoils}>
            {potions.map((id) => {
              const inSlot = id === slotPotion;
              const count = held[id] ?? 0;
              const body = (
                <>
                  <PotionIcon potion={id} size={28} />
                  <Text style={styles.name} numberOfLines={1}>
                    {POTIONS[id].name}
                  </Text>
                  <Text style={styles.count}>×{count}</Text>
                  {inSlot ? (
                    <Text style={styles.inSlot} testID={`fields-potion-${id}-in-slot`}>
                      In slot
                    </Text>
                  ) : null}
                </>
              );
              return readOnly ? (
                <View key={id} style={[styles.potion, inSlot && styles.potionOn]} accessible accessibilityLabel={`${POTIONS[id].name}, ${count}`} testID={`fields-potion-${id}`}>
                  {body}
                </View>
              ) : (
                <TapBox
                  key={id}
                  onPress={() => putInSlot(id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: inSlot }}
                  accessibilityLabel={`${POTIONS[id].name}, ${count}, heals ${POTIONS[id].amount}${inSlot ? ", in your potion slot" : ", put it in your potion slot"}`}
                  testID={`fields-potion-${id}`}
                  look={[styles.potion, inSlot && styles.potionOn]}
                >
                  {body}
                </TapBox>
              );
            })}
          </View>
          {potionError ? <Text style={styles.error}>{potionError}</Text> : null}
        </>
      )}
      <Text style={styles.section} accessibilityRole="header">
        Gear
      </Text>
      {inMap && !readOnly ? <Text style={styles.note}>Change your gear back in the Garden.</Text> : null}
      {GEAR_SLOTS.flatMap((slot) =>
        gearOfSlot(slot)
          .filter((id) => ownedCount(owned, id) > 0)
          .map((id) => {
            const spec: GearSpec = GEAR[id];
            const wearing = worn[slot] === id;
            const ready = canEquip(id, level, job);
            const blockedLabel = level < spec.level ? `Lv. ${spec.level} to equip` : spec.job ? `${JOBS[spec.job].name} only` : "Can't equip";
            const count = ownedCount(owned, id);
            return (
              <View key={id} style={[styles.row, wearing && styles.rowOn]} testID={`fields-gear-${id}`}>
                <GearThumb item={id} size={40} />
                <View style={styles.rowText}>
                  <Text style={styles.name} numberOfLines={1}>
                    {spec.name}
                    {count > 1 ? ` ×${count}` : ""}
                  </Text>
                  <View style={styles.facts}>
                    <Text style={styles.detail}>{`Lv. ${spec.level}`}</Text>
                    {spec.job ? <Text style={styles.detail}>{JOBS[spec.job].name}</Text> : null}
                    <Text style={styles.detail}>{statOf(id)}</Text>
                  </View>
                </View>
                {wearing ? (
                  slot !== "sword" && !locked ? (
                    <TapBox onPress={() => void send(slot, null)} disabled={busy} accessibilityRole="button" accessibilityLabel={`Take off the ${spec.name}`} testID={`fields-unequip-${id}`} look={[styles.chip, styles.chipOn]}>
                      <Text style={styles.chipOnText}>Equipped</Text>
                    </TapBox>
                  ) : (
                    <View style={[styles.chip, styles.chipOn]} testID={`fields-equipped-${id}`}>
                      <Text style={styles.chipOnText}>Equipped</Text>
                    </View>
                  )
                ) : readOnly ? null : (
                  <TapBox
                    onPress={() => void send(slot, id)}
                    disabled={busy || locked || !ready}
                    accessibilityRole="button"
                    accessibilityLabel={ready ? `Equip the ${spec.name}` : blockedLabel}
                    testID={`fields-equip-${id}`}
                    look={styles.chip}
                    dim={busy || locked || !ready}
                  >
                    <Text style={styles.chipText}>{ready ? "Equip" : blockedLabel}</Text>
                  </TapBox>
                )}
              </View>
            );
          }),
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  body: { gap: 6, paddingHorizontal: 12, paddingBottom: 12 },
  stats: { flexDirection: "row", gap: 6 },
  stat: { flex: 1, alignItems: "center", paddingVertical: 6, borderRadius: 14, backgroundColor: glass.row },
  statLabel: { color: glass.muted, fontWeight: "700", fontSize: 11 },
  statValue: { color: glass.text, fontFamily: fonts.display, fontSize: 16 },
  section: { color: glass.muted, fontWeight: "800", fontSize: 12, letterSpacing: 0.6, textTransform: "uppercase", paddingTop: 6 },
  empty: { color: glass.muted, fontSize: 13, fontWeight: "600" },
  note: { color: glass.muted, fontSize: 12.5, fontWeight: "600" },
  spoils: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  spoil: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, backgroundColor: glass.row },
  potion: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 16, backgroundColor: glass.row, borderWidth: 2, borderColor: "transparent" },
  potionOn: { borderColor: gold.light },
  inSlot: { color: gold.light, fontWeight: "800", fontSize: 11 },
  shell: { width: 30, height: 26 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, backgroundColor: glass.row, borderWidth: 2, borderColor: "transparent" },
  rowOn: { borderColor: gold.light },
  rowText: { flex: 1 },
  name: { color: glass.text, fontWeight: "700", fontSize: 14 },
  facts: { flexDirection: "row", gap: 10 },
  detail: { color: glass.muted, fontWeight: "600", fontSize: 12 },
  count: { color: glass.text, fontWeight: "800", fontSize: 14 },
  chip: { height: 32, paddingHorizontal: 12, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: hud.accent },
  chipText: { color: hud.onAccent, fontWeight: "800", fontSize: 13 },
  chipOn: { backgroundColor: "transparent", borderWidth: 1.5, borderColor: gold.light },
  chipOnText: { color: gold.light, fontWeight: "800", fontSize: 13 },
  error: { color: glass.error, fontSize: 12.5, textAlign: "center" },
});
