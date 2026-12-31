import { useQuery } from "convex/react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { api } from "@convex/_generated/api";
import { partName } from "@shared/studies";
import { QuestionNotes, RemovedQuestions } from "@/components/reap/QuestionNotes";
import { SignInPrompt } from "@/components/SignInPrompt";
import { StudyPartView } from "@/components/studies/StudyPartView";
import { Btn, EmptyState, LoadingState, Muted, Screen, SectionTitle } from "@/components/ui";
import { useSignedOut } from "@/hooks/useSignedOut";
import { backOr } from "@/lib/goBack";
import { spacing } from "@/theme";

export default function ReadStudyScreen() {
  const params = useLocalSearchParams<{ group: string; study: string; part: string }>();
  const router = useRouter();
  const signedOut = useSignedOut();
  const study = useQuery(api.reapGroups.study, { groupId: String(params.group), studyId: String(params.study) });
  const notes = useQuery(api.studyNotes.forStudy, { groupId: String(params.group), studyId: String(params.study) });
  const back = () => backOr(router, { pathname: "/reap/group/[id]", params: { id: String(params.group) } });

  if (study === undefined && !signedOut) return <LoadingState />;
  if (!study) {
    return (
      <Screen title="Study" onBack={back}>
        {signedOut ? (
          <SignInPrompt what="study" />
        ) : (
          <EmptyState icon="reader-outline" title="We couldn't open this study" message="It's only for people in a group that has read it." />
        )}
      </Screen>
    );
  }
  const wanted = Math.trunc(Number(params.part)) - 1;
  const index = Math.min(Math.max(Number.isFinite(wanted) ? wanted : 0, 0), study.parts.length - 1);
  const part = study.parts.at(index);
  const urls = new Map<string, string | null>(study.fileUrls.map((file) => [file.storageId, file.url]));
  const partIds = study.parts.map(({ id }) => id);
  const asked = new Set(study.parts.flatMap(({ blocks }) => blocks.filter(({ type }) => type === "question").map(({ id }) => id)));
  const here = (partId: string) => partId === part?.id || (index === 0 && !partIds.includes(partId));
  const go = (to: number) => router.setParams({ part: String(to + 1) });
  return (
    <Screen key={index} title={study.title} subtitle={study.group} onBack={back} maxWidth={720}>
      <View style={styles.page}>
        {part ? (
          <>
            <SectionTitle>{partName(part, index)}</SectionTitle>
            <StudyPartView
              part={part}
              urlOf={(storageId) => urls.get(storageId) ?? null}
              underQuestion={(questionId) => (notes ? <QuestionNotes reading={study} notes={notes} questionId={questionId} /> : null)}
            />
            {notes ? <RemovedQuestions reading={study} notes={notes} asked={asked} here={here} /> : null}
          </>
        ) : (
          <Muted>Nothing written yet.</Muted>
        )}
        <View style={styles.turn}>
          {index > 0 ? <Btn title="Previous part" icon="chevron-back" variant="ghost" onPress={() => go(index - 1)} /> : <View />}
          {index < study.parts.length - 1 ? <Btn title="Next part" icon="chevron-forward" variant="tonal" onPress={() => go(index + 1)} /> : null}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: spacing.md },
  turn: { flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: spacing.sm },
});
