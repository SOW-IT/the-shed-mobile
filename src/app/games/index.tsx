import { GamesMenu } from "@/components/games/GamesMenu";
import { useSignedOut } from "@/hooks/useSignedOut";
import { backOr } from "@/lib/goBack";
import { useNavigation, useRouter } from "expo-router";
import { HOME_LINKS } from "@shared/homeContent";

export default function GamesScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const signedOut = useSignedOut();
  const openGarden = () => {
    const routes = navigation.getState()?.routes ?? [];
    if (routes[routes.length - 2]?.name === "world") router.back();
    else router.push("/world");
  };
  return (
    <GamesMenu
      // Signed out, "/" is this list: back goes to the rest of the app.
      onBack={() => backOr(router, signedOut ? HOME_LINKS.signedOut : "/profile")}
      onOpen={(target) => router.push(`/games/${target}`)}
      onGarden={openGarden}
    />
  );
}
