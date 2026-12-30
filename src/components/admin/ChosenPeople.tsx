import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { IconButton, Muted, OptionRow, OptionSheet, SearchField } from "@/components/ui";
import { spacing, typography, useAppTheme } from "@/theme";

const MAX_MATCHES = 40;

export type Person = { email: string; name: string };

const matches = (person: Person, search: string) => {
  const needle = search.trim().toLowerCase();
  return !needle || person.name.toLowerCase().includes(needle) || person.email.includes(needle);
};

export const ChosenPerson = ({
  name,
  problem,
  removeLabel,
  disabled,
  onRemove,
}: {
  name: string;
  problem: string | null;
  removeLabel: string;
  disabled: boolean;
  onRemove?: () => void;
}) => {
  const t = useAppTheme();
  return (
    <View style={styles.row}>
      <View style={styles.name}>
        <Text style={[typography.body, { color: t.text }]}>{name}</Text>
        {problem ? <Text style={[typography.caption, { color: t.warning }]}>{problem}</Text> : null}
      </View>
      {onRemove ? <IconButton name="close" accessibilityLabel={removeLabel} disabled={disabled} onPress={onRemove} /> : null}
    </View>
  );
};

export const PersonPicker = ({
  visible,
  title,
  people,
  noMatch,
  onPick,
  onClose,
}: {
  visible: boolean;
  title: string;
  people: Person[];
  noMatch: string;
  onPick: (person: Person) => void;
  onClose: () => void;
}) => {
  const [search, setSearch] = useState("");
  const shown = people.filter((person) => matches(person, search)).slice(0, MAX_MATCHES);
  const close = () => {
    setSearch("");
    onClose();
  };
  return (
    <OptionSheet visible={visible} title={title} onClose={close}>
      <SearchField value={search} onChangeText={setSearch} placeholder="Search staff by name or email" />
      {shown.map((person) => (
        <OptionRow
          key={person.email}
          label={person.name}
          detail={person.name === person.email ? undefined : person.email}
          detailBelow
          selected={false}
          onPress={() => {
            close();
            onPick(person);
          }}
        />
      ))}
      {shown.length === 0 ? <Muted>{noMatch}</Muted> : null}
    </OptionSheet>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 40 },
  name: { flex: 1 },
});
