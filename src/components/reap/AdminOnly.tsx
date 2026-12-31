import { useQuery } from "convex/react";
import type { ReactNode } from "react";
import { api } from "@convex/_generated/api";
import { SignInPrompt } from "@/components/SignInPrompt";
import { EmptyState, LoadingState, Screen } from "@/components/ui";

export const AdminOnly = ({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) => {
  const me = useQuery(api.directory.me);
  if (me === undefined) return <LoadingState />;
  if (me?.isAdmin) return <>{children}</>;
  return (
    <Screen title={title} onBack={onBack}>
      {me === null ? <SignInPrompt what="page" /> : <EmptyState icon="lock-closed-outline" title="Only admins can see every group" message="Your own groups are on the REAP screen." />}
    </Screen>
  );
};
