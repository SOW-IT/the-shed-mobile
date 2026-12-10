import { Redirect, useLocalSearchParams } from "expo-router";

// TWIG absences moved into a pop-up on Attendance. Notifications (from
// convex/twigAbsences.ts, ?tab=review for HR) and old links still land here.
export default function TwigAbsenceRedirect() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  return <Redirect href={`/attendance?absences=${tab === "review" ? "review" : "mine"}`} />;
}
