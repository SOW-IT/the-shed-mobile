import { useQuery } from "convex/react";
import { useState } from "react";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { api } from "@convex/_generated/api";
import { ConfirmDialog, Muted, Select } from "@/components/ui";
import { spacing } from "@/theme";

const KEEP = "keep";
const REMOVE = "remove";

/**
 * For someone being made Director who already has stand-ins in Finance settings: the admin keeps or removes them
 * before saving. `email` is null while nobody is being made Director. Call `reset` when a form opens, so a choice
 * made in a cancelled one isn't kept.
 */
export const useDirectorStandIns = (year: number, email: string | null) => {
  const delegations = useQuery(api.admin.listDelegations, email === null ? "skip" : { year });
  const [choice, setChoice] = useState<{ email: string; year: number; shown: string; keep: boolean } | null>(null);
  const rows = (delegations ?? []).filter((d) => d.fromEmail === email);
  // The choice is for the stand-ins shown when it was made: if they change, the admin chooses again.
  const shown = rows.map((d) => `${d.id} ${d.toEmail}`).join(",");
  const keep = choice?.email === email && choice.year === year && choice.shown === shown ? choice.keep : null;
  return {
    rows,
    keep,
    reset: () => setChoice(null),
    choose: (next: boolean) => email !== null && setChoice({ email, year, shown, keep: next }),
    ready: email === null || (delegations !== undefined && (rows.length === 0 || keep !== null)),
    standIns: rows.length > 0 && keep !== null ? { keep, shown: rows.map(({ id, toEmail }) => ({ id, toEmail })) } : undefined,
  };
};

export const DirectorStandIns = ({
  standIns: { rows, keep, choose },
  nameOf,
}: {
  standIns: ReturnType<typeof useDirectorStandIns>;
  nameOf: (email: string) => string;
}) => {
  if (rows.length === 0) return null;
  const names = rows.map((d) => nameOf(d.toEmail)).join(", ");
  return (
    <View style={{ gap: spacing.sm }}>
      <Muted>{`Already has stand-ins in Finance settings: ${names}. Keep them now that this person is Director?`}</Muted>
      <Select
        label="Stand-ins"
        value={keep === null ? "" : keep ? KEEP : REMOVE}
        options={[
          { label: "Keep them", value: KEEP },
          { label: "Remove them", value: REMOVE },
        ]}
        onSelect={(value) => choose(value === KEEP)}
        placeholder="Keep or remove them…"
      />
    </View>
  );
};

export type StandInsLeftOnHold = { year: number; emails: string[] };

/** After a save that couldn't keep some of the stand-ins the admin asked to keep. */
export const StandInsLeftOnHoldDialog = ({
  left,
  nameOf,
  onClose,
}: {
  left: StandInsLeftOnHold | null;
  nameOf: (email: string) => string;
  onClose: () => void;
}) => {
  const router = useRouter();
  const names = (left?.emails ?? []).map(nameOf).join(", ");
  return (
    <ConfirmDialog
      visible={left !== null}
      title="Saved, but not every stand-in was kept"
      message={`No ${left?.year} staff profile: ${names}. They stay on hold and can't act for the Director. Give them a profile, then confirm them in Finance settings.`}
      destructive={false}
      confirmLabel="Finance settings"
      cancelLabel="Close"
      onConfirm={() => router.push(`/finance-settings?year=${left?.year}`)}
      onClose={onClose}
    />
  );
};
