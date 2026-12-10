import { useQuery } from "convex/react";
import { useRouter } from "expo-router";
import { api } from "@convex/_generated/api";
import { MergesTab } from "@/components/attendance/MergesTab";
import { SignInPrompt } from "@/components/SignInPrompt";
import { EmptyState, LoadingState, Screen } from "@/components/ui";
import { backOr } from "@/lib/goBack";

export default function MergesScreen() {
  const router = useRouter();
  const me = useQuery(api.directory.me);
  const goBack = () => backOr(router, "/attendance");
  return (
    <Screen title="Possible duplicates" onBack={goBack}>
      {me === undefined ? (
        <LoadingState />
      ) : me?.profile ? (
        <MergesTab staffYear={me.year} />
      ) : me === null ? (
        <SignInPrompt what="page" />
      ) : (
        <EmptyState
          icon="lock-closed-outline"
          title="Staff and campus leaders only"
          message="Only they can merge members who may be the same person."
        />
      )}
    </Screen>
  );
}
