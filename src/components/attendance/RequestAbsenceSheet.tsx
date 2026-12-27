import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { View } from "react-native";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import {
  absenceDayLabel,
  absenceProblem,
  isMonday,
  MAX_ABSENCE_REASON,
} from "@shared/twigAbsence";
import { sydneyToday } from "@shared/forms";
import { DateInput } from "@/components/DateInputs";
import {
  Btn,
  EmptyState,
  ErrorBanner,
  errorMessage,
  Field,
  isUnsaved,
  LoadingState,
  Muted,
  OptionRow,
  SectionTitle,
  Sheet,
  useUnsavedInSheet,
} from "@/components/ui";
import { useMinuteTick } from "@/hooks/useMinuteTick";
import { spacing } from "@/theme";

type Choice = { day: string; eventId?: Id<"events"> } | null;

const OTHER = "other";

// The form, in a pop-up over the absences pop-up. Mounted only while open,
// so each opening starts blank.
const RequestAbsenceForm = ({ onSent }: { onSent: () => void }) => {
  const viewer = useQuery(api.twigAbsences.viewer);
  // Re-read each minute, so the choices move on at Sydney midnight.
  useMinuteTick();
  const options = useQuery(api.twigAbsences.options, { today: sydneyToday() });
  const submit = useMutation(api.twigAbsences.submit);
  const [choice, setChoice] = useState<Choice>(null);
  const [otherPicked, setOtherPicked] = useState(false);
  const [otherDay, setOtherDay] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useUnsavedInSheet(!saving && isUnsaved({ choice, otherPicked, reason }, { choice: null, otherPicked: false, reason: "" }));

  if (viewer === undefined || options === undefined) return <LoadingState />;
  if (!viewer?.canRequest || !options) {
    return (
      <EmptyState
        icon="calendar-clear-outline"
        title="For campus leaders"
        message="Only campus leaders request an absence from TWIG."
      />
    );
  }

  const picked: Choice = otherPicked ? (otherDay ? { day: otherDay } : null) : choice;
  const pick = (next: Choice) => {
    setOtherPicked(false);
    setChoice(next);
    setError(null);
  };
  const isPicked = (day: string, eventId?: string) =>
    !otherPicked && choice?.day === day && choice?.eventId === eventId;

  const save = async () => {
    if (saving) return;
    const problem = absenceProblem({ day: picked?.day ?? "", reason }, options.today);
    if (problem || !picked) {
      setError(problem ?? "Pick the TWIG or the day you can't come.");
      return;
    }
    setSaving(true);
    try {
      await submit({ day: picked.day, eventId: picked.eventId, reason });
      onSent();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.xs }}>
        <SectionTitle>Which TWIG?</SectionTitle>
        {options.upcoming.map((e) => (
          <OptionRow
            key={e.eventId}
            label={absenceDayLabel(e.day)}
            detail={e.name}
            icon="calendar-outline"
            detailBelow
            selected={isPicked(e.day, e.eventId)}
            onPress={() => pick({ day: e.day, eventId: e.eventId })}
          />
        ))}
        {options.mondays.map((day) => (
          <OptionRow
            key={day}
            label={absenceDayLabel(day)}
            detail="No TWIG event yet"
            icon="calendar-clear-outline"
            detailBelow
            selected={isPicked(day)}
            onPress={() => pick({ day })}
          />
        ))}
        <OptionRow
          key={OTHER}
          label="Another day"
          icon="create-outline"
          selected={otherPicked}
          onPress={() => {
            setOtherPicked(true);
            setError(null);
          }}
        />
        {otherPicked ? (
          <DateInput
            label="Day of the TWIG"
            value={otherDay}
            min={options.earliest}
            max={options.latest}
            onChange={(day) => {
              setOtherDay(day);
              setError(null);
            }}
          />
        ) : null}
        {otherPicked && otherDay && !isMonday(otherDay) ? (
          <Muted>TWIG is usually on a Monday. Check the day before you send it.</Muted>
        ) : null}
        {options.recent.length > 0 ? (
          <>
            <Muted>Already happened (sick on the day?)</Muted>
            {options.recent.map((e) => (
              <OptionRow
                key={e.eventId}
                label={absenceDayLabel(e.day)}
                detail={e.name}
                icon="time-outline"
                detailBelow
                selected={isPicked(e.day, e.eventId)}
                onPress={() => pick({ day: e.day, eventId: e.eventId })}
              />
            ))}
          </>
        ) : null}
      </View>
      <Field
        label="Why can't you come?"
        value={reason}
        onChangeText={(text) => {
          setReason(text);
          setError(null);
        }}
        placeholder="For example: sick, exam, family event."
        autoCapitalize="sentences"
        multiline
        maxLength={MAX_ABSENCE_REASON}
      />
      <Muted>Only you and HR see your reason.</Muted>
      <ErrorBanner message={error} />
      <Btn
        title={saving ? "Sending…" : "Send to HR"}
        icon="send-outline"
        loading={saving}
        disabled={saving}
        onPress={() => void save()}
      />
    </View>
  );
};

// `opening` names this opening of the form: the form starts afresh for each,
// and a send that finishes after its opening closed reports that opening, so
// the absences pop-up can ignore it.
export const RequestAbsenceSheet = ({
  opening,
  onClose,
  onSent,
}: {
  // Closed when null.
  opening: number | null;
  onClose: () => void;
  onSent: (opening: number) => void;
}) => (
  <Sheet visible={opening !== null} onClose={onClose} title="Request absence">
    {opening !== null ? <RequestAbsenceForm key={opening} onSent={() => onSent(opening)} /> : null}
  </Sheet>
);
