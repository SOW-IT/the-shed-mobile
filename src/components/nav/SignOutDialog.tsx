import { Platform } from "react-native";
import { ConfirmDialog } from "@/components/ui";
import { useAccountId } from "@/hooks/useAccountId";
import { useUnsentNotes } from "@/lib/sendNotes";

const UNSENT =
  Platform.OS === "web"
    ? "You have a study note that hasn't been sent. If it can't be sent now, signing out deletes it from this browser."
    : "You have a study note that hasn't been sent. If it can't be sent now, it stays on this phone for when you sign in here again.";

export const SignOutDialog = ({ visible, onSignOut, onClose }: { visible: boolean; onSignOut: () => void; onClose: () => void }) => {
  const unsent = useUnsentNotes(useAccountId()).length > 0;
  return (
    <ConfirmDialog
      visible={visible}
      title="Sign out of The SHED?"
      message={unsent ? UNSENT : undefined}
      confirmLabel="Sign out"
      onConfirm={onSignOut}
      onClose={onClose}
    />
  );
};
