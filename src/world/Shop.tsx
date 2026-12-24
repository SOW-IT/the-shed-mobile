import { fonts } from "@/theme";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SharpScrollView } from "@/components/ui/SharpScrollView";
import { FURNITURE, FURNITURE_IDS, MAX_OWNED_EACH, WALLPAPER_IDS, WALLPAPERS, type FurnitureId, type WallpaperId } from "@shared/home";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "../../convex/_generated/api";
import { GoldCoin } from "@/components/games/GoldCoin";
import { blurBehind, Bust, itemStyle, NameAnimalDialog, popStyle, scrimStyle, useOverlayClock } from "./Overlays";
import { glass, gold, hud } from "./palette";
import { TapBox } from "./plains/TapBox";
import { useShopArea } from "./shopArea";
import { FurnitureThumb, WallpaperSwatch } from "./Thumb";
import { bagStacks, CROP_IDS, CROPS, MAX_SEED_BUY, sellAllTotal, stackLabel, wiltLine, type CropId } from "@shared/farm";
import { CropThumb, SeedCluster } from "./Farm";
import { ANIMALS, BUILDINGS, buildingFor, cleanName, FEED_BUYS, FEED_IDS, FEEDS, GOODS, goodsList, goodsTotal, life, NAME_MAX, NAME_TAG_PRICE, type AnimalId, type FeedId } from "@shared/animals";
import { AnimalThumb, FeedThumb, GoodThumb, TagThumb } from "./Animals";
import { KEEPERS, SHOP_TABS, type Keeper, type Tab } from "./shopTabs";
import { Days } from "./FarmPanels";
import { GearShop } from "./plains/GearShop";
import { TempleTab } from "./plains/Temple";
import { isDungeonPlace } from "@shared/world";
import { ClassTab } from "./plains/ClassTab";
import { playEffect } from "./effects";

type Wallet = { balance: number; items: Record<string, number>; wallpapers: string[] };
type FarmShop = {
  crops: Record<string, number>;
  seeds: Record<string, number>;
  goods: Record<string, number>;
  feed: Record<string, number>;
  nameTags: number;
  buySeeds: (crop: string, count: number) => Promise<string | null>;
  buyFeed: (feed: string, count: number) => Promise<string | null>;
  buyNameTag: () => Promise<string | null>;
  buyAnimal: (kind: AnimalId, name: string) => Promise<string | null>;
  suggestName: (kind: AnimalId) => string;
  serverNow: () => number;
  sell: (stack?: string) => Promise<{ coins: number } | string>;
};

const ANIMAL_IDS = Object.keys(ANIMALS) as AnimalId[];

const Price = ({ amount }: { amount: number }) => (
  <View style={styles.price}>
    <GoldCoin size={14} />
    <Text style={styles.priceText}>{amount}</Text>
  </View>
);

