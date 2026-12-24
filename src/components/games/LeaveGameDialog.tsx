import { Btn, Muted, OptionSheet, Row } from "@/components/ui";
import { radius, spacing, typography, useAppTheme } from "@/theme";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

/**
 * Asked when you go back in the middle of a run, and shown when you come back
 * to one after leaving the app (`away`). Continue is the default:
 * it's the main button, and closing the dialog any other way (the backdrop,
 * Escape on web) carries on too.
 */
export const LeaveGameDialog = ({
  visible,
  onLeave,
  onContinue,
  away = false,
  inline = false,
  extra = null,
}: {
  visible: boolean;
  /** Paused because the app stopped being in front, not because the player asked to leave. */
  away?: boolean;
  onLeave: () => void;
  onContinue: () => void;
  /**
   * Drawn in place over the game instead of in a modal: a modal is its own
   * window, upright in portrait, which is wrong over a game turned sideways.
   */
  inline?: boolean;
  extra?: ReactNode;
}) =>
  inline ? (
    visible ? <InlineDialog words={wordsFor(away)} onLeave={onLeave} onContinue={onContinue} extra={extra} /> : null
  ) : (
  <OptionSheet
    visible={visible}
    title={wordsFor(away).title}
    onClose={onContinue}
    footer={
      <Row spread>
        <Btn title="Leave game" variant="danger" onPress={onLeave} />
        <Btn title="Continue" onPress={onContinue} />
      </Row>
    }
  >
    <Muted>{wordsFor(away).message}</Muted>
    {extra ? <View style={styles.extra}>{extra}</View> : null}
  </OptionSheet>
  );

const wordsFor = (away: boolean) =>
  away
    ? { title: "Game paused", message: "Continue when you're ready. If you leave, this run ends and its score isn't saved." }
    : { title: "Leave this game?", message: "The game is paused. If you leave, this run ends and its score isn't saved." };

const InlineDialog = ({ words, onLeave, onContinue, extra }: { words: ReturnType<typeof wordsFor>; onLeave: () => void; onContinue: () => void; extra: ReactNode }) => {
  const t = useAppTheme();
  return (
    <View style={[StyleSheet.absoluteFill, styles.center]} accessibilityViewIsModal>
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: t.overlay }]}
        onPress={onContinue}
        accessibilityLabel="Continue"
      />
      <View style={[styles.card, { backgroundColor: t.card }]} accessibilityRole="alert">
        <Text style={[typography.headline, { color: t.text }]}>{words.title}</Text>
        <Muted>{words.message}</Muted>
        {extra}
        <Row spread>
          <Btn title="Leave game" variant="danger" onPress={onLeave} />
          <Btn title="Continue" onPress={onContinue} />
        </Row>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  extra: { marginTop: spacing.md, marginHorizontal: spacing.sm },
  center: { alignItems: "center", justifyContent: "center", padding: spacing.xl, zIndex: 20 },
  card: { width: "100%", maxWidth: 420, borderRadius: radius.xl, padding: spacing.xl, gap: spacing.md },
});
