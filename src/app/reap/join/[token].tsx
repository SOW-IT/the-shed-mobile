import { useMutation, useQuery } from "convex/react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "@convex/_generated/api";
import { useAttempt } from "@/components/reap/useAttempt";
import { SignInPrompt } from "@/components/SignInPrompt";
import { Btn, EmptyState, ErrorBanner, Field, LoadingState, Muted, Screen, Select } from "@/components/ui";
import { useRestartHold } from "@/hooks/useRestartHold";
import { useSignedOut } from "@/hooks/useSignedOut";
import { backOr } from "@/lib/goBack";
import { spacing } from "@/theme";

const NO_CAMPUS = "";
const NAME_MAX = 80;

export default function JoinReapGroupScreen() {
  const token = String(useLocalSearchParams<{ token: string }>().token);
  const router = useRouter();
  const signedOut = useSignedOut();
  const page = useQuery(api.reapGroups.joinPage, { token });
  const join = useMutation(api.reapGroups.join);
  const { error, busy, attempt } = useAttempt();
  const [typed, setTyped] = useState<string | null>(null);
  const [campus, setCampus] = useState(NO_CAMPUS);
  const tried = useRef(false);
  const back = () => backOr(router, "/reap");
  const asks = page?.newHere && (page.newHere.name === null || page.newHere.campuses.length > 0) ? page.newHere : null;
  useRestartHold(asks !== null);

  const go = (details: { name?: string; campus?: string } = {}) =>
    attempt(async () => {
      const id = await join({ token, ...details });
      router.replace({ pathname: "/reap/group/[id]", params: { id } });
    });
  const straightIn = !!page && asks === null;
  useEffect(() => {
    if (!straightIn || tried.current) return;
    tried.current = true;
    void go();
  });

  if (page === undefined && !signedOut) return <LoadingState />;
  if (!page) {
    return (
      <Screen title="Join a REAP group" onBack={back}>
        {signedOut ? (
          <SignInPrompt what="group" />
        ) : (
          <EmptyState icon="link-outline" title="This link doesn't work any more" message="Ask the group's leader for a new one." />
        )}
      </Screen>
    );
  }
  if (!asks) {
    if (!error) return <LoadingState />;
    return (
      <Screen title={page.name} onBack={back}>
        <View style={styles.form}>
          <ErrorBanner message={error} />
          <Btn title="Try again" loading={busy} onPress={() => void go()} />
        </View>
      </Screen>
    );
  }
  const name = typed ?? asks.name ?? "";
  return (
    <Screen title={`Join ${page.name}`} onBack={back} maxWidth={520}>
      <View style={styles.form}>
        <Muted>So your group knows who you are.</Muted>
        <ErrorBanner message={error} />
        <Field label="Full name" value={name} onChangeText={setTyped} autoCapitalize="words" maxLength={NAME_MAX} testID="reap-join-name" />
        {asks.campuses.length > 0 ? (
          <Select label="Campus" value={campus} options={[{ value: NO_CAMPUS, label: "None of these" }, ...asks.campuses]} onSelect={setCampus} />
        ) : null}
        <Btn title="Join group" loading={busy} disabled={!name.trim()} onPress={() => void go({ name, ...(campus ? { campus } : {}) })} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md },
});
