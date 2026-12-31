import { View } from "react-native";
import { alertGoogleRejected } from "@/lib/signInAlerts";
import { useGoogleSignIn } from "@/hooks/useGoogleSignIn";
import { Btn, EmptyState, ErrorBanner, ReadableColumn } from "@/components/ui";
import { spacing } from "@/theme";

export const SignInPrompt = ({ what }: { what: string }) => {
  const sow = useGoogleSignIn();
  const signIn = async () => {
    if ((await sow.signInWithGoogle()) === "rejected") alertGoogleRejected();
  };
  return (
    <ReadableColumn>
      <EmptyState
        icon="lock-closed-outline"
        title={`Sign in to see this ${what}`}
        message="You'll come straight back here. If you serve with SOW, use your sow.org.au account."
      />
      <View style={{ gap: spacing.sm, alignItems: "center" }}>
        <Btn
          title="Sign in with Google"
          icon="logo-google"
          loading={sow.busy}
          onPress={() => void signIn()}
        />
        <ErrorBanner message={sow.error} />
      </View>
    </ReadableColumn>
  );
};
