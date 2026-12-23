import { paperOf, PARTY_TIME, POP_TIME } from "@/lib/golf/golfEffects";
import { fonts } from "@/theme";
import { worldColours } from "@/worldColours";
import { StyleSheet, Text, View } from "react-native";

const c = worldColours.golf;
const PAPERS = [c.aimHot, c.slider, c.lilyBloom, c.water, c.lily] as const;
const PAPER_W = 8;
const PAPER_H = 13;

const easeOut = (share: number) => 1 - (1 - Math.min(1, Math.max(0, share))) ** 3;

export const GolfPop = ({ words, good, age, top, calm }: { words: string; good: boolean; age: number; top: number; calm: boolean }) => {
  if (age < 0 || age > POP_TIME) return null;
  const came = easeOut(age / 0.38);
  const gone = Math.max(0, (age - POP_TIME + 0.3) / 0.3) ** 2;
  const overshoot = Math.sin(Math.min(1, age / 0.6) * Math.PI) * 0.12;
  const moves = calm ? [] : [{ translateX: (came - 1) * 320 + gone * 420 }, { rotate: `${-4 + came}deg` }, { scale: 0.88 + came * 0.12 + overshoot }];
  return (
    <View pointerEvents="none" style={[styles.pop, { top }]}>
      <View style={[styles.sign, { backgroundColor: good ? c.aimHot : c.pill, transform: moves }]} testID="golf-pop">
        <Text style={[styles.words, { color: good ? c.ink : c.pillText }]}>{words}</Text>
      </View>
    </View>
  );
};

export const GolfPaper = ({ age, from, width, height, burst }: { age: number; from: { x: number; y: number }; width: number; height: number; burst: boolean }) => {
  if (age < 0 || age > PARTY_TIME) return null;
  const span = burst ? Math.min(width, 520) : width;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: Math.min(1, (PARTY_TIME - age) * 1.6) }]} testID="golf-confetti">
      {paperOf(burst ? 46 : 30, age, burst).map(({ key, x, y, turn, flip, tone, size }) => (
        <View
          key={key}
          style={[
            styles.paper,
            {
              left: from.x + x * span - PAPER_W / 2,
              top: from.y + y * (burst ? span * 1.2 : height),
              backgroundColor: PAPERS[tone],
              transform: [{ rotate: `${turn}deg` }, { scaleX: size }, { scaleY: size * flip }],
            },
          ]}
        />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  pop: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  sign: { paddingHorizontal: 26, paddingVertical: 12, borderRadius: 26 },
  words: { fontFamily: fonts.display, fontSize: 34 },
  paper: { position: "absolute", width: PAPER_W, height: PAPER_H, borderRadius: 2 },
});
