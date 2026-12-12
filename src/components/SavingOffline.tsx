import { InfoBanner } from "@/components/ui";
import { useOffline } from "@/hooks/useOffline";

/** Why a save is still going: it waits for the connection, then sends itself. */
export const SavingOffline = ({ saving }: { saving: boolean }) => {
  const offline = useOffline();
  return (
    <InfoBanner
      message={saving && offline ? "You're offline. Keep The SHED open and this will save once you're back online." : null}
    />
  );
};
