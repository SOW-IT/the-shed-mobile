import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "@convex/_generated/api";
import { STUDY_LIMITS, STUDY_STATUS_LABELS, studyMatches, studyShapeLine } from "@shared/studies";
import { ChromeScreen } from "@/components/ChromeScreen";
import { SignInPrompt } from "@/components/SignInPrompt";
import { Btn, Card, EmptyState, ErrorBanner, errorMessage, Field, LoadingState, Muted, SearchField, SectionTitle, Sheet, Txt } from "@/components/ui";
import { useSignedOut } from "@/hooks/useSignedOut";
import { radius, spacing, typography, useAppTheme } from "@/theme";
import { StudyTagsSheet } from "./StudyTagsSheet";

type Library = NonNullable<FunctionReturnType<typeof api.studies.library>>;
type Listed = Library["studies"][number];

const StudyCard = ({ study, showStatus }: { study: Listed; showStatus: boolean }) => {
  const t = useAppTheme();
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${study.title}, ${studyShapeLine(study)}${showStatus ? `, ${STUDY_STATUS_LABELS[study.status]}` : ""}`}
      onPress={() => router.push({ pathname: "/reap/study/[id]", params: { id: study._id } })}
      style={({ pressed }) => pressed && { opacity: 0.85 }}
      testID="study-card"
    >
      <Card style={styles.card}>
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Txt style={{ fontWeight: "700" }}>{study.title}</Txt>
          {study.summary ? <Muted>{study.summary}</Muted> : null}
          <Text style={[typography.caption, { color: t.muted }]}>{studyShapeLine(study)}</Text>
          {study.tags.length > 0 ? (
            <Text style={[typography.caption, { color: t.muted }]}>{`Tags: ${study.tags.map((tag) => tag.name).join(", ")}`}</Text>
          ) : null}
        </View>
        <Ionicons name="chevron-forward" size={18} color={t.primary} />
      </Card>
    </Pressable>
  );
};

const TagChip = ({ label, picked, onPress }: { label: string; picked: boolean; onPress: () => void }) => {
  const t = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: picked }}
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.chip, { borderColor: picked ? t.primary : t.border, backgroundColor: picked ? t.primarySoft : t.card }]}
    >
      <Text style={[typography.label, { color: picked && !t.dark ? t.primary : t.text }]}>{label}</Text>
    </Pressable>
  );
};

const NewStudySheet = ({ visible, onClose }: { visible: boolean; onClose: () => void }) => {
  const router = useRouter();
  const create = useMutation(api.studies.create);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const close = () => {
    setTitle("");
    setError(null);
    onClose();
  };
  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const id = await create({ title });
      close();
      router.push({ pathname: "/reap/edit/[id]", params: { id, added: "1" } });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} title="New study" onClose={close} unsaved={title.trim() !== ""}>
      <View style={styles.sheet}>
        <ErrorBanner message={error} />
        <Field label="Title" value={title} onChangeText={setTitle} autoCapitalize="sentences" maxLength={STUDY_LIMITS.title} testID="study-new-title" />
        <Btn title="Start writing" icon="create-outline" loading={busy} disabled={!title.trim()} onPress={() => void start()} />
      </View>
    </Sheet>
  );
};

const HEADER = { title: "REAP", icon: "reader-outline" } as const;
const SECTIONS = ["published", "draft", "retired"] as const;

export const StudyLibrary = () => {
  const signedOut = useSignedOut();
  const library = useQuery(api.studies.library);
  const [search, setSearch] = useState("");
  const [tagId, setTagId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [tagging, setTagging] = useState(false);

  if (signedOut) {
    return (
      <ChromeScreen header={HEADER}>
        <SignInPrompt what="page" />
      </ChromeScreen>
    );
  }
  if (library === undefined) return <LoadingState />;
  if (library === null) {
    return (
      <ChromeScreen header={HEADER}>
        <EmptyState icon="reader-outline" title="Studies are for leaders" message="Your leader picks a study for your REAP group." />
      </ChromeScreen>
    );
  }
  const picked = library.tags.some((tag) => tag._id === tagId) ? tagId : null;
  const found = library.studies.filter((study) => studyMatches(study, search, picked));
  return (
    <ChromeScreen header={HEADER}>
      <View style={styles.page}>
        <SearchField value={search} onChangeText={setSearch} placeholder="Search studies" />
        {library.tags.length > 0 ? (
          <View style={styles.chips}>
            {library.tags.map((tag) => (
              <TagChip key={tag._id} label={tag.name} picked={picked === tag._id} onPress={() => setTagId(picked === tag._id ? null : tag._id)} />
            ))}
          </View>
        ) : null}
        {library.canEdit ? (
          <View style={styles.actions}>
            <Btn title="New study" icon="add" onPress={() => setAdding(true)} />
            <Btn title="Tags" icon="pricetags-outline" variant="tonal" onPress={() => setTagging(true)} />
          </View>
        ) : null}
        {found.length === 0 ? (
          <EmptyState
            icon="reader-outline"
            title={library.studies.length === 0 ? "No studies yet" : "No studies match"}
            message={library.studies.length === 0 ? "They show here once they're published." : "Try another word or tag."}
          />
        ) : null}
        {SECTIONS.map((status) => {
          const studies = found.filter((study) => study.status === status);
          return studies.length === 0 ? null : (
            <View key={status} style={styles.section}>
              {library.canEdit ? <SectionTitle>{STUDY_STATUS_LABELS[status]}</SectionTitle> : null}
              {studies.map((study) => (
                <StudyCard key={study._id} study={study} showStatus={library.canEdit} />
              ))}
            </View>
          );
        })}
      </View>
      <NewStudySheet visible={adding} onClose={() => setAdding(false)} />
      <StudyTagsSheet visible={tagging} tags={library.tags} onClose={() => setTagging(false)} />
    </ChromeScreen>
  );
};

const styles = StyleSheet.create({
  page: { gap: spacing.md },
  section: { gap: spacing.sm },
  card: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: { minHeight: 44, justifyContent: "center", borderWidth: 1.5, borderRadius: radius.full, paddingHorizontal: 14 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  sheet: { gap: spacing.md },
});
