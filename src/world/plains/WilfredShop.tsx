import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useState, type ReactNode } from "react";
import { Animated, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "../../../convex/_generated/api";
import { GoldCoin } from "@/components/games/GoldCoin";
import { SharpScrollView } from "@/components/ui/SharpScrollView";
import { SPOIL_NAMES, spoilPrice, type SpoilId } from "@shared/plains";
import { SPOIL_ART } from "./plainsArt";
import { canEquip, classLockOf, classOnlyLabel, compareToWorn, GEAR, GEAR_IDS, gearOfSlot, needsConfirm, ownedCount, sellPrice, STARTER_SWORD, statOf, type GearId, type GearSpec } from "@shared/plainsGear";
import { JOBS } from "@shared/plainsJobs";
import { glass, gold, hud, plains as colours } from "../palette";
import { fieldsOf, SLOT_NAMES, useEquip } from "./FieldsBag";
import { GearThumb } from "./GearThumb";
import { PACK_PRICE, packsThatFit, POTION_CARRY_MAX, POTION_IDS, POTIONS, potionsOf, type PotionId } from "@shared/plainsPotions";
import { PotionIcon } from "./PotionIcon";
import { TapBox } from "./TapBox";


type WilfredTab = "swords" | "armour" | "potions" | "sell";

const BUY_PACKS = [1, 5] as const;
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
  const { level, owned, worn, job } = fieldsOf(mine);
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
    equip.clear();
    try {
      onDone(await work());
    } catch (e) {
      setError(failure(e));
    } finally {
      setBusy(false);
    }
  };
  const working = busy || equip.busy;
  const [asking, setAsking] = useState<Asking | null>(null);
  // From CONFIRM_FROM_COINS a purchase asks first, in the shop itself.
  const buy = (item: Asking) => (needsConfirm(item.price) ? setAsking(item) : void run(item.buy));
  const confirm = asking ? (
    <BuyConfirm
      asking={asking}
      balance={balance}
      onBuy={() => {
        setAsking(null);
        void run(asking.buy);
      }}
      onCancel={() => setAsking(null)}
    />
  ) : null;
  const shownError = error ?? equip.error;

  if (tab === "potions") {
    const held = potionsOf(mine?.potions);
    const buyButton = (id: PotionId, packs: number) => {
      const count = packs * POTIONS[id].pack;
      const cost = PACK_PRICE * packs;
      const blocked = working || packs > packsThatFit(held, id) || balance < cost;
      return (
        <TapBox
          key={packs}
          onPress={() => buy({ name: `${count} ${POTIONS[id].name.toLowerCase()}s`, price: cost, art: <PotionIcon potion={id} size={44} />, buy: async () => `${POTIONS[id].name} ×${(await buyPotions({ potion: id, packs })).held}.` })}
          disabled={blocked}
          accessibilityRole="button"
          accessibilityLabel={`Buy ${count} ${POTIONS[id].name.toLowerCase()}s for ${cost} coin${cost === 1 ? "" : "s"}`}
          testID={`wilfred-buy-${id}-${count}`}
          look={styles.buyPack}
          dim={blocked}
        >
          <Text style={styles.buyText}>{`Buy ${count}`}</Text>
          <View style={styles.packPrice}>
            <GoldCoin size={12} />
            <Text style={styles.packPriceText}>{cost}</Text>
          </View>
        </TapBox>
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
        {confirm}
      </>
    );
  }

  if (tab === "sell") {
    const spoils = Object.entries<number>(mine?.spoils ?? {}).filter((entry): entry is [SpoilId, number] => Object.hasOwn(SPOIL_NAMES, entry[0]) && entry[1] > 0);
    const spare = GEAR_IDS.filter((id) => id !== STARTER_SWORD && ownedCount(owned, id) - (worn[GEAR[id].slot] === id ? 1 : 0) > 0);
    const allSpoils = spoils.reduce((sum, [id, count]) => sum + count * spoilPrice(id), 0);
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
              <Pressable
                onPress={() => setPicked(choice === id ? null : id)}
                accessibilityRole="button"
                accessibilityState={{ selected: choice === id }}
                accessibilityLabel={`${SPOIL_NAMES[id]}, ${count}, ${spoilPrice(id)} ${spoilPrice(id) === 1 ? "coin" : "coins"} each`}
                testID={`wilfred-spoil-${id}`}
                style={({ pressed }) => [styles.row, choice === id && styles.rowOn, pressed && styles.pressed]}
              >
                <Image source={SPOIL_ART[id]} style={styles.shell} />
                <Text style={[styles.name, styles.grow]} numberOfLines={1}>
                  {SPOIL_NAMES[id]}
                </Text>
                <Text style={styles.count}>×{count}</Text>
                <Price amount={spoilPrice(id)} />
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
              <TapBox
                onPress={() => void run(async () => `Sold for ${(await sellGear({ item: id })).coins} coins.`)}
                disabled={working}
                accessibilityRole="button"
                accessibilityLabel={`Sell the ${GEAR[id].name} for ${sellPrice(id)} coins`}
                testID={`wilfred-sell-${id}`}
                look={styles.soft}
                dim={working}
              >
                <Text style={styles.softText}>Sell for</Text>
                <GoldCoin size={14} />
                <Text style={styles.softText}>{sellPrice(id)}</Text>
              </TapBox>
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
              <TapBox
                onPress={() => void run(async () => `Sold for ${(await sellSpoils({ stack: choice })).coins} coins.`)}
                disabled={working}
                accessibilityRole="button"
                accessibilityLabel="Sell this stack"
                testID="wilfred-sell-one"
                look={styles.soft}
                dim={working}
              >
                <Text style={styles.softText}>Sell</Text>
                <GoldCoin size={14} />
                <Text style={styles.softText}>{(spoils.find(([id]) => id === choice)?.[1] ?? 0) * spoilPrice(choice)}</Text>
              </TapBox>
            ) : null}
            {spoils.length > 0 ? (
              <TapBox
                onPress={() => void run(async () => `Sold for ${(await sellSpoils({})).coins} coins.`)}
                disabled={working}
                accessibilityRole="button"
                accessibilityLabel={`Sell all spoils for ${allSpoils} coins`}
                testID="wilfred-sell-all"
                look={styles.buy}
                box={styles.push}
                dim={working}
              >
                <Text style={styles.buyText}>Sell all</Text>
                <GoldCoin size={18} />
                <Text style={styles.buyText}>{allSpoils}</Text>
              </TapBox>
            ) : null}
          </View>
        ) : null}
      </>
    );
  }

  const ids: GearId[] = tab === "swords" ? gearOfSlot("sword") : [...gearOfSlot("helmet"), ...gearOfSlot("body")];
  const action = (id: GearId) => {
    const spec: GearSpec = GEAR[id];
    const slot = spec.slot;
    if (worn[slot] === id) return <Text style={styles.equipped}>Equipped</Text>;
    if (ownedCount(owned, id) > 0) {
      const ready = canEquip(id, level, job);
      const blockedLabel = level < spec.level ? `Lv. ${spec.level} to equip` : spec.job ? classOnlyLabel(spec.job) : "Can't equip";
      return (
        <TapBox
          onPress={() => {
            setError(null);
            void equip.send(slot, id);
          }}
          disabled={working || !ready}
          accessibilityRole="button"
          accessibilityLabel={ready ? `Equip the ${spec.name}` : blockedLabel}
          testID={`wilfred-equip-${id}`}
          look={styles.soft}
          dim={working || !ready}
        >
          <Text style={styles.softText}>{ready ? "Equip" : blockedLabel}</Text>
        </TapBox>
      );
    }
    const lockedTo = classLockOf(id, job);
    if (lockedTo) {
      return (
        <View style={styles.locked} accessible accessibilityLabel={`${GEAR[id].name}: ${classOnlyLabel(lockedTo)}`} testID={`wilfred-locked-${id}`}>
          <Ionicons name="lock-closed" size={12} color={glass.muted} />
          <Text style={styles.lockedText}>{classOnlyLabel(lockedTo)}</Text>
        </View>
      );
    }
    const short = balance < GEAR[id].price;
    return (
      <TapBox
        onPress={() => buy({ name: GEAR[id].name, price: GEAR[id].price, art: <GearThumb item={id} size={44} />, buy: async () => (await buyGear({ item: id }), `${GEAR[id].name} bought.`) })}
        disabled={working || short}
        accessibilityRole="button"
        accessibilityLabel={`Buy the ${GEAR[id].name} for ${GEAR[id].price} coins`}
        testID={`wilfred-buy-${id}`}
        look={styles.buySmall}
        dim={working || short}
      >
        <Text style={styles.buyText}>Buy</Text>
      </TapBox>
    );
  };
  return (
    <>
      <SharpScrollView style={styles.scroll} contentContainerStyle={styles.list}>
        {ids.map((id, i) => {
          const spec: GearSpec = GEAR[id];
          const versus = compareToWorn(id, worn);
          const header = tab === "armour" && (i === 0 || GEAR[ids[i - 1]].slot !== spec.slot);
          const wrongJob = spec.job !== undefined && spec.job !== job;
          return (
            <Animated.View key={id} style={itemStyle(2 + i)}>
              {header ? (
                <Text style={styles.section} accessibilityRole="header">
                  {SLOT_NAMES[spec.slot]}
                </Text>
              ) : null}
              <View style={[styles.row, worn[spec.slot] === id && styles.rowOn]} testID={`wilfred-item-${id}`}>
                <GearThumb item={id} size={44} />
                <View style={styles.grow}>
                  <Text style={styles.name} numberOfLines={1}>
                    {spec.name}
                  </Text>
                  <View style={styles.facts}>
                    <Text style={[styles.detail, level < spec.level && styles.tooLow]}>{`Lv. ${spec.level}`}</Text>
                    {spec.job ? <Text style={[styles.detail, wrongJob && styles.tooLow]}>{JOBS[spec.job].name}</Text> : null}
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
      {confirm}
    </>
  );
};

type Asking = { name: string; price: number; art: ReactNode; buy: () => Promise<string> };

const BuyConfirm = ({ asking, balance, onBuy, onCancel }: { asking: Asking; balance: number; onBuy: () => void; onCancel: () => void }) => (
  <View style={styles.confirmScrim} testID="wilfred-confirm">
    <View style={styles.confirmCard} accessibilityViewIsModal>
      {asking.art}
      <Text style={styles.confirmTitle} accessibilityRole="header">{`Buy the ${asking.name}?`}</Text>
      <View style={styles.confirmLine}>
        <Text style={styles.detail}>Price</Text>
        <View style={styles.price}>
          <GoldCoin size={14} />
          <Text style={styles.priceText} testID="wilfred-confirm-price">{asking.price}</Text>
        </View>
      </View>
      <View style={styles.confirmLine}>
        <Text style={styles.detail}>Your coins after</Text>
        <View style={styles.price}>
          <GoldCoin size={14} />
          <Text style={styles.priceText} testID="wilfred-confirm-after">{balance - asking.price}</Text>
        </View>
      </View>
      <View style={styles.confirmButtons}>
        <TapBox onPress={onCancel} accessibilityRole="button" accessibilityLabel="Cancel" testID="wilfred-confirm-cancel" look={styles.soft}>
          <Text style={styles.softText}>Cancel</Text>
        </TapBox>
        <TapBox onPress={onBuy} accessibilityRole="button" accessibilityLabel={`Buy for ${asking.price} coins`} testID="wilfred-confirm-buy" look={styles.buySmall}>
          <Text style={styles.buyText}>Buy</Text>
        </TapBox>
      </View>
    </View>
  </View>
);

const styles = StyleSheet.create({
  confirmScrim: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", backgroundColor: colours.confirmScrim, borderRadius: 24 },
  confirmCard: { width: 260, alignItems: "center", gap: 10, padding: 16, borderRadius: 20, backgroundColor: glass.panelSolid, borderWidth: 1, borderColor: glass.edge },
  confirmTitle: { color: glass.text, fontWeight: "800", fontSize: 16, textAlign: "center" },
  confirmLine: { flexDirection: "row", alignSelf: "stretch", justifyContent: "space-between", alignItems: "center" },
  confirmButtons: { flexDirection: "row", gap: 10, marginTop: 4 },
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
  locked: { flexDirection: "row", alignItems: "center", gap: 4, height: 34, paddingHorizontal: 10, borderRadius: 17, backgroundColor: glass.row, borderWidth: 1, borderColor: glass.edge },
  lockedText: { color: glass.muted, fontWeight: "800", fontSize: 12 },
  buySmall: { height: 34, paddingHorizontal: 14, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: hud.accent },
  bar: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: glass.edge },
  error: { color: glass.error, fontSize: 12, flex: 1 },
  push: { marginLeft: "auto" },
  buy: { flexDirection: "row", alignItems: "center", gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: hud.accent },
  buyText: { color: hud.onAccent, fontWeight: "800", fontSize: 15 },
  pressed: { opacity: 0.7 },
});
