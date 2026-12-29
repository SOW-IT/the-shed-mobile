import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Btn, ErrorBanner, errorMessage, Muted, Sheet, useUnsavedInSheet } from "@/components/ui";
import { spacing } from "@/theme";
import { PassagePicker } from "./PassagePicker";

type Save = (date: string, passage: string) => Promise<void>;

const Body = ({
  date,
  passage,
  saving,
  setSaving,
  onSave,
  onClose,
}: {
  date: string;
  passage: string;
  saving: boolean;
  setSaving: (saving: boolean) => void;
  onSave: Save;
  onClose: () => void;
}) => {
  const [chosen, setChosen] = useState(passage);
  const [error, setError] = useState<string | null>(null);
  useUnsavedInSheet(!saving && chosen !== passage);

  const save = async (next: string) => {
    setSaving(true);
    setError(null);
    try {
      await onSave(date, next);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <View style={styles.body}>
      <Muted>Everyone in the group sees it on this day, and marks it once they&apos;ve read it.</Muted>
      <PassagePicker passage={chosen} onChange={setChosen} editable={!saving} invalid={false} />
      <ErrorBanner message={error} />
      <Btn title="Save passage" loading={saving} disabled={!chosen.trim() || chosen === passage} onPress={() => void save(chosen)} />
      {passage ? <Btn title="Remove passage" variant="ghost" disabled={saving} onPress={() => void save("")} /> : null}
    </View>
  );
};

export const GroupPassageSheet = ({
  date,
  heading,
  passage,
  onSave,
  onClose,
}: {
  date: string | null;
  heading: string;
  passage: string;
  onSave: Save;
  onClose: () => void;
}) => {
  const [saving, setSaving] = useState(false);
  return (
    <Sheet visible={date !== null} title={`Passage for ${heading}`} onClose={() => (saving ? undefined : onClose())}>
      {date ? <Body key={date} date={date} passage={passage} saving={saving} setSaving={setSaving} onSave={onSave} onClose={onClose} /> : null}
    </Sheet>
  );
};

const styles = StyleSheet.create({ body: { gap: spacing.md } });
