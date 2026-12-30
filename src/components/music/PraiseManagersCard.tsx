import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { View } from "react-native";
import { ChosenPerson, PersonPicker, type Person } from "@/components/admin/ChosenPeople";
import { api } from "../../../convex/_generated/api";
import {
  Btn,
  Card,
  ConfirmDialog,
  ErrorBanner,
  LoadingState,
  Muted,
  runBusy,
  SectionTitle,
  Segmented,
} from "@/components/ui";
import { normalEmail } from "../../../shared/flow";
import { spacing } from "@/theme";

const PraiseManagersCard = ({
  year,
  emails,
  staff,
  editable,
}: {
  year: number;
  emails: string[];
  staff: Person[];
  editable: boolean;
}) => {
  const add = useMutation(api.admin.addPraiseManager);
  const remove = useMutation(api.admin.removePraiseManager);
  const [picking, setPicking] = useState(false);
  const [removing, setRemoving] = useState<Person | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const staffByEmail = new Map(staff.map((person) => [normalEmail(person.email), person]));
  const chosen = emails.map((email) => ({
    email,
    name: staffByEmail.get(normalEmail(email))?.name ?? email,
    onStaff: staffByEmail.has(normalEmail(email)),
  }));
  const chosenEmails = new Set(emails.map(normalEmail));
  return (
    <View style={{ gap: spacing.md }}>
      <SectionTitle chip={year}>Praise Managers</SectionTitle>
      <Card>
        <Muted>
          They approve, decline, edit and delete songs, and their own songs skip review. Carried over
          each 1 October.
        </Muted>
        {chosen.length === 0 ? <Muted>Nobody yet.</Muted> : null}
        {chosen.map((person) => (
          <ChosenPerson
            key={person.email}
            name={person.name}
            problem={person.onStaff ? null : `No role in ${year}, so not a Praise Manager`}
            removeLabel={`Remove ${person.name} as a Praise Manager`}
            disabled={busy}
            onRemove={editable ? () => setRemoving(person) : undefined}
          />
        ))}
        <ErrorBanner message={error} />
        {editable ? (
          <Btn
            title="Add a Praise Manager"
            icon="person-add-outline"
            variant="tonal"
            loading={busy}
            onPress={() => setPicking(true)}
          />
        ) : null}
      </Card>
      <PersonPicker
        visible={picking}
        title="Add a Praise Manager"
        people={staff.filter((person) => !chosenEmails.has(normalEmail(person.email)))}
        noMatch={`No one on staff in ${year} matches.`}
        onPick={(person) => void runBusy(busy, setBusy, setError, () => add({ year, email: person.email }))}
        onClose={() => setPicking(false)}
      />
      <ConfirmDialog
        visible={removing !== null}
        title={`Remove ${removing?.name ?? ""} as a Praise Manager?`}
        message="They'll stop reviewing songs straight away."
        confirmLabel="Remove manager"
        onConfirm={() => {
          const person = removing;
          if (person) {
            void runBusy(busy, setBusy, setError, () => remove({ year, email: person.email }));
          }
        }}
        onClose={() => setRemoving(null)}
      />
    </View>
  );
};

export const PraiseManagersTab = ({ currentYear }: { currentYear: number }) => {
  const [year, setYear] = useState(currentYear);
  const structure = useQuery(api.directory.yearStructure, { year });
  const profiles = useQuery(api.admin.listStaffProfiles, { year });
  return (
    <View style={{ gap: spacing.md }}>
      <Segmented
        segments={[currentYear, currentYear + 1].map((option) => ({
          key: String(option),
          label: option === currentYear ? `This year (${option})` : `Next year (${option})`,
        }))}
        active={String(year)}
        onChange={(key) => setYear(Number(key))}
      />
      {structure === undefined || profiles === undefined ? (
        <LoadingState />
      ) : (
        <PraiseManagersCard
          key={year}
          year={year}
          emails={structure?.praiseManagerEmails ?? []}
          staff={(profiles ?? []).map((profile) => ({
            email: profile.email,
            name: profile.name ?? profile.email,
          }))}
          editable
        />
      )}
    </View>
  );
};
