import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useState, type ReactNode } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "../../../convex/_generated/api";
import { GoldCoin } from "@/components/games/GoldCoin";
import { SharpScrollView } from "@/components/ui/SharpScrollView";
import { coinCount } from "@shared/coins";
import { SPOIL_NAMES, spoilPrice, type SpoilId } from "@shared/plains";
import { SPOIL_ART } from "./plainsArt";
import { ArtImage } from "./ArtImage";
import { canEquip, classLockOf, classOnlyLabel, compareToWorn, GEAR, GEAR_IDS, needsConfirm, ownedCount, sellPrice, STARTER_SWORD, type GearId, type GearSpec } from "@shared/plainsGear";
import { JOBS } from "@shared/plainsJobs";
import { glass, gold, hud, plains as colours, tiles } from "../palette";
import { CoinText, CountBadge, ItemTile, Pill, restoreIcon, StatChip, statIcon, TileGrid } from "./ItemTile";
import { JobBadge } from "./JobBadge";
import { fieldsOf, SLOT_NAMES, useEquip } from "./FieldsBag";
import { GearThumb } from "./GearThumb";
import { packPrice, packsThatFit, POTION_CARRY_MAX, POTIONS, potionsOf, type PotionId } from "@shared/plainsPotions";
import { gearSoldBy, potionsSoldBy, type GearKeeper } from "@shared/plainsShops";
import { PotionIcon } from "./PotionIcon";
import { PopIn } from "./PopIn";
import { TapBox } from "./TapBox";
import { useShopTraded } from "../shopArea";
import { playEffect } from "../effects";


type GearShopTab = "swords" | "armour" | "potions" | "sell";

const BUY_PACKS = [1, 5] as const;
const OWNED_WORD_MIN = 124;
const EFFECT_TEXT = { hp: "HP", mp: "MP" } as const;


const failure = (e: unknown) => (e instanceof ConvexError ? String(e.data) : "That didn't go through.");

