import { useConvexAuth, useQuery } from "convex/react";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { api } from "../../../convex/_generated/api";
import { SignInPrompt } from "@/components/SignInPrompt";
import { EmptyState, LoadingState, Screen } from "@/components/ui";
import { backOr } from "@/lib/goBack";

export default function RequestRedirectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  // Opened from a link with nothing behind it, back goes to the requests list.
  const goBack = () => backOr(router, "/");
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth();
  const me = useQuery(api.directory.me);
  const request = useQuery(
    api.requests.get,
    id ? { requestId: id } : "skip"
  );

  if (!authLoading && !isAuthenticated) {
    return (
      <Screen title="Request" onBack={goBack}>
        <SignInPrompt what="reimbursement request" />
      </Screen>
    );
  }
  if (request === undefined || me === undefined) {
    return (
      <Screen title="Request" onBack={goBack}>
        <LoadingState />
      </Screen>
    );
  }
  if (request === null) {
    return (
      <Screen title="Request" onBack={goBack}>
        <EmptyState
          icon="trash-bin-outline"
          title="Request not found"
          message="It may have been cancelled, or it isn't one you can see."
        />
      </Screen>
    );
  }
  const tab =
    me?.email === request.requesterEmail
      ? "mine"
      : !me?.isApprover && me?.isFinance
        ? "all"
        : "review";
  return <Redirect href={`/?tab=${tab}&focus=${request._id}`} />;
}
