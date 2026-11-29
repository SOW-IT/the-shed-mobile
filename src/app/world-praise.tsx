import MusicScreen from "@/components/music/MusicScreen";
import { backOr } from "@/lib/goBack";
import { useRouter } from "expo-router";

export default function WorldPraiseScreen() {
  const router = useRouter();
  // KNOWN-BAD (ci-speed): throwaway crash so the web sweep must fail; reverted next commit.
  if (router) throw new Error("ci-speed known-bad screen");
  return <MusicScreen onBack={() => backOr(router, "/world")} />;
}