export const GearShop = ({ keeper, tab, balance, itemStyle, onDone }: { keeper: GearKeeper; tab: GearShopTab; balance: number; itemStyle: (i: number) => object | null; onDone: (text: string) => void }) => {
  const mine = useQuery(api.plains.mine);
  const { level, owned, worn, job } = fieldsOf(mine);
  const buyGear = useMutation(api.plains.buyGear);
  const sellGear = useMutation(api.plains.sellGear);
  const sellSpoils = useMutation(api.plains.sellSpoils);
  const buyPotions = useMutation(api.plains.buyPotions);
  const traded = useShopTraded();
  const equip = useEquip(traded ?? undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<SpoilId | null>(null);
  const run = async (work: () => Promise<string>, sound: "buy" | "sell" = "buy") => {
    setBusy(true);
    setError(null);
    equip.clear();
    try {
      onDone(await work());
      playEffect(sound);
      traded?.();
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
      const cost = packPrice(id, packs);
      const blocked = working || packs > packsThatFit(held, id) || balance < cost;
      return (
        <TapBox
          key={packs}
          onPress={() => buy({ name: `${count} ${POTIONS[id].name.toLowerCase()}s`, price: cost, art: <PotionIcon potion={id} size={44} />, buy: async () => `${count} ${POTIONS[id].name.toLowerCase()}s bought. You have ${(await buyPotions({ potion: id, packs, keeper })).held}.` })}
          disabled={blocked}
          accessibilityRole="button"
          accessibilityLabel={`Buy ${count} ${POTIONS[id].name.toLowerCase()}s for ${coinCount(cost)}`}
          testID={`wilfred-buy-${id}-${count}`}
          look={styles.buyPack}
          dim={blocked}
        >
          <Text style={styles.buyText}>{`×${count}`}</Text>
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
          {potionsSoldBy(keeper).map((id, i) => {
            const spec = POTIONS[id];
            return (
              <Animated.View key={id} style={itemStyle(2 + i)}>
                <View style={styles.row} testID={`wilfred-item-${id}`}>
                  <View style={styles.potionArt}>
                    <PotionIcon potion={id} size={40} />
                    <View style={styles.potionHeld}>
                      <CountBadge count={`${held[id] ?? 0}/${POTION_CARRY_MAX}`} testID={`wilfred-held-${id}`} />
                    </View>
                  </View>
                  <View style={styles.grow}>
                    <Text style={styles.name} numberOfLines={1}>
                      {spec.name}
                    </Text>
                    <View style={styles.facts}>
                      <Pill icon={restoreIcon(spec.restores)} text={`+${spec.amount} ${EFFECT_TEXT[spec.restores]}`} tone="on" />
                    </View>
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
            <View style={styles.emptyBox}>
              <Ionicons name="basket-outline" size={28} color={glass.muted} />
              <Text style={styles.empty} testID="wilfred-sell-empty">
                Nothing to sell. Beat monsters in the fields for spoils.
              </Text>
            </View>
          ) : null}
          {spoils.length > 0 && spare.length > 0 ? (
            <Text style={styles.section} accessibilityRole="header">
              Spoils
            </Text>
          ) : null}
          <TileGrid min={96}>
            {(width) =>
              spoils.map(([id, count], i) => (
                <Animated.View key={id} style={itemStyle(2 + i)}>
                  <Pressable
                    onPress={() => setPicked(choice === id ? null : id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: choice === id }}
                    accessibilityLabel={`${SPOIL_NAMES[id]}, ${count}, ${coinCount(spoilPrice(id))} each`}
                    testID={`wilfred-spoil-${id}`}
                    style={({ pressed }) => [pressed && styles.pressed]}
                  >
                    <ItemTile width={width} look={choice === id ? "on" : "plain"} art={<ArtImage picture={SPOIL_ART[id]} style={styles.shell} />} name={SPOIL_NAMES[id]} lines={2} badge={<CountBadge count={`×${count}`} />} footer={<CoinText amount={spoilPrice(id)} style={styles.tilePrice} />} />
                  </Pressable>
                </Animated.View>
              ))
            }
          </TileGrid>
          {spoils.length > 0 && spare.length > 0 ? (
            <Text style={styles.section} accessibilityRole="header">
              Gear
            </Text>
          ) : null}
          <TileGrid>
            {(width) =>
              spare.map((id, i) => (
                <Animated.View key={id} style={itemStyle(2 + spoils.length + i)} testID={`wilfred-spare-${id}`}>
                  <ItemTile
                    width={width}
                    art={<GearThumb item={id} size={44} />}
                    name={GEAR[id].name}
                    stat={<StatChip icon={statIcon(GEAR[id].slot === "sword")} value={statValue(id)} />}
                    footer={
                      <TapBox
                        onPress={() => void run(async () => `Sold for ${(await sellGear({ item: id, keeper })).coins} coins.`, "sell")}
                        disabled={working}
                        accessibilityRole="button"
                        accessibilityLabel={`Sell the ${GEAR[id].name} for ${sellPrice(id)} coins`}
                        testID={`wilfred-sell-${id}`}
                        look={styles.tileSoft}
                        dim={working}
                      >
                        <Text style={styles.softText}>Sell</Text>
                        <GoldCoin size={12} />
                        <Text style={styles.softText}>{sellPrice(id)}</Text>
                      </TapBox>
                    }
                  />
                </Animated.View>
              ))
            }
          </TileGrid>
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
                onPress={() => void run(async () => `Sold for ${coinCount((await sellSpoils({ stack: choice, keeper })).coins)}.`, "sell")}
                disabled={working}
                accessibilityRole="button"
                accessibilityLabel={`Sell these spoils for ${coinCount((spoils.find(([id]) => id === choice)?.[1] ?? 0) * spoilPrice(choice))}`}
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
                onPress={() => void run(async () => `Sold for ${coinCount((await sellSpoils({ keeper })).coins)}.`, "sell")}
                disabled={working}
                accessibilityRole="button"
                accessibilityLabel={`Sell all spoils for ${coinCount(allSpoils)}`}
                testID="wilfred-sell-all"
                look={styles.buy}
                box={styles.push}
                dim={working}
              >
                <Text style={styles.buyText}>Sell spoils</Text>
                <GoldCoin size={18} />
                <Text style={styles.buyText}>{allSpoils}</Text>
              </TapBox>
            ) : null}
          </View>
        ) : null}
      </>
    );
  }

  const ids: GearId[] = tab === "swords" ? gearSoldBy(keeper, "sword") : [...gearSoldBy(keeper, "helmet"), ...gearSoldBy(keeper, "body")];
  const action = (id: GearId) => {
    const spec: GearSpec = GEAR[id];
    const slot = spec.slot;
    if (worn[slot] === id)
      return (
        <View style={styles.equipped}>
          <Ionicons name="checkmark-circle" size={14} color={gold.light} />
          <Text style={styles.equippedText}>Equipped</Text>
        </View>
      );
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
          look={styles.tileSoft}
          dim={working || !ready}
        >
          {ready ? null : <Ionicons name="lock-closed" size={11} color={glass.text} />}
          <Text style={styles.softText} numberOfLines={1}>
            {ready ? "Equip" : level < spec.level ? `Lv. ${spec.level}` : spec.job ? JOBS[spec.job].name : "Locked"}
          </Text>
        </TapBox>
      );
    }
    const lockedTo = classLockOf(id, job);
    if (lockedTo) {
      return (
        <View style={styles.locked} accessible accessibilityLabel={`${GEAR[id].name}: ${classOnlyLabel(lockedTo)}`}>
          <Ionicons name="lock-closed" size={11} color={glass.muted} />
          <Text style={styles.lockedText} numberOfLines={1} testID={`wilfred-locked-${id}`}>
            {classOnlyLabel(lockedTo)}
          </Text>
        </View>
      );
    }
    const short = balance < GEAR[id].price;
    return (
      <TapBox
        onPress={() => buy({ name: GEAR[id].name, price: GEAR[id].price, art: <GearThumb item={id} size={44} />, buy: async () => (await buyGear({ item: id, keeper }), `${GEAR[id].name} bought.`) })}
        disabled={working || short}
        accessibilityRole="button"
        accessibilityLabel={`Buy the ${GEAR[id].name} for ${GEAR[id].price} coins`}
        testID={`wilfred-buy-${id}`}
        look={styles.tileBuy}
        dim={working || short}
      >
        <GoldCoin size={13} />
        <Text style={styles.tileBuyText}>{GEAR[id].price}</Text>
      </TapBox>
    );
  };
  const groups = (tab === "swords" ? [ids] : [ids.filter((id) => GEAR[id].slot === "helmet"), ids.filter((id) => GEAR[id].slot === "body")]).filter((group) => group.length > 0);
  return (
    <>
      <SharpScrollView style={styles.scroll} contentContainerStyle={styles.list}>
        {groups.map((group, g) => (
          <View key={GEAR[group[0]].slot} style={styles.group}>
            {tab === "armour" ? (
              <Text style={styles.section} accessibilityRole="header">
                {SLOT_NAMES[GEAR[group[0]].slot]}
              </Text>
            ) : null}
            <TileGrid>
              {(width) =>
                group.map((id, i) => {
                  const spec: GearSpec = GEAR[id];
                  const wearing = worn[spec.slot] === id;
                  const has = ownedCount(owned, id) > 0;
                  const lockedTo = has ? null : classLockOf(id, job);
                  return (
                    <Animated.View key={id} style={itemStyle(2 + g * 10 + i)}>
                      <ItemTile
                        width={width}
                        testID={`wilfred-item-${id}`}
                        look={wearing ? "on" : lockedTo ? "locked" : "plain"}
                        art={<GearThumb item={id} size={48} />}
                        name={spec.name}
                        lines={2}
                        corner={<Pill text={`Lv. ${spec.level}`} tone={level < spec.level ? "low" : "dark"} />}
                        badge={spec.job ? <JobBadge job={spec.job} size={18} /> : has && !wearing ? <Pill icon="checkmark" text={width >= OWNED_WORD_MIN ? "Owned" : undefined} label="Owned" tone="on" /> : null}
                        stat={<StatChip icon={statIcon(spec.slot === "sword")} value={statValue(id)} trend={compareToWorn(id, worn)} />}
                        footer={action(id)}
                      />
                    </Animated.View>
                  );
                })
              }
            </TileGrid>
          </View>
        ))}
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

const statValue = (id: GearId) => {
  const spec: GearSpec = GEAR[id];
  return spec.damage ? `${spec.damage.min}-${spec.damage.max}` : `${spec.defence ?? 0}`;
};

type Asking = { name: string; price: number; art: ReactNode; buy: () => Promise<string> };

const BuyConfirm = ({ asking, balance, onBuy, onCancel }: { asking: Asking; balance: number; onBuy: () => void; onCancel: () => void }) => (
  <View style={styles.confirmScrim} testID="wilfred-confirm">
    <PopIn style={styles.confirmCard} accessibilityViewIsModal>
      {asking.art}
      <Text style={styles.confirmTitle} accessibilityRole="header">{`Buy the ${asking.name}?`}</Text>
      <View style={styles.confirmLine} accessible accessibilityLabel={`${asking.price} coins, leaving ${balance - asking.price}`}>
        <View style={styles.price}>
          <GoldCoin size={16} />
          <Text style={styles.confirmPrice} testID="wilfred-confirm-price">{asking.price}</Text>
        </View>
        <View style={styles.after}>
          <GoldCoin size={12} />
          <Text style={styles.afterText}>{balance}</Text>
          <Ionicons name="arrow-forward" size={12} color={glass.muted} />
          <Text style={styles.afterText} testID="wilfred-confirm-after">{balance - asking.price}</Text>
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
    </PopIn>
  </View>
);

const styles = StyleSheet.create({
  confirmScrim: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", backgroundColor: colours.confirmScrim, borderRadius: 24 },
  confirmCard: { width: 260, alignItems: "center", gap: 10, padding: 16, borderRadius: 20, backgroundColor: tiles.board, borderWidth: 2, borderColor: gold.light },
  confirmTitle: { color: glass.text, fontWeight: "800", fontSize: 16, textAlign: "center" },
  confirmLine: { alignItems: "center", gap: 4 },
  confirmPrice: { color: gold.light, fontWeight: "900", fontSize: 22, fontVariant: ["tabular-nums"] },
  after: { flexDirection: "row", alignItems: "center", gap: 4 },
  afterText: { color: glass.muted, fontWeight: "800", fontSize: 12, fontVariant: ["tabular-nums"] },
  confirmButtons: { flexDirection: "row", gap: 10, marginTop: 4 },
  scroll: { flexGrow: 0 },
  list: { gap: 8, paddingHorizontal: 12, paddingBottom: 12 },
  group: { gap: 6 },
  emptyBox: { alignItems: "center", gap: 6, paddingVertical: 18 },
  empty: { color: glass.muted, fontSize: 14, fontWeight: "600", textAlign: "center" },
  section: { color: glass.muted, fontWeight: "800", fontSize: 12, letterSpacing: 0.6, textTransform: "uppercase", paddingTop: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 14, backgroundColor: tiles.tile, borderWidth: 2, borderColor: tiles.edge },
  grow: { flex: 1, gap: 4 },
  shell: { width: 44, height: 38 },
  potionArt: { width: 60, height: 56, alignItems: "center", justifyContent: "flex-start" },
  potionHeld: { position: "absolute", bottom: 0, left: 0, right: 0, alignItems: "center" },
  name: { color: glass.text, fontWeight: "800", fontSize: 14 },
  facts: { flexDirection: "row", gap: 6 },
  price: { flexDirection: "row", alignItems: "center", gap: 4 },
  tilePrice: { alignSelf: "center", height: 30 },
  equipped: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, height: 30, marginVertical: 7, borderRadius: 15, borderWidth: 1.5, borderColor: gold.light },
  equippedText: { color: gold.light, fontWeight: "900", fontSize: 12 },
  soft: { flexDirection: "row", gap: 5, height: 34, paddingHorizontal: 12, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: glass.rowPressed },
  tileSoft: { flexDirection: "row", gap: 4, height: 30, paddingHorizontal: 10, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: glass.rowPressed, alignSelf: "stretch" },
  softText: { color: glass.text, fontWeight: "800", fontSize: 13 },
  tileBuy: { flexDirection: "row", gap: 4, height: 30, paddingHorizontal: 10, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: hud.accent, alignSelf: "stretch" },
  tileBuyText: { color: hud.onAccent, fontWeight: "900", fontSize: 14, fontVariant: ["tabular-nums"] },
  buyPack: { height: 44, minWidth: 54, paddingHorizontal: 8, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: hud.accent },
  packPrice: { flexDirection: "row", alignItems: "center", gap: 3 },
  packPriceText: { color: hud.onAccent, fontWeight: "800", fontSize: 11 },
  locked: { flexDirection: "row", gap: 3, alignItems: "center", justifyContent: "center", height: 30, marginVertical: 7, borderRadius: 15, backgroundColor: tiles.badge, borderWidth: 1, borderColor: tiles.line },
  lockedText: { flexShrink: 1, color: glass.muted, fontWeight: "800", fontSize: 10 },
  buySmall: { height: 34, paddingHorizontal: 14, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: hud.accent },
  bar: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: glass.edge },
  error: { color: glass.error, fontSize: 12, flex: 1 },
  push: { marginLeft: "auto" },
  buy: { flexDirection: "row", alignItems: "center", gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: hud.accent },
  buyText: { color: hud.onAccent, fontWeight: "800", fontSize: 15 },
  pressed: { opacity: 0.7 },
});
