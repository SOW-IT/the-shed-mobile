import { useQuery } from "convex/react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { api } from "../../../../convex/_generated/api";
import { TwigAbsencesPanel } from "@/components/attendance/TwigAbsences";
import { FooterAction, Screen } from "@/components/ui";
import { backOr } from "@/lib/goBack";

// TWIG absence requests: a campus leader's own, and HR's to decide.
// Notifications link here (?tab=review for HR).
export default function TwigAbsenceScreen() {
  const router = useRouter();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const viewer = useQuery(api.twigAbsences.viewer);
  return (
    <Screen
      title="TWIG absences"
      onBack={() => backOr(router, "/attendance")}
      footer={
        viewer?.canRequest ? (
          <FooterAction
            title="+ Ask to miss a TWIG"
            onPress={() => router.push("/attendance/twig-absence/new")}
          />
        ) : undefined
      }
    >
      <TwigAbsencesPanel key={tab ?? "mine"} initialView={tab} />
    </Screen>
  );
}
