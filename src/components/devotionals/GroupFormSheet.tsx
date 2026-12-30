import { DateInput } from "@/components/DateInputs";
import { Btn, ErrorBanner, Field, Muted, Sheet, errorMessage, isUnsaved, useUnsavedInSheet } from "@/components/ui";
import { spacing, typography, useAppTheme } from "@/theme";
import { shiftDay } from "@shared/calendar";
import {
  MAX_GROUP_NAME_LENGTH,
  validateGroupInput,
  type DevotionalSharingLevel,
} from "@shared/devotionalGroups";
import { todayDevotionalDate } from "@shared/devotionals";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SharingLevelPicker } from "./SharingLevelPicker";

export type GroupFormValues = {
  name: string;
  startDate: string;
  endDate: string;
  sharingLevel: DevotionalSharingLevel;
};

const GroupFormBody = ({
  initial,
  submitLabel,
  onSubmit,
  onClose,
}: {
  initial?: GroupFormValues;
  submitLabel: string;
  onSubmit: (values: GroupFormValues) => Promise<void>;
  onClose: () => void;
}) => {
  const t = useAppTheme();
  const today = todayDevotionalDate();
  const defaultEnd = shiftDay(today, 29);

  const [name, setName] = useState(initial?.name ?? "");
  const [startDate, setStartDate] = useState(initial?.startDate ?? today);
  const [endDate, setEndDate] = useState(initial?.endDate ?? defaultEnd);
  const [sharingLevel, setSharingLevel] = useState<DevotionalSharingLevel>(
    initial?.sharingLevel ?? "passage"
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [opened] = useState({ name, startDate, endDate, sharingLevel });
  useUnsavedInSheet(!saving && isUnsaved({ name, startDate, endDate, sharingLevel }, opened));

  const handleSave = async () => {
    const checked = validateGroupInput({ name, startDate, endDate, sharingLevel });
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSubmit(checked.normalized);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.form}>
      <Field
        label="Group name"
        value={name}
        onChangeText={setName}
        placeholder="e.g. Term 1 Devotionals"
        autoCapitalize="words"
        maxLength={MAX_GROUP_NAME_LENGTH}
        testID="group-name-input"
      />

      <View style={styles.datesRow}>
        <DateInput
          label="Start date"
          halfWidth
          value={startDate}
          onChange={(next) => {
            setStartDate(next);
            if (endDate && next > endDate) setEndDate(next);
          }}
        />
        <DateInput
          label="End date"
          halfWidth
          value={endDate}
          min={startDate}
          onChange={setEndDate}
        />
      </View>

      <View style={styles.levelBlock}>
        <Text style={[typography.label, { color: t.muted }]}>What members share</Text>
        <Muted>Members can always choose to share less.</Muted>
        <SharingLevelPicker level={sharingLevel} testID="group-level" onPick={setSharingLevel} />
      </View>

      <ErrorBanner message={error} />

      <View style={styles.submitWrap}>
        <Btn
          title={submitLabel}
          loading={saving}
          onPress={() => void handleSave()}
        />
      </View>
    </View>
  );
};

export const GroupFormSheet = ({
  visible,
  title,
  submitLabel,
  initial,
  onSubmit,
  onClose,
}: {
  visible: boolean;
  title: string;
  submitLabel: string;
  initial?: GroupFormValues;
  onSubmit: (values: GroupFormValues) => Promise<void>;
  onClose: () => void;
}) => (
  <Sheet visible={visible} title={title} onClose={onClose}>
    {visible ? (
      <GroupFormBody
        initial={initial}
        submitLabel={submitLabel}
        onSubmit={onSubmit}
        onClose={onClose}
      />
    ) : null}
  </Sheet>
);

const styles = StyleSheet.create({
  form: { gap: spacing.md },
  datesRow: { flexDirection: "row", gap: spacing.sm },
  levelBlock: { gap: spacing.xs },
  submitWrap: { paddingTop: spacing.xs },
});
