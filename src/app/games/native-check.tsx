import { Btn, Card, Muted, Screen, Txt } from "@/components/ui";
import { E2E_BUILD } from "@/env";
import { backOr } from "@/lib/goBack";
import { hasSkia } from "@/lib/skia";
import { playSound, soundAvailable } from "@/lib/sound";
import { tiltAvailable } from "@/components/games/useTilt";
import { requireOptionalNativeModule } from "expo";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";

const TEST_BUILD = __DEV__ || E2E_BUILD;
const TEST_BEEP = require("../../../assets/sounds/test-beep.wav") as number;

const has = (name: string) => requireOptionalNativeModule(name) !== null;

/**
 * Test builds only: which of the native modules the games rely on this build
 * has, and a button that plays a short test sound (sounds are otherwise off,
 * and no game plays one yet). A store build goes to the Games list instead.
 */
export default function NativeCheckScreen() {
  const router = useRouter();
  const [played, setPlayed] = useState<boolean | null>(null);
  if (!TEST_BUILD) return <Redirect href="/games" />;
  const rows: [string, boolean][] = [
    ["Screen orientation (sideways games turn the phone)", has("ExpoScreenOrientation")],
    ["Edge swipes held back in games", has("GameEdges")],
    ["Tilt (motion sensors)", tiltAvailable()],
    ["Sound (expo-audio)", soundAvailable()],
    ["Skia", hasSkia()],
  ];
  return (
    <Screen title="Native modules" onBack={() => backOr(router, "/games")}>
      <Card>
        {rows.map(([label, ok]) => (
          <Txt key={label} testID={`native-${ok ? "yes" : "no"}`}>
            {label}: {ok ? "yes" : "no"}
          </Txt>
        ))}
      </Card>
      <Muted>The test sound plays even though game sounds are off. It mixes with music and keeps to the silent switch.</Muted>
      <Btn title="Play the test sound" icon="volume-high-outline" onPress={() => void playSound(TEST_BEEP, { always: true }).then(setPlayed)} />
      {played === false ? <Muted>The test sound didn&apos;t play.</Muted> : null}
    </Screen>
  );
}
