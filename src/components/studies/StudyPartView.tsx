import Ionicons from "@expo/vector-icons/Ionicons";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { bibleGatewayUrl } from "@shared/bible";
import { type StudyBlock, type StudyPart } from "@shared/studies";
import { Card, Muted, Txt } from "@/components/ui";
import { openExternalLink } from "@/lib/openExternalLink";
import { radius, spacing, typography, useAppTheme } from "@/theme";

const LinkRow = ({ icon, label, hint, onPress }: { icon: "book-outline" | "document-text-outline"; label: string; hint: string; onPress: () => void }) => {
  const t = useAppTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${label}. ${hint}`}
      onPress={onPress}
      style={({ pressed }) => [styles.link, { backgroundColor: t.primarySoft }, pressed && { opacity: 0.7 }]}
    >
      <Ionicons name={icon} size={20} color={t.dark ? t.text : t.primary} />
      <Text style={[typography.headline, { color: t.dark ? t.text : t.primary, flex: 1 }]}>{label}</Text>
      <Ionicons name="open-outline" size={16} color={t.dark ? t.text : t.primary} />
    </Pressable>
  );
};

const Block = ({ block, number, children }: { block: StudyBlock; number: number; children?: ReactNode }) => {
  const t = useAppTheme();
  if (block.type === "heading") return <Text accessibilityRole="header" style={[typography.section, { color: t.text }]}>{block.text}</Text>;
  if (block.type === "text") return <Txt selectable>{block.text}</Txt>;
  if (block.type === "passage") {
    return (
      <LinkRow
        icon="book-outline"
        label={block.reference}
        hint="Read it on Bible Gateway"
        onPress={() => void openExternalLink(bibleGatewayUrl(block.reference))}
      />
    );
  }
  return (
    <Card style={styles.question}>
      <Text style={[typography.label, { color: t.muted }]}>{`Question ${number}`}</Text>
      <Txt selectable style={{ fontWeight: "600" }}>{block.text}</Txt>
      {children}
    </Card>
  );
};

type Props = { part: StudyPart; urlOf: (storageId: string) => string | null; underQuestion?: (questionId: string) => ReactNode };

export const StudyPartView = ({ part, urlOf, underQuestion }: Props) => {
  const questions = part.blocks.filter((block) => block.type === "question").map((block) => block.id);
  if (part.blocks.length === 0 && part.files.length === 0) return <Muted>Nothing in this part yet.</Muted>;
  return (
    <View style={styles.part}>
      {part.blocks.map((block) => (
        <Block key={block.id} block={block} number={questions.indexOf(block.id) + 1}>
          {block.type === "question" ? underQuestion?.(block.id) : null}
        </Block>
      ))}
      {part.files.map((file) => {
        const url = urlOf(file.storageId);
        return url ? (
          <LinkRow key={file.storageId} icon="document-text-outline" label={file.name} hint="Open the PDF" onPress={() => void openExternalLink(url)} />
        ) : (
          <Muted key={file.storageId}>{`${file.name} can't be opened.`}</Muted>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  part: { gap: spacing.md },
  question: { gap: spacing.sm },
  link: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 48, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
});
