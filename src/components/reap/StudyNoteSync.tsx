import { useConvexAuth, useMutation } from "convex/react";
import { usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import { api } from "@convex/_generated/api";
import { Btn, ConfirmDialog, ErrorBanner, Muted, Sheet, Txt } from "@/components/ui";
import { useAccountId } from "@/hooks/useAccountId";
import { useOffline } from "@/hooks/useOffline";
import { useRestartHold } from "@/hooks/useRestartHold";
import { sendNote, unsentNotes, useUnsentNotes } from "@/lib/sendNotes";
import { shareText } from "@/lib/shareUrl";
import { nextToSend, noteName, type UnsentNote, waitFor } from "@/lib/unsentNotes";
import { spacing } from "@/theme";

const COPY = Platform.OS === "web" ? "Copy" : "Copy or share";

const RefusedNote = ({ note, onLater }: { note: UnsentNote; onLater: () => void }) => {
  const [asking, setAsking] = useState(false);
  const [copied, setCopied] = useState<"copied" | "shared" | "failed" | null>(null);
  return (
    <Sheet
      visible
      onClose={onLater}
      title="Your note couldn't be sent"
      footer={
        <View style={{ gap: spacing.sm }}>
          <Btn title={copied === "copied" ? "Copied" : COPY} icon="copy-outline" variant="tonal" onPress={() => void shareText(note.text).then(setCopied)} />
          <Btn title="Delete note" variant="ghost" onPress={() => setAsking(true)} />
        </View>
      }
    >
      <Txt>{note.refused}</Txt>
      <Muted>{`What you wrote in ${note.study}:`}</Muted>
      <Txt selectable>{note.text}</Txt>
      <ErrorBanner message={copied === "failed" ? "We couldn't copy that. Select the words and copy them instead." : null} />
      <ConfirmDialog
        visible={asking}
        title="Delete this note?"
        message="It was never sent, so it's deleted for good."
        onConfirm={() => unsentNotes.drop(note)}
        onClose={() => setAsking(false)}
      />
    </Sheet>
  );
};

export const StudyNoteSync = () => {
  const { isAuthenticated } = useConvexAuth();
  const owner = useAccountId();
  const offline = useOffline();
  const pathname = usePathname();
  const notes = useUnsentNotes(owner);
  const save = useMutation(api.studyNotes.save);
  const [round, setRound] = useState(0);
  const [later, setLater] = useState<readonly string[]>([]);
  useRestartHold(notes.some(({ kept }) => !kept));

  useEffect(() => {
    const note = isAuthenticated && !offline ? nextToSend(notes) : undefined;
    if (!note) return;
    const timer = setTimeout(() => void sendNote(note, save).then(() => setRound((n) => n + 1)), waitFor(note, Date.now()));
    return () => clearTimeout(timer);
  }, [isAuthenticated, offline, notes, save, round]);

  const playing = pathname.startsWith("/games") || pathname.startsWith("/world");
  const refused = isAuthenticated && !playing ? notes.find((note) => note.refused !== undefined && !later.includes(noteName(note))) : undefined;
  return refused ? <RefusedNote key={noteName(refused)} note={refused} onLater={() => setLater([...later, noteName(refused)])} /> : null;
};
