import { memo } from "react";
import { View } from "react-native";
import { GEAR, type GearId } from "@shared/plainsGear";
import { garden, plains as colours, shade } from "../palette";
import { gearColour, weaponLook } from "./gearLook";

/** Blade lengths and widths of a size-1 thumbnail, per kind: a dagger is short, a greatsword long and broad. */
const BLADES = { sword: { long: 0.58, wide: 0.13, guard: 0.38 }, dagger: { long: 0.36, wide: 0.12, guard: 0.3 }, greatsword: { long: 0.66, wide: 0.2, guard: 0.5 } } as const;

const Halo = ({ colour, size }: { colour: string; size: number }) => (
  <View style={{ position: "absolute", left: size * 0.08, top: size * 0.08, width: size * 0.84, height: size * 0.84, borderRadius: size * 0.42, backgroundColor: colour, opacity: 0.4 }} />
);

const Gem = ({ colour, size, ink }: { colour: string; size: number; ink: number }) => (
  <View style={{ position: "absolute", width: size, height: size, backgroundColor: colour, borderColor: garden.ink, borderWidth: ink, transform: [{ rotate: "45deg" }] }} />
);

/** A weapon, tipped 45° up-right: its kind's shape in its own colours, a gem on the guard, a halo at the top tier. */
const WeaponThumb = ({ item, size }: { item: GearId; size: number }) => {
  const look = weaponLook(item);
  const ink = Math.max(1, size * 0.03);
  // Grows with tier, kept inside the square.
  const s = Math.min(1.08, look.size);
  const art =
    look.kind === "staff" ? (
      <>
        <View style={{ width: size * 0.24 * s, height: size * 0.24 * s, borderRadius: size * 0.12 * s, backgroundColor: look.gem ?? look.guard, borderColor: garden.ink, borderWidth: ink }} />
        <View style={{ width: size * 0.16, height: size * 0.06, marginTop: -ink, backgroundColor: look.guard, borderColor: garden.ink, borderWidth: ink, borderRadius: size * 0.02 }} />
        <View style={{ width: size * 0.08 * s, height: size * 0.6 * s, backgroundColor: look.main, borderColor: garden.ink, borderWidth: ink, borderRadius: size * 0.04 }} />
      </>
    ) : look.kind === "bow" ? (
      <View style={{ width: size * 0.36 * s, height: size * 0.8 * s, justifyContent: "center" }}>
        <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: size * 0.36 * s, borderTopLeftRadius: size * 0.36, borderBottomLeftRadius: size * 0.36, borderLeftWidth: size * 0.08, borderTopWidth: ink, borderBottomWidth: ink, borderColor: look.main }} />
        <View style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: Math.max(1, size * 0.02), backgroundColor: colours.bowString }} />
        <View style={{ width: size * 0.1, height: size * 0.16, backgroundColor: look.guard, borderColor: garden.ink, borderWidth: ink, alignItems: "center", justifyContent: "center" }}>
          {look.gem ? <Gem colour={look.gem} size={size * 0.08} ink={ink} /> : null}
        </View>
      </View>
    ) : (
      <>
        <View style={{ width: size * BLADES[look.kind].wide * s, height: size * BLADES[look.kind].long * s, backgroundColor: look.main, borderColor: garden.ink, borderWidth: ink, borderTopLeftRadius: size * 0.07, borderTopRightRadius: size * 0.07 }} />
        <View style={{ width: size * BLADES[look.kind].guard * s, height: size * 0.09, backgroundColor: look.guard, borderColor: garden.ink, borderWidth: ink, borderRadius: size * 0.03, alignItems: "center", justifyContent: "center" }}>
          {look.gem ? <Gem colour={look.gem} size={size * 0.09} ink={ink} /> : null}
        </View>
        <View style={{ width: size * 0.09, height: size * (look.kind === "dagger" ? 0.14 : 0.18), backgroundColor: colours.grip, borderColor: garden.ink, borderWidth: ink }} />
      </>
    );
  return (
    <>
      {look.glow ? <Halo colour={look.glow} size={size} /> : null}
      <View testID={`gear-thumb-${look.kind}`} style={{ width: size, height: size, alignItems: "center", justifyContent: "center", transform: [{ rotate: "45deg" }] }}>
        {art}
      </View>
    </>
  );
};

const MaskArt = ({ size }: { size: number }) => {
  const ink = Math.max(1, size * 0.035);
  const eye = { width: size * 0.15, height: size * 0.11, borderRadius: size * 0.06, backgroundColor: colours.idolEye, borderColor: garden.ink, borderWidth: ink };
  const fin = { position: "absolute", top: size * 0.08, width: size * 0.17, height: size * 0.32, borderRadius: size * 0.09, backgroundColor: colours.idolFin, borderColor: garden.ink, borderWidth: ink } as const;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View style={[fin, { left: size * 0.14, transform: [{ rotate: "-24deg" }] }]} />
      <View style={[fin, { right: size * 0.14, transform: [{ rotate: "24deg" }] }]} />
      <View style={{ width: size * 0.68, height: size * 0.62, marginTop: size * 0.14, borderRadius: size * 0.24, backgroundColor: colours.idolMask, borderColor: garden.ink, borderWidth: ink, alignItems: "center", justifyContent: "center", gap: size * 0.07 }}>
        <View style={{ flexDirection: "row", gap: size * 0.1 }}>
          <View style={eye} />
          <View style={eye} />
        </View>
        <View style={{ width: size * 0.26, height: size * 0.06, borderRadius: size * 0.03, backgroundColor: garden.ink }} />
      </View>
    </View>
  );
};

const HelmetArt = ({ item, size }: { item: GearId; size: number }) => {
  const fill = gearColour(item);
  const ink = Math.max(1, size * 0.035);
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View style={{ width: size * 0.66, height: size * 0.42, backgroundColor: fill, borderColor: garden.ink, borderWidth: ink, borderTopLeftRadius: size * 0.33, borderTopRightRadius: size * 0.33 }} />
      <View style={{ width: size * 0.8, height: size * 0.11, marginTop: -ink, backgroundColor: shade(fill, -0.18), borderColor: garden.ink, borderWidth: ink, borderRadius: size * 0.05 }} />
    </View>
  );
};

const ArmourArt = ({ item, size }: { item: GearId; size: number }) => {
  const fill = gearColour(item);
  const ink = Math.max(1, size * 0.035);
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View style={{ width: size * 0.62, height: size * 0.66, backgroundColor: fill, borderColor: garden.ink, borderWidth: ink, borderTopLeftRadius: size * 0.2, borderTopRightRadius: size * 0.2, borderBottomLeftRadius: size * 0.08, borderBottomRightRadius: size * 0.08, alignItems: "center" }}>
        <View style={{ width: size * 0.2, height: size * 0.14, marginTop: -ink, backgroundColor: garden.ink, borderBottomLeftRadius: size * 0.1, borderBottomRightRadius: size * 0.1 }} />
        <View style={{ width: ink, flex: 1, backgroundColor: shade(fill, -0.3) }} />
      </View>
    </View>
  );
};

export const GearThumb = memo(function GearThumb({ item, size }: { item: GearId; size: number }) {
  const slot = GEAR[item].slot;
  return (
    <View pointerEvents="none" style={{ width: size, height: size }}>
      {slot === "sword" ? <WeaponThumb item={item} size={size} /> : item === "idol-mask" ? <MaskArt size={size} /> : slot === "helmet" ? <HelmetArt item={item} size={size} /> : <ArmourArt item={item} size={size} />}
    </View>
  );
});
