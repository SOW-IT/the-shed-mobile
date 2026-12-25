import { DevotionalGroupScreen } from "@/components/devotionals/DevotionalGroupScreen";
import { backOr } from "@/lib/goBack";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Id } from "../../../../convex/_generated/dataModel";

export default function DevotionalGroupPage() {
  const router = useRouter();
  const { id, sharing } = useLocalSearchParams<{ id?: string; sharing?: string }>();
  return (
    <DevotionalGroupScreen
      groupId={(id ?? "") as Id<"devotionalGroups">}
      openSharing={sharing === "1"}
      onBack={() => backOr(router, "/devotionals?tab=groups")}
    />
  );
}
