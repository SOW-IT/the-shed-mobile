import { useAuthActions } from "@convex-dev/auth/react";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { View } from "react-native";
import { LoadingState } from "@/components/ui";
import { E2E_BUILD } from "@/env";

const E2E_ENABLED = __DEV__ || E2E_BUILD;

/**
 * Runs `work` when no token refresh is under way, and keeps the next one waiting. On a load the sign-in library
 * refreshes the last person's token at once, as this screen signs them out: answered late, that refresh signed the new
 * person out again (guest-games in CI, 25 Dec 2026). The name is the library's own lock's (its react/client.tsx);
 * React Native has no such locks, and a check there starts signed out.
 */
const betweenRefreshes = (work: () => Promise<void>) =>
  typeof navigator !== "undefined" && "locks" in navigator && navigator.locks
    ? navigator.locks.request("__convexAuthRefreshToken", work)
    : work();

export default function E2eAuthScreen() {
  const { signIn, signOut } = useAuthActions();
  const router = useRouter();
  const navigation = useNavigation();
  const { email, secret, signout, table } = useLocalSearchParams<{
    email?: string;
    secret?: string;
    signout?: string;
    /** The mahjong table's device options for a check: "upright" (On its side off) or "default" (on); either way A's and C's tiles face you. */
    table?: string;
  }>();
  const asked = useRef("");
  const queue = useRef(Promise.resolve());

  useEffect(() => {
    const link = JSON.stringify([email, secret, signout, table]);
    if (asked.current === link) return;
    asked.current = link;
    queue.current = queue.current.then(async () => {
      // Kept in the Keychain, past the simulator's app reset: one link sets them instead of a trip through the table's options.
      if (E2E_ENABLED && (table === "upright" || table === "default")) {
        // Loaded here, not at startup: the World's code stays out of the first bundle.
        const { WORLD_SETTINGS } = await import("@/world/settings");
        WORLD_SETTINGS.mahjongLandscape.set(table === "upright" ? "off" : "on");
        WORLD_SETTINGS.mahjongSideTiles.set("me");
      }
      if (E2E_ENABLED && signout === "1") {
        await betweenRefreshes(() => signOut().catch(() => {}));
      } else if (
        E2E_ENABLED &&
        typeof email === "string" &&
        typeof secret === "string"
      ) {
        try {
          await betweenRefreshes(async () => {
            await signOut().catch(() => {});
            await signIn("e2e", { email, secret });
          });
        } catch (e) {
          console.warn("[e2e-auth] sign-in failed", e);
        }
      }
      if (asked.current === link && navigation.isFocused()) router.replace("/");
    }).catch((e: unknown) => console.warn("[e2e-auth] link failed", e));
  }, [email, secret, signout, table, signIn, signOut, router, navigation]);

  // The smoke run waits for this to go (scripts/lib/legacySmoke.mjs): the
  // sign-in can take a while on a cold test backend, and leaving early
  // looks signed out.
  return (
    <View testID="e2e-auth-busy" style={{ flex: 1 }}>
      <LoadingState />
    </View>
  );
}
