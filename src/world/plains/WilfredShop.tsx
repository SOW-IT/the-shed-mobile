import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useState } from "react";
import { Animated, Image, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import { api } from "../../../convex/_generated/api";
import { GoldCoin } from "@/components/games/GoldCoin";
import { SharpScrollView } from "@/components/ui/SharpScrollView";
import { SPOIL_NAMES, SPOIL_PRICES, type SpoilId } from "@shared/plains";
import { canEquip, compareToWorn, GEAR, GEAR_IDS, gearOfSlot, ownedCount, sellPrice, STARTER_SWORD, statOf, type GearId } from "@shared/plainsGear";
import { glass, gold, hud, plains as colours } from "../palette";
import { fieldsOf, SLOT_NAMES, useEquip } from "./FieldsBag";
import { GearThumb } from "./GearThumb";
import { packsThatFit, POTION_CARRY_MAX, POTION_IDS, POTION_PACK, POTIONS, potionsOf, type PotionId } from "@shared/plainsPotions";
import { PotionIcon } from "./PotionIcon";

const SHELL_ART = require("../../../assets/images/plains/green-snail-shell.png") as ImageSourcePropType;

type WilfredTab = "swords" | "armour" | "potions" | "sell";

const BUY_PACKS = [1, 10] as const;
const EFFECT_TEXT = { hp: "HP", mp: "MP" } as const;

const Price = ({ amount }: { amount: number }) => (
  <View style={styles.price}>
    <GoldCoin size={14} />
    <Text style={styles.priceText}>{amount === 0 ? "Free" : amount}</Text>
  </View>
);

const ARROWS = { up: "▲", down: "▼", same: "" } as const;

const failure = (e: unknown) => (e instanceof ConvexError ? String(e.data) : "That didn't go through.");

export const WilfredShop = ({ tab, balance, itemStyle, onDone }: { tab: WilfredTab; balance: number; itemStyle: (i: number) => object | null; onDone: (text: string) => void }) => {
  const mine = useQuery(api.plains.mine);
  const { level, owned, worn } = fieldsOf(mine);
  const buyGear = useMutation(api.plains.buyGear);
  const sellGear = useMutation(api.plains.sellGear);
  const sellSpoils = useMutation(api.plains.sellSpoils);
  const buyPotions = useMutation(api.plains.buyPotions);
  const equip = useEquip();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<SpoilId | null>(null);
  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    setError(null);
    try {
      onDone(await work());
    } catch (e) {
      setError(failure(e));
    } finally {
      setBusy(false);
    }
  };
  const working = busy || equip.busy;
  const shownError = error ?? equip.error;

  if (tab === "potions") {
    const held = potionsOf(mine?.potions);
    const buyButton = (id: PotionId, packs: number) => {
      const count = packs * POTION_PACK;
      const cost = POTIONS[id].packPrice * packs;
      const blocked = working || packs > packsThatFit(held, id) || balance < cost;
      return (
        <Pressable
          key={packs}
          hitSlop={6}
          onPress={() => void run(async () => `${POTIONS[id].name} ×${(await buyPotions({ potion: id, packs })).held}.`)}
          disabled={blocked}
          accessibilityRole="button"
          accessibilityLabel={`Buy ${count} ${POTIONS[id].name.toLowerCase()}s for ${cost} coin${cost === 1 ? "" : "s"}`}
          testID={`wilfred-buy-${id}-${count}`}
          style={({ pressed }) => [styles.buyPack, blocked && styles.off, pressed && styles.pressed]}
        >
          <Text style={styles.buyText}>{`Buy ${count}`}</Text>
          <View style={styles.packPrice}>
            <GoldCoin size={12} />
            <Text style={styles.packPriceText}>{cost}</Text>
          </View>
        </Pressable>
      );
    };
    return (
      <>
        <SharpScrollView style={styles.scroll} contentContainerStyle={styles.list}>
          {POTION_IDS.filter((id) => POTIONS[id].onSale).map((id, i) => {
            const spec = POTIONS[id];
            return (
              <Animated.View key={id} style={itemStyle(2 + i)}>
                <View style={styles.row} testID={`wilfred-item-${id}`}>
                  <PotionIcon potion={id} size={44} />
                  <View style={styles.grow}>
                    <Text style={styles.name} numberOfLines={1}>
                      {spec.name}
                    </Text>
                    <Text style={styles.detail} numberOfLines={1}>{`Heals ${spec.amount} ${EFFECT_TEXT[spec.restores]}`}</Text>
                    <Text style={styles.detail} numberOfLines={1} testID={`wilfred-held-${id}`}>{`You have ${held[id] ?? 0} / ${POTION_CARRY_MAX}`}</Text>
                  </View>
                  {BUY_PACKS.map((packs) => buyButton(id, packs))}
                </View>
              </Animated.View>
            );
          })}
        </SharpScrollView>
        {shownError ? (
          <View style={styles.bar}>
            <Text style={styles.error} numberOfLines={2}>
              {shownError}
            </Text>
          </View>
        ) : null}
      </>
    );
  }

  if (tab === "sell") {
    const spoils = Object.entries<number>(mine?.spoils ?? {}).filter((entry): entry is [SpoilId, number] => Object.hasOwn(SPOIL_NAMES, entry[0]) && entry[1] > 0);
    const spare = GEAR_IDS.filter((id) => id !== STARTER_SWORD && ownedCount(owned, id) - (worn[GEAR[id].slot] === id ? 1 : 0) > 0);
    const allSpoils = spoils.reduce((sum, [id, count]) => sum + count * SPOIL_PRICES[id], 0);
    const choice = picked && spoils.some(([id]) => id === picked) ? picked : null;
    return (
      <>
        <SharpScrollView style={styles.scroll} contentContainerStyle={styles.list}>
          {spoils.length + spare.length === 0 ? (
            <Text style={styles.empty} testID="wilfred-sell-empty">
              Nothing to sell
            </Text>
          ) : null}
          {spoils.map(([id, count], i) => (
            <Animated.View key={id} style={itemStyle(2 + i)}>
              <Pressable hitSlop={6}
                onPress={() => setPicked(choice === id ? null : id)}
                accessibilityRole="button"
                accessibilityState={{ selected: choice === id }}
                accessibilityLabel={`${SPOIL_NAMES[id]}, ${count}, ${SPOIL_PRICES[id]} coins each`}
                testID={`wilfred-spoil-${id}`}
                style={({ pressed }) => [styles.row, choice === id && styles.rowOn, pressed && styles.pressed]}
              >
                <Image source={SHELL_ART} style={styles.shell} />
                <Text style={[styles.name, styles.grow]} numberOfLines={1}>
                  {SPOIL_NAMES[id]}
                </Text>
                <Text style={styles.count}>×{count}</Text>
                <Price amount={SPOIL_PRICES[id]} />
              </Pressable>
            </Animated.View>
          ))}
          {spare.map((id, i) => (
            <Animated.View key={id} style={[styles.row, itemStyle(2 + spoils.length + i)]} testID={`wilfred-spare-${id}`}>
              <GearThumb item={id} size={40} />
              <View style={styles.grow}>
                <Text style={styles.name} numberOfLines={1}>
                  {GEAR[id].name}
                </Text>
                <Text style={styles.detail}>{statOf(id)}</Text>
              </View>
              <Pressable hitSlop={6}
                onPress={() => void run(async () => `Sold for ${(await sellGear({ item: id })).coins} coins.`)}
                disabled={working}
                accessibilityRole="button"
                accessibilityLabel={`Sell the ${GEAR[id].name} for ${sellPrice(id)} coins`}
                testID={`wilfred-sell-${id}`}
                style={({ pressed }) => [styles.soft, working && styles.off, pressed && styles.pressed]}
              >
                <Text style={styles.softText}>Sell for</Text>
                <GoldCoin size={14} />
                <Text style={styles.softText}>{sellPrice(id)}</Text>
              </Pressable>
            </Animated.View>
          ))}
        </SharpScrollView>
        {spoils.length > 0 || shownError ? (
          <View style={styles.bar}>
            {shownError ? (
              <Text style={styles.error} numberOfLines={2}>
                {shownError}
              </Text>
            ) : null}
            {choice ? (
              <Pressable hitSlop={6}
                onPress={() => void run(async () => `Sold for ${(await sellSpoils({ stack: choice })).coins} coins.`)}
                disabled={working}
                accessibilityRole="button"
                accessibilityLabel="Sell this stack"
                testID="wilfred-sell-one"
                style={({ pressed }) => [styles.soft, working && styles.off, pressed && styles.pressed]}
              >
                <Text style={styles.softText}>Sell</Text>
                <GoldCoin size={14} />
                <Text style={styles.softText}>{(spoils.find(([id]) => id === choice)?.[1] ?? 0) * SPOIL_PRICES[choice]}</Text>
              </Pressable>
            ) : null}
            {spoils.length > 0 ? (
              <Pressable hitSlop={6}
                onPress={() => void run(async () => `Sold for ${(await sellSpoils({})).coins} coins.`)}
                disabled={working}
                accessibilityRole="button"
                accessibilityLabel={`Sell all spoils for ${allSpoils} coins`}
                testID="wilfred-sell-all"
                style={({ pressed }) => [styles.buy, working && styles.off, pressed && styles.pressed]}
              >
                <Text style={styles.buyText}>Sell all</Text>
                <GoldCoin size={18} />
                <Text style={styles.buyText}>{allSpoils}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </>
    );
  }

  const ids: GearId[] = tab === "swords" ? gearOfSlot("sword") : [...gearOfSlot("helmet"), ...gearOfSlot("body")];
  const action = (id: GearId) => {
    const slot = GEAR[id].slot;
    if (worn[slot] === id) return <Text style={styles.equipped}>Equipped</Text>;
    if (ownedCount(owned, id) > 0) {
      const ready = canEquip(id, level);
      return (
        <Pressable hitSlop={6}
          onPress={() => void equip.send(slot, id)}
          disabled={working || !ready}
          accessibilityRole="button"
          accessibilityLabel={ready ? `Equip the ${GEAR[id].name}` : `Lv. ${GEAR[id].level} to equip`}
          testID={`wilfred-equip-${id}`}
          style={({ pressed }) => [styles.soft, (working || !ready) && styles.off, pressed && styles.pressed]}
        >
          <Text style={styles.softText}>{ready ? "Equip" : `Lv. ${GEAR[id].level} to equip`}</Text>
        </Pressable>
      );
    }
    const short = balance < GEAR[id].price;
    return (
      <Pressable hitSlop={6}
        onPress={() => void run(async () => (await buyGear({ item: id }), `${GEAR[id].name} bought.`))}
        disabled={working || short}
        accessibilityRole="button"
        accessibilityLabel={`Buy the ${GEAR[id].name} for ${GEAR[id].price} coins`}
        testID={`wilfred-buy-${id}`}
        style={({ pressed }) => [styles.buySmall, (working || short) && styles.off, pressed && styles.pressed]}
      >
        <Text style={styles.buyText}>Buy</Text>
      </Pressable>
    );
  };
  return (
    <>
      <SharpScrollView style={styles.scroll} contentContainerStyle={styles.list}>
        {ids.map((id, i) => {
          const versus = compareToWorn(id, worn);
          const header = tab === "armour" && (i === 0 || GEAR[ids[i - 1]].slot !== GEAR[id].slot);
          return (
            <Animated.View key={id} style={itemStyle(2 + i)}>
              {header ? (
                <Text style={styles.section} accessibilityRole="header">
                  {SLOT_NAMES[GEAR[id].slot]}
                </Text>
              ) : null}
              <View style={[styles.row, worn[GEAR[id].slot] === id && styles.rowOn]} testID={`wilfred-item-${id}`}>
                <GearThumb item={id} size={44} />
                <View style={styles.grow}>
                  <Text style={styles.name} numberOfLines={1}>
                    {GEAR[id].name}
                  </Text>
                  <View style={styles.facts}>
                    <Text style={[styles.detail, level < GEAR[id].level && styles.tooLow]}>{`Lv. ${GEAR[id].level}`}</Text>
                    <Text style={styles.detail}>
                      {statOf(id)}
                      {versus === "same" ? null : <Text style={versus === "up" ? styles.up : styles.down}>{` ${ARROWS[versus]}`}</Text>}
                    </Text>
                  </View>
                </View>
                {ownedCount(owned, id) > 0 ? null : <Price amount={GEAR[id].price} />}
                {action(id)}
              </View>
            </Animated.View>
          );
        })}
      </SharpScrollView>
      {shownError ? (
        <View style={styles.bar}>
          <Text style={styles.error} numberOfLines={2}>
            {shownError}
          </Text>
        </View>
      ) : null}
    </>
  );
};

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  list: { gap: 6, paddingHorizontal: 12, paddingBottom: 12 },
  empty: { color: glass.muted, fontSize: 14, fontWeight: "600", textAlign: "center", paddingVertical: 18 },
  section: { color: glass.muted, fontWeight: "800", fontSize: 12, letterSpacing: 0.6, textTransform: "uppercase", paddingTop: 6, paddingBottom: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, backgroundColor: glass.row, borderWidth: 2, borderColor: "transparent" },
  rowOn: { borderColor: gold.light },
  grow: { flex: 1 },
  shell: { width: 40, height: 35 },
  name: { color: glass.text, fontWeight: "700", fontSize: 14 },
  facts: { flexDirection: "row", gap: 10 },
  detail: { color: glass.muted, fontWeight: "600", fontSize: 12 },
  tooLow: { color: glass.error },
  up: { color: colours.better },
  down: { color: glass.error },
  count: { color: glass.text, fontWeight: "800", fontSize: 14 },
  price: { flexDirection: "row", alignItems: "center", gap: 3 },
  priceText: { color: gold.light, fontWeight: "800", fontSize: 13 },
  equipped: { color: gold.light, fontWeight: "800", fontSize: 13, paddingHorizontal: 6 },
  soft: { flexDirection: "row", gap: 5, height: 34, paddingHorizontal: 12, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: glass.rowPressed },
  softText: { color: glass.text, fontWeight: "800", fontSize: 13 },
  buyPack: { height: 40, paddingHorizontal: 10, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: hud.accent },
  packPrice: { flexDirection: "row", alignItems: "center", gap: 3 },
  packPriceText: { color: hud.onAccent, fontWeight: "800", fontSize: 11 },
  buySmall: { height: 34, paddingHorizontal: 14, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: hud.accent },
  bar: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: glass.edge },
  error: { color: glass.error, fontSize: 12, flex: 1 },
  buy: { marginLeft: "auto", flexDirection: "row", alignItems: "center", gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: hud.accent },
  buyText: { color: hud.onAccent, fontWeight: "800", fontSize: 15 },
  off: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
});
