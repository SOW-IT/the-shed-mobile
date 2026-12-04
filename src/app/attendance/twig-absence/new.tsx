import { useMutation, useQuery } from "convex/react";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import {
  absenceDayLabel,
  absenceProblem,
  isMonday,
  MAX_ABSENCE_REASON,
} from "@shared/twigAbsence";
import { DateInput } from "@/components/DateInputs";
import {
  Btn,
  Card,
  EmptyState,
  ErrorBanner,
  errorMessage,
  Field,
  LoadingState,
  Muted,
  OptionRow,
  ReadableColumn,
  Screen,
  SectionTitle,
  Txt,
} from "@/components/ui";
import { spacing, typography } from "@/theme";
import { backOr } from "@/lib/goBack";
import { useMinuteTick } from "@/hooks/useMinuteTick";
import { sydneyToday } from "@shared/forms";

type Choice = { day: string; eventId?: Id<"events"> } | null;

const OTHER = "other";

export default function NewTwigAbsenceScreen() {
  const router = useRouter();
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
  const goBack = () => backOr(router, "/attendance/twig-absence");

  if (viewer === undefined || options === undefined) {
    return (
      <Screen title="Ask to miss a TWIG" onBack={goBack}>
        <LoadingState />
      </Screen>
    );
  }
  if (!viewer?.canRequest || !options) {
    return (
      <Screen title="Ask to miss a TWIG" onBack={goBack}>
        <ReadableColumn>
          <EmptyState
            icon="calendar-clear-outline"
            title="For campus leaders"
            message="Only campus leaders ask to miss a TWIG."
          />
        </ReadableColumn>
      </Screen>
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
      router.replace("/attendance/twig-absence");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen title="Ask to miss a TWIG" onBack={goBack}>
      <ReadableColumn>
        <View style={{ gap: spacing.md }}>
          <Card>
            <Txt style={typography.headline}>The Human Resources division decides</Txt>
            <Muted>
              Only you and HR see your reason. You&apos;ll be told when they approve or decline it.
            </Muted>
          </Card>
          <Card>
            <SectionTitle>Which TWIG?</SectionTitle>
            {options.upcoming.map((e) => (
              <OptionRow
                key={e.eventId}
                label={absenceDayLabel(e.day)}
                detail={e.name}
                icon="calendar-outline"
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
                    selected={isPicked(e.day, e.eventId)}
                    onPress={() => pick({ day: e.day, eventId: e.eventId })}
                  />
                ))}
              </>
            ) : null}
          </Card>
          <Card>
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
          </Card>
          <ErrorBanner message={error} />
          <Btn
            title={saving ? "Sending…" : "Send to HR"}
            icon="send-outline"
            loading={saving}
            disabled={saving}
            onPress={() => void save()}
          />
        </View>
      </ReadableColumn>
    </Screen>
  );
}
