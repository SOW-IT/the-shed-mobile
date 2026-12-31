import { useMutation } from "convex/react";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "@convex/_generated/api";
import { joinPath } from "@shared/reapGroups";
import { Btn, Card, ErrorBanner, Muted, SectionTitle, ToggleSwitch, Txt } from "@/components/ui";
import { shareUrl, webOrigin } from "@/lib/shareUrl";
import { spacing } from "@/theme";
import type { Group } from "./GroupPeople";
import { useAttempt } from "./useAttempt";

const COULD_NOT_SHARE = "The link couldn't be shared. Press and hold it to copy it.";

export const GroupLink = ({ group }: { group: Group }) => {
  const setLink = useMutation(api.reapGroups.setLink);
  const { error, busy, attempt } = useAttempt();
  const [shared, setShared] = useState<{ url: string; how: "copied" | "shared" | "failed" } | null>(null);
  const url = group.linkToken ? `${webOrigin()}${joinPath(group.linkToken)}` : null;
  const how = shared?.url === url ? shared?.how : undefined;
  return (
    <>
      <SectionTitle>Group link</SectionTitle>
      <Card style={styles.card}>
        <View style={styles.row}>
          <View style={styles.words}>
            <Txt style={{ fontWeight: "600" }}>People can join with the link</Txt>
            <Muted>Turning it off stops the old link for good. You get a new one if you turn it on again.</Muted>
          </View>
          <ToggleSwitch
            accessibilityLabel="People can join with the link"
            value={url !== null}
            disabled={busy}
            onValueChange={(on) => void attempt(() => setLink({ groupId: group._id, on }))}
          />
        </View>
        <ErrorBanner message={error ?? (how === "failed" ? COULD_NOT_SHARE : null)} />
        {url ? (
          <>
            <Txt selectable testID="reap-group-link">{url}</Txt>
            <Btn
              title={how === "copied" ? "Link copied" : "Share link"}
              icon="share-outline"
              variant="tonal"
              onPress={() => void shareUrl(url).then((result) => setShared({ url, how: result }))}
            />
          </>
        ) : null}
      </Card>
    </>
  );
};

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  words: { flex: 1, gap: spacing.xs },
});
