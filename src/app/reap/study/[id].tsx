import { useMutation, useQuery } from "convex/react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "@convex/_generated/api";
import { partName, STUDY_STATUS_LABELS, studyShape, studyShapeLine } from "@shared/studies";
import { SignInPrompt } from "@/components/SignInPrompt";
import { StudyPartView } from "@/components/studies/StudyPartView";
import { Btn, ConfirmDialog, EmptyState, ErrorBanner, errorMessage, LoadingState, Muted, Screen, SectionTitle, Txt } from "@/components/ui";
import { backOr } from "@/lib/goBack";
import { sydneyDateTime } from "@/lib/sydneyTime";
import { spacing } from "@/theme";

type Asking = "publish" | "retire" | "delete";

const QUESTIONS: Record<Asking, { title: string; message: string; confirmLabel: string; destructive: boolean }> = {
  publish: { title: "Publish this study?", message: "Every leader can see it and pick it for a group.", confirmLabel: "Publish", destructive: false },
  retire: { title: "Retire this study?", message: "New groups can't pick it any more. You can publish it again later.", confirmLabel: "Retire", destructive: true },
  delete: { title: "Delete this draft?", message: "It and its PDFs are deleted for good.", confirmLabel: "Delete draft", destructive: true },
};

export default function StudyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const me = useQuery(api.directory.me);
  const study = useQuery(api.studies.get, { studyId: String(id) });
  const setStatus = useMutation(api.studies.setStatus);
  const remove = useMutation(api.studies.remove);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const back = () => backOr(router, "/reap");

  if (study === undefined || me === undefined || deleting) return <LoadingState />;
  if (study === null) {
    return (
      <Screen title="Study" onBack={back}>
        {me === null ? (
          <SignInPrompt what="page" />
        ) : (
          <EmptyState icon="reader-outline" title="We couldn't open this study" message="It may have been deleted, or it isn't published yet." />
        )}
      </Screen>
    );
  }
  const urls = new Map<string, string | null>(study.fileUrls.map((file) => [file.storageId, file.url]));
  const confirm = async (choice: Asking) => {
    setAsking(null);
    setError(null);
    try {
      if (choice === "delete") {
        setDeleting(true);
        await remove({ studyId: study._id });
        back();
      } else {
        await setStatus({ studyId: study._id, status: choice === "publish" ? "published" : "retired" });
      }
    } catch (e) {
      setDeleting(false);
      setError(errorMessage(e));
    }
  };
  const question = asking && QUESTIONS[asking];
  return (
    <Screen
      title={study.title}
      subtitle={studyShapeLine(studyShape(study.parts))}
      onBack={back}
      maxWidth={720}
    >
      <View style={styles.page}>
        <ErrorBanner message={error} />
        {study.canEdit ? (
          <>
            <Muted>{`${STUDY_STATUS_LABELS[study.status]}. Last changed by ${study.savedBy} on ${sydneyDateTime(study.savedAt)}.`}</Muted>
            <View style={styles.actions}>
              <Btn title="Edit" icon="create-outline" onPress={() => router.push({ pathname: "/reap/edit/[id]", params: { id: study._id } })} />
              {study.status === "published" ? (
                <Btn title="Retire" variant="ghost" onPress={() => setAsking("retire")} />
              ) : (
                <Btn title="Publish" variant="tonal" onPress={() => setAsking("publish")} />
              )}
              {study.canDelete ? <Btn title="Delete" variant="ghost" onPress={() => setAsking("delete")} /> : null}
            </View>
          </>
        ) : null}
        {study.summary ? <Txt>{study.summary}</Txt> : null}
        {study.tags.length > 0 ? <Muted>{`Tags: ${study.tags.map((tag) => tag.name).join(", ")}`}</Muted> : null}
        {study.parts.length === 0 ? <Muted>Nothing written yet.</Muted> : null}
        {study.parts.map((part, index) => (
          <View key={part.id} style={styles.part}>
            <SectionTitle>{partName(part, index)}</SectionTitle>
            <StudyPartView part={part} urlOf={(storageId) => urls.get(storageId) ?? null} />
          </View>
        ))}
      </View>
      <ConfirmDialog
        visible={question !== null}
        title={question?.title ?? ""}
        message={question?.message}
        confirmLabel={question?.confirmLabel}
        destructive={question?.destructive}
        onConfirm={() => {
          if (asking) void confirm(asking);
        }}
        onClose={() => setAsking(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: spacing.md },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  part: { gap: spacing.sm },
});
