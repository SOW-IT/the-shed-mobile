import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { api } from "../../../convex/_generated/api";
import {
  Btn,
  Card,
  ConfirmDialog,
  ErrorBanner,
  Muted,
  runBusy,
  SectionTitle,
} from "@/components/ui";
import { spacing, typography, useAppTheme } from "@/theme";
import { ChosenPerson, PersonPicker, type Person } from "./ChosenPeople";

export const AdminsCard = () => {
  const t = useAppTheme();
  const list = useQuery(api.admins.list);
  const save = useMutation(api.admins.set);
  const [picking, setPicking] = useState(false);
  const [removing, setRemoving] = useState<Person | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!list) return null;
  const chosenEmails = list.chosen.map((person) => person.email);
  const change = (emails: string[]) =>
    runBusy(busy, setBusy, setError, () => save({ emails, expected: chosenEmails }));
  return (
    <View style={{ gap: spacing.md }}>
      <SectionTitle>Admins</SectionTitle>
      <Card>
        <Muted>Admins see every view and can change anything in Admin.</Muted>
        <Text style={[typography.label, { color: t.muted }]}>Always admins</Text>
        {list.fixed.map((person) => (
          <View key={person.email} style={styles.row}>
            <Text style={[typography.body, styles.name, { color: t.text }]}>{person.name}</Text>
            <Text style={[typography.caption, { color: t.muted }]}>{person.reason}</Text>
          </View>
        ))}
        <Text style={[typography.label, { color: t.muted, marginTop: spacing.sm }]}>Chosen by admins</Text>
        {list.chosen.length === 0 ? <Muted>Nobody yet.</Muted> : null}
        {list.chosen.map((person) => (
          <ChosenPerson
            key={person.email}
            name={person.name}
            problem={person.onStaff ? null : "No role this year, so not an admin right now"}
            removeLabel={`Remove ${person.name} as an admin`}
            disabled={busy}
            onRemove={() => setRemoving(person)}
          />
        ))}
        <ErrorBanner message={error} />
        <Btn title="Add an admin" icon="person-add-outline" variant="tonal" loading={busy} onPress={() => setPicking(true)} />
      </Card>
      <PersonPicker
        visible={picking}
        title="Add an admin"
        people={list.staff.filter((person) => !chosenEmails.includes(person.email))}
        noMatch="No one on staff this year matches."
        onPick={(person) => void change([...chosenEmails, person.email])}
        onClose={() => setPicking(false)}
      />
      <ConfirmDialog
        visible={removing !== null}
        title={`Remove ${removing?.name ?? ""} as an admin?`}
        message="They'll lose Admin and the admin views straight away."
        confirmLabel="Remove admin"
        onConfirm={() => {
          if (removing) void change(chosenEmails.filter((email) => email !== removing.email));
        }}
        onClose={() => setRemoving(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 40 },
  name: { flex: 1 },
});