export const ShopPanel = ({
  open,
  keeper,
  top: worldTop,
  bottom: worldBottom,
  wallet,
  onClose,
  onBought,
  farm,
}: {
  open: boolean;
  keeper: Keeper;
  top: number;
  bottom: number;
  wallet: Wallet | null | undefined;
  onClose: () => void;
  onBought: (text: string) => void;
  farm: FarmShop;
}) => {
  const overlay = useOverlayClock(open);
  const area = useShopArea();
  const { width, height } = area;
  const top = area.top ?? worldTop;
  const bottom = area.bottom ?? worldBottom;
  const [tabs, setTabs] = useState<{ keeper: Keeper; tab: Tab }>({ keeper, tab: SHOP_TABS[keeper][0].id });
  if (tabs.keeper !== keeper) setTabs({ keeper, tab: SHOP_TABS[keeper][0].id });
  const tab = tabs.keeper === keeper ? tabs.tab : SHOP_TABS[keeper][0].id;
  const setTab = (next: Tab) => setTabs({ keeper, tab: next });
  const who = KEEPERS[keeper];
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [many, setMany] = useState(1);
  const [naming, setNaming] = useState<{ kind: AnimalId; open: boolean }>({ kind: "chicken", open: false });
  const [name, setName] = useState("");
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setError(null);
      setPicked(null);
      setMany(1);
      setNaming((was) => ({ ...was, open: false }));
    }
  }
  const buy = useMutation(api.worldHome.buy);
  const pens = useQuery(api.animals.pens, open && keeper === "josh" ? {} : "skip");
  if (!overlay.mounted) return null;
  const panelWidth = Math.min(440, width - 28);
  const tile = Math.floor((panelWidth - 24 - 16 - 6) / 3);
  const balance = wallet?.balance ?? 0;
  const ids: readonly string[] = tab === "furniture" ? FURNITURE_IDS : tab === "wallpaper" ? WALLPAPER_IDS.filter((id) => WALLPAPERS[id].price > 0) : tab === "seeds" ? CROP_IDS : [...bagStacks(farm.crops).map((stack) => stack.key), ...goodsList(farm.goods).map((good) => good.id)];
  const priceOf = (id: string) => (tab === "furniture" ? FURNITURE[id as FurnitureId].price : WALLPAPERS[id as WallpaperId].price);
  const labelOf = (id: string) => (tab === "furniture" ? FURNITURE[id as FurnitureId].label : WALLPAPERS[id as WallpaperId].label);
  const owned = (id: string) => (tab === "furniture" ? (wallet?.items[id] ?? 0) : wallet?.wallpapers.includes(id) ? 1 : 0);
  const soldOut = (id: string) => (tab === "furniture" ? owned(id) >= MAX_OWNED_EACH : owned(id) > 0);
  const choice = picked && ids.includes(picked) ? picked : null;
  const stacks = bagStacks(farm.crops);
  const pickedStack = stacks.find((stack) => stack.key === picked);
  const goods = goodsList(farm.goods);
  const pickedGood = goods.find((good) => good.id === picked);
  const pickedValue = pickedStack ? pickedStack.count * pickedStack.price : pickedGood ? pickedGood.count * pickedGood.price : 0;
  const sellAll = sellAllTotal(farm.crops) + goodsTotal(farm.goods);
  const anythingToSell = stacks.length + goods.length > 0;
  const sendFeed = async (id: FeedId, count: number) => {
    setBusy(true);
    setError(null);
    const problem = await farm.buyFeed(id, count);
    setBusy(false);
    if (problem) setError(problem);
    else onBought(`${count} ${FEEDS[id].label.toLowerCase()} bought.`);
  };
  const sendTag = async () => {
    setBusy(true);
    setError(null);
    const problem = await farm.buyNameTag();
    setBusy(false);
    if (problem) setError(problem);
    else onBought("Name tag bought.");
  };
  const now = farm.serverNow();
  const stock = (id: AnimalId) => {
    const building = BUILDINGS[buildingFor(id)];
    const built = pens?.buildings.includes(buildingFor(id)) ?? false;
    const here = (pens?.animals ?? []).filter((a) => a.kind === id && life(a, now).mood !== "gone").length;
    const note = pens === undefined ? "" : !built ? `Needs a ${building.short.toLowerCase()} in your backyard` : `${here} / ${building.capacity} in your ${building.short.toLowerCase()}`;
    return { building, built, here, room: built && here < building.capacity, note };
  };
  const pickAnimal = (id: AnimalId) => {
    setError(null);
    setName(farm.suggestName(id));
    setNaming({ kind: id, open: true });
  };
  const sendAnimal = async (id: AnimalId) => {
    setBusy(true);
    setError(null);
    const problem = await farm.buyAnimal(id, name);
    setBusy(false);
    if (problem) setError(problem);
    else {
      setNaming({ kind: id, open: false });
      onBought(`${cleanName(name) ?? name} is in your ${stock(id).building.short.toLowerCase()}.`);
    }
  };
  const namingYoung = ANIMALS[naming.kind].stages[0].toLowerCase();
  const namingPrice = ANIMALS[naming.kind].price;
  const seedCost = (id: string) => CROPS[id as CropId].seed * many;
  const sendSeeds = async (id: string) => {
    setBusy(true);
    setError(null);
    const problem = await farm.buySeeds(id, many);
    setBusy(false);
    if (problem) setError(problem);
    else {
      playEffect("buy");
      onBought(`${many} ${CROPS[id as CropId].label} seed${many === 1 ? "" : "s"} bought.`);
    }
  };
  const sendSell = async (stack?: string) => {
    setBusy(true);
    setError(null);
    const reply = await farm.sell(stack);
    setBusy(false);
    if (typeof reply === "string") setError(reply);
    else {
      setPicked(null);
      playEffect("sell");
      onBought(`Sold for ${reply.coins} coins.`);
    }
  };
  const send = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      await buy({ item: id });
      playEffect("buy");
      onBought(`${labelOf(id)} bought.`);
      setPicked(null);
    } catch (e) {
      setError(e instanceof ConvexError ? String(e.data) : "That didn't go through. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={open ? "box-none" : "none"}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close the shop" testID="world-shop-close">
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, scrimStyle(overlay)]} />
      </Pressable>
      <Animated.View style={[styles.panel, blurBehind, { top, width: panelWidth, maxHeight: Math.max(300, height - top - bottom) }, popStyle(overlay)]} testID="world-shop">
        <Animated.View style={[styles.header, itemStyle(overlay, 0)]}>
          <Bust look={who.look} size={40} />
          <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
            {who.name}
          </Text>
          <View style={styles.grow} />
          <View style={styles.balance} accessibilityLabel={`${balance} coins`}>
            <GoldCoin size={18} />
            <Text style={styles.balanceText}>{balance}</Text>
          </View>
          <TapBox onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" look={styles.close} box={styles.closeTap}>
            <Ionicons name="close" size={18} color={glass.text} />
          </TapBox>
        </Animated.View>
        <Animated.View style={[styles.tabs, itemStyle(overlay, 1)]}>
          {SHOP_TABS[keeper].map((t) => (
            <Pressable
              key={t.id}
              onPress={() => {
                setTab(t.id);
                setPicked(null);
                setError(null);
                setMany(1);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === t.id }}
              accessibilityLabel={t.label}
              testID={`world-shop-tab-${t.id}`}
              style={[styles.tab, tab === t.id && styles.tabOn]}
            >
              <Text style={styles.tabIcon}>{t.icon}</Text>
              <Text style={styles.tabText} numberOfLines={1}>
                {t.label}
              </Text>
            </Pressable>
          ))}
        </Animated.View>
        {isDungeonPlace(tab) ? (
          <TempleTab dungeon={tab} onAsked={onClose} />
        ) : tab === "class" ? (
          <ClassTab keeper={keeper} balance={balance} onDone={onBought} />
        ) : keeper === "wilfred" || keeper === "danielkim" || keeper === "wilfredcamp" ? (
          <GearShop keeper={keeper} tab={tab === "armour" || tab === "sell" || tab === "potions" ? tab : "swords"} balance={balance} itemStyle={(n) => itemStyle(overlay, n)} onDone={onBought} />
        ) : (
          <>
        {tab === "seeds" ? (
          <SharpScrollView style={styles.scroll} contentContainerStyle={styles.grid}>
            {CROP_IDS.map((id, i) => (
              <Animated.View key={id} style={itemStyle(overlay, 2 + i)}>
                <Pressable
                  onPress={() => {
                    setError(null);
                    setMany(1);
                    setPicked(choice === id ? null : id);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: choice === id }}
                  accessibilityLabel={`${CROPS[id].label} seeds, ${CROPS[id].seed} coins, ${CROPS[id].days} days to grow${(farm.seeds[id] ?? 0) > 0 ? `, you have ${farm.seeds[id]}` : ""}`}
                  testID={`world-shop-seed-${id}`}
                  style={({ pressed }) => [styles.card, { width: tile }, choice === id && styles.cardOn, pressed && styles.pressed]}
                >
                  <SeedCluster crop={id} size={tile - 34} dish />
                  <Text style={styles.cardName} numberOfLines={1}>
                    {CROPS[id].label}
                  </Text>
                  <View style={styles.cardRow}>
                    <Price amount={CROPS[id].seed} />
                    <Days n={CROPS[id].days} />
                  </View>
                  {(farm.seeds[id] ?? 0) > 0 ? (
                    <View style={styles.owned}>
                      <Text style={styles.ownedText}>×{farm.seeds[id]}</Text>
                    </View>
                  ) : null}
                </Pressable>
              </Animated.View>
            ))}
          </SharpScrollView>
        ) : tab === "animals" ? (
          <SharpScrollView style={styles.scroll} contentContainerStyle={styles.list}>
            {ANIMAL_IDS.map((id, i) => {
              const { building, built, here, room, note } = stock(id);
              const price = ANIMALS[id].price;
              const off = busy || pens === undefined || !room || balance < price;
              return (
                <Animated.View key={id} style={[styles.stack, itemStyle(overlay, 2 + i)]} testID={`world-shop-animal-${id}`}>
                  <AnimalThumb kind={id} stage={0} size={40} />
                  <View style={styles.feedText}>
                    <Text style={styles.stackName} numberOfLines={1}>
                      {ANIMALS[id].label}
                    </Text>
                    {pens === undefined ? null : (
                      <View style={styles.pips} accessible accessibilityLabel={note} testID={`world-shop-animal-${id}-room`}>
                        {built ? null : <Ionicons name="lock-closed" size={12} color={glass.muted} />}
                        {Array.from({ length: building.capacity }, (_, n) => (
                          <View key={n} style={[styles.pip, !built && styles.pipLocked, n < here && styles.pipFull]} />
                        ))}
                      </View>
                    )}
                  </View>
                  <Pressable
                    onPress={() => pickAnimal(id)}
                    disabled={off}
                    accessibilityRole="button"
                    accessibilityLabel={`Buy a ${ANIMALS[id].stages[0].toLowerCase()} for ${price} coins`}
                    testID={`world-shop-animal-${id}-buy`}
                    style={({ pressed }) => [styles.animalBuy, off && styles.buyOff, pressed && styles.pressed]}
                  >
                    <GoldCoin size={16} />
                    <Text style={styles.plusText}>{price}</Text>
                  </Pressable>
                </Animated.View>
              );
            })}
            <Animated.View style={[styles.full, itemStyle(overlay, 2 + ANIMAL_IDS.length)]}>
              <Text style={styles.section} accessibilityRole="header">
                Feed and name tags
              </Text>
            </Animated.View>
            {FEED_IDS.map((id) => (
              <View key={id} style={[styles.stack, styles.full]} testID={`world-shop-feed-${id}`}>
                <FeedThumb feed={id} size={36} />
                <View style={styles.feedText}>
                  <Text style={styles.stackName} numberOfLines={1}>
                    {FEEDS[id].label}
                  </Text>
                  <Price amount={FEEDS[id].price} />
                </View>
                {(farm.feed[id] ?? 0) > 0 ? <Text style={styles.stackCount}>×{farm.feed[id]}</Text> : null}
                {FEED_BUYS.map((count) => (
                  <Pressable
                    key={count}
                    onPress={() => void sendFeed(id, count)}
                    disabled={busy || balance < FEEDS[id].price * count}
                    accessibilityRole="button"
                    accessibilityLabel={`Buy ${count} ${FEEDS[id].label.toLowerCase()} for ${FEEDS[id].price * count} coins`}
                    testID={`world-shop-feed-${id}-${count}`}
                    style={({ pressed }) => [styles.plus, (busy || balance < FEEDS[id].price * count) && styles.buyOff, pressed && styles.pressed]}
                  >
                    <Text style={styles.plusText}>+{count}</Text>
                  </Pressable>
                ))}
              </View>
            ))}
            <View style={[styles.stack, styles.full]} testID="world-shop-nametag">
              <TagThumb size={36} />
              <View style={styles.feedText}>
                <Text style={styles.stackName} numberOfLines={1}>
                  Name tag
                </Text>
                <Price amount={NAME_TAG_PRICE} />
              </View>
              {farm.nameTags > 0 ? <Text style={styles.stackCount}>×{farm.nameTags}</Text> : null}
              <Pressable
                onPress={() => void sendTag()}
                disabled={busy || balance < NAME_TAG_PRICE}
                accessibilityRole="button"
                accessibilityLabel={`Buy a name tag for ${NAME_TAG_PRICE} coins`}
                testID="world-shop-nametag-buy"
                style={({ pressed }) => [styles.plus, (busy || balance < NAME_TAG_PRICE) && styles.buyOff, pressed && styles.pressed]}
              >
                <Text style={styles.plusText}>+1</Text>
              </Pressable>
            </View>
            {error && !naming.open ? (
              <Text style={styles.listError} numberOfLines={2}>
                {error}
              </Text>
            ) : null}
          </SharpScrollView>
        ) : tab === "sell" ? (
          <SharpScrollView style={styles.scroll} contentContainerStyle={styles.list}>
            {!anythingToSell ? (
              <Text style={styles.empty} testID="world-shop-sell-empty">
                Nothing to sell
              </Text>
            ) : null}
            {stacks.map((stack, i) => (
              <Animated.View key={stack.key} style={itemStyle(overlay, 2 + i)}>
                <Pressable
                  onPress={() => {
                    setError(null);
                    setPicked(choice === stack.key ? null : stack.key);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: choice === stack.key }}
                  accessibilityLabel={`${stackLabel(stack.crop, stack.wilts)}, ${stack.count}, ${stack.price} coins each`}
                  testID={`world-shop-stack-${stack.key}`}
                  style={({ pressed }) => [styles.stack, choice === stack.key && styles.cardOn, pressed && styles.pressed]}
                >
                  <CropThumb crop={stack.crop} size={40} />
                  <View style={styles.stackText}>
                    <Text style={styles.stackName} numberOfLines={1}>
                      {CROPS[stack.crop].label}
                    </Text>
                    {wiltLine(stack.wilts) ? <Text style={styles.stackNote}>{wiltLine(stack.wilts)}</Text> : null}
                  </View>
                  <Text style={styles.stackCount}>×{stack.count}</Text>
                  <Price amount={stack.price} />
                </Pressable>
              </Animated.View>
            ))}
            {goods.map((good, i) => (
              <Animated.View key={good.id} style={itemStyle(overlay, 2 + stacks.length + i)}>
                <Pressable
                  onPress={() => {
                    setError(null);
                    setPicked(choice === good.id ? null : good.id);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: choice === good.id }}
                  accessibilityLabel={`${GOODS[good.id].label}, ${good.count}, ${good.price} coins each`}
                  testID={`world-shop-stack-${good.id}`}
                  style={({ pressed }) => [styles.stack, choice === good.id && styles.cardOn, pressed && styles.pressed]}
                >
                  <GoodThumb good={good.id} size={40} />
                  <Text style={styles.stackName} numberOfLines={1}>
                    {GOODS[good.id].label}
                  </Text>
                  <Text style={styles.stackCount}>×{good.count}</Text>
                  <Price amount={good.price} />
                </Pressable>
              </Animated.View>
            ))}
          </SharpScrollView>
        ) : (
        <SharpScrollView style={styles.scroll} contentContainerStyle={styles.grid}>
          {ids.map((id, i) => {
            const have = owned(id);
            const out = soldOut(id);
            return (
              <Animated.View key={id} style={itemStyle(overlay, 2 + i)}>
                <Pressable
                  onPress={() => {
                    setError(null);
                    setPicked(choice === id ? null : id);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: choice === id, disabled: out }}
                  accessibilityLabel={`${labelOf(id)}, ${priceOf(id)} coins${have > 0 ? `, you have ${tab === "furniture" ? have : "it"}` : ""}`}
                  testID={`world-shop-${id}`}
                  style={({ pressed }) => [styles.card, { width: tile }, choice === id && styles.cardOn, pressed && styles.pressed]}
                >
                  {tab === "furniture" ? <FurnitureThumb item={id as FurnitureId} size={tile - 12} /> : <WallpaperSwatch id={id as WallpaperId} size={tile - 12} />}
                  <Price amount={priceOf(id)} />
                  {have > 0 ? (
                    <View style={styles.owned}>
                      {tab === "furniture" ? <Text style={styles.ownedText}>×{have}</Text> : <Ionicons name="checkmark" size={12} color={hud.onAccent} />}
                    </View>
                  ) : null}
                </Pressable>
              </Animated.View>
            );
          })}
        </SharpScrollView>
        )}
        {tab === "seeds" && choice ? (
          <View style={styles.buyBar}>
            <View style={styles.stepper}>
              <Pressable onPress={() => setMany((n) => Math.max(1, n - 1))} disabled={many <= 1} accessibilityRole="button" accessibilityLabel="One fewer" testID="world-shop-fewer" style={[styles.step, many <= 1 && styles.buyOff]}>
                <Ionicons name="remove" size={16} color={glass.text} />
              </Pressable>
              <Text style={styles.stepCount} testID="world-shop-many">
                {many}
              </Text>
              <Pressable onPress={() => setMany((n) => Math.min(MAX_SEED_BUY, n + 1))} disabled={many >= MAX_SEED_BUY} accessibilityRole="button" accessibilityLabel="One more" testID="world-shop-more" style={[styles.step, many >= MAX_SEED_BUY && styles.buyOff]}>
                <Ionicons name="add" size={16} color={glass.text} />
              </Pressable>
            </View>
            {error ? (
              <Text style={styles.error} numberOfLines={2}>
                {error}
              </Text>
            ) : null}
            <Pressable
              onPress={() => void sendSeeds(choice)}
              disabled={busy || balance < seedCost(choice)}
              accessibilityRole="button"
              accessibilityLabel={`Buy ${many} ${CROPS[choice as CropId].label} seeds for ${seedCost(choice)} coins`}
              testID="world-shop-buy-seeds"
              style={({ pressed }) => [styles.buy, (busy || balance < seedCost(choice)) && styles.buyOff, pressed && styles.pressed]}
            >
              {balance < seedCost(choice) ? null : <Text style={styles.buyText}>Buy</Text>}
              <GoldCoin size={18} />
              <Text style={styles.buyText}>{seedCost(choice)}</Text>
            </Pressable>
          </View>
        ) : tab === "sell" ? (
          anythingToSell ? (
            <View style={styles.buyBar}>
              {error ? (
                <Text style={styles.error} numberOfLines={2}>
                  {error}
                </Text>
              ) : null}
              {choice ? (
                <Pressable
                  onPress={() => void sendSell(choice)}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel="Sell this stack"
                  testID="world-shop-sell-one"
                  style={({ pressed }) => [styles.sellOne, busy && styles.buyOff, pressed && styles.pressed]}
                >
                  <Text style={styles.sellOneText}>Sell</Text>
                  <GoldCoin size={14} />
                  <Text style={styles.sellOneText}>{pickedValue}</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => void sendSell()}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={`Sell all for ${sellAll} coins`}
                testID="world-shop-sell-all"
                style={({ pressed }) => [styles.buy, busy && styles.buyOff, pressed && styles.pressed]}
              >
                <Text style={styles.buyText}>Sell all</Text>
                <GoldCoin size={18} />
                <Text style={styles.buyText}>{sellAll}</Text>
              </Pressable>
            </View>
          ) : null
        ) : choice ? (
          <View style={styles.buyBar}>
            <Text style={styles.buyName} numberOfLines={1}>
              {labelOf(choice)}
            </Text>
            {error ? (
              <Text style={styles.error} numberOfLines={2}>
                {error}
              </Text>
            ) : null}
            <Pressable
              onPress={() => void send(choice)}
              disabled={busy || soldOut(choice) || balance < priceOf(choice)}
              accessibilityRole="button"
              accessibilityLabel={`Buy ${labelOf(choice)} for ${priceOf(choice)} coins`}
              testID="world-shop-buy"
              style={({ pressed }) => [styles.buy, (busy || soldOut(choice) || balance < priceOf(choice)) && styles.buyOff, pressed && styles.pressed]}
            >
              {soldOut(choice) ? (
                <Text style={styles.buyText}>Owned</Text>
              ) : (
                <>
                  {balance < priceOf(choice) ? null : <Text style={styles.buyText}>Buy</Text>}
                  <GoldCoin size={18} />
                  <Text style={styles.buyText}>{priceOf(choice)}</Text>
                </>
              )}
            </Pressable>
          </View>
        ) : null}
          </>
        )}
      </Animated.View>
      <NameAnimalDialog
        open={open && naming.open}
        top={top}
        title={`Name your ${namingYoung}`}
        text="Pick a name, or keep this one."
        art={<AnimalThumb kind={naming.kind} stage={0} size={56} />}
        name={name}
        maxLength={NAME_MAX}
        price={
          <>
            <Text style={styles.buyText}>Buy</Text>
            <GoldCoin size={16} />
            <Text style={styles.buyText}>{namingPrice}</Text>
          </>
        }
        buyLabel={`Buy for ${namingPrice} coins`}
        canBuy={!busy && stock(naming.kind).room && balance >= namingPrice && cleanName(name) !== null}
        busy={busy}
        error={naming.open ? error : null}
        onName={setName}
        onCancel={() => {
          setError(null);
          setNaming((was) => ({ ...was, open: false }));
        }}
        onBuy={() => void sendAnimal(naming.kind)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  scrim: { backgroundColor: glass.scrim },
  panel: { position: "absolute", alignSelf: "center", borderRadius: 24, backgroundColor: glass.panel, borderWidth: 1.5, borderColor: glass.edge, paddingTop: 12, overflow: "hidden", transformOrigin: "top" },
  header: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingBottom: 10 },
  title: { fontFamily: fonts.display, fontSize: 19, color: glass.text, flexShrink: 1 },
  grow: { flex: 1 },
  balance: { flexDirection: "row", alignItems: "center", gap: 4, height: 28, paddingHorizontal: 8, borderRadius: 14, backgroundColor: glass.row },
  balanceText: { color: gold.light, fontFamily: fonts.display, fontSize: 14 },
  // The 30pt circle in a 44pt tap box; the margins hand back what the box adds, so the header keeps its height.
  closeTap: { margin: -7, borderRadius: 22 },
  close: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: glass.row },
  pressed: { opacity: 0.7 },
  tabs: { flexDirection: "row", gap: 6, paddingHorizontal: 12, paddingBottom: 8 },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", gap: 1, height: 46, borderRadius: 16, backgroundColor: glass.row },
  tabOn: { backgroundColor: glass.here },
  tabIcon: { fontSize: 16 },
  tabText: { color: glass.text, fontWeight: "700", fontSize: 12 },
  cardName: { color: glass.text, fontWeight: "700", fontSize: 12.5 },
  full: { width: "100%" },
  section: { color: glass.muted, fontWeight: "800", fontSize: 12, letterSpacing: 0.6, textTransform: "uppercase", paddingTop: 6 },
  feedText: { flex: 1, gap: 2, alignItems: "flex-start" },
  plus: { minWidth: 40, height: 32, paddingHorizontal: 8, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: hud.accent },
  plusText: { color: hud.onAccent, fontWeight: "800", fontSize: 14 },
  pips: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 14 },
  pip: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5, borderColor: hud.primary },
  pipFull: { backgroundColor: hud.primary },
  pipLocked: { borderColor: glass.muted, borderStyle: "dashed" },
  animalBuy: { flexDirection: "row", alignItems: "center", gap: 5, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: hud.accent },
  cardRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  list: { gap: 6, paddingHorizontal: 12, paddingBottom: 12 },
  empty: { color: glass.muted, fontSize: 14, fontWeight: "600", textAlign: "center", paddingVertical: 18 },
  stack: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, backgroundColor: glass.row, borderWidth: 2, borderColor: "transparent" },
  stackText: { flex: 1 },
  stackName: { color: glass.text, fontWeight: "700", fontSize: 14 },
  stackNote: { color: glass.muted, fontWeight: "600", fontSize: 12 },
  stackCount: { color: glass.text, fontWeight: "800", fontSize: 14 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 6 },
  step: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: glass.rowPressed },
  stepCount: { minWidth: 22, textAlign: "center", color: glass.text, fontFamily: fonts.display, fontSize: 17 },
  sellOne: { flexDirection: "row", gap: 5, height: 40, paddingHorizontal: 14, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: glass.rowPressed },
  sellOneText: { color: glass.text, fontWeight: "800", fontSize: 14 },
  scroll: { flexGrow: 0 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 12, paddingBottom: 12 },
  card: { alignItems: "center", gap: 4, padding: 6, borderRadius: 16, backgroundColor: glass.row, borderWidth: 2, borderColor: "transparent" },
  cardOn: { borderColor: gold.light },
  price: { flexDirection: "row", alignItems: "center", gap: 3 },
  priceText: { color: gold.light, fontWeight: "800", fontSize: 13 },
  owned: { position: "absolute", top: 4, right: 4, minWidth: 20, height: 20, paddingHorizontal: 4, borderRadius: 10, backgroundColor: hud.accent, alignItems: "center", justifyContent: "center" },
  ownedText: { color: hud.onAccent, fontSize: 11, fontWeight: "800" },
  buyBar: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: glass.edge },
  buyName: { color: glass.text, fontFamily: fonts.display, fontSize: 16, flexShrink: 1 },
  error: { color: glass.error, fontSize: 12, flex: 1 },
  // In a column, flex: 1 can squash a line to nothing on iOS, so the Animals and feed tab's error doesn't flex.
  listError: { color: glass.error, fontSize: 12.5, textAlign: "center" },
  buy: { marginLeft: "auto", flexDirection: "row", alignItems: "center", gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: hud.accent },
  buyOff: { opacity: 0.45 },
  buyText: { color: hud.onAccent, fontWeight: "800", fontSize: 15 },
});
