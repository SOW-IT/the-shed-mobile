import { useAuthActions } from "@convex-dev/auth/react";
import { useMutation } from "convex/react";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { type Href, useRouter } from "expo-router";
import { useCallback, useEffect } from "react";
import { AppState, Platform } from "react-native";
import { useAccountId } from "@/hooks/useAccountId";
import { sendAllNotes, unsentNotes } from "@/lib/sendNotes";
import { consumeNotificationDeepLink } from "../../shared/deepLinks";
import { api } from "../../convex/_generated/api";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: true,
  }),
});

const handledNotificationIds = new Set<string>();

let thisPhoneToken: string | null = null;

const UNREGISTER_WAIT_MS = 3000;
const SEND_NOTES_WAIT_MS = 5000;

const within = (ms: number, task: Promise<unknown>) => Promise.race([task, new Promise((resolve) => setTimeout(resolve, ms))]);

async function registerThisPhone(
  register: (args: { token: string }) => Promise<null>,
  askPermission: boolean
): Promise<boolean> {
  const projectId = (
    Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined
  )?.eas?.projectId;
  if (!projectId) return false;

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted" && askPermission) {
    status = (await Notifications.requestPermissionsAsync()).status;
  }
  if (status !== "granted") return false;

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Default",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  await register({ token });
  thisPhoneToken = token;
  return true;
}

const withReopenToken = (url: string, token: string) =>
  `${url}${url.includes("?") ? "&" : "?"}reopen=${encodeURIComponent(token)}`;

export const useSignOut = () => {
  const { signOut } = useAuthActions();
  const register = useMutation(api.push.register);
  const unregister = useMutation(api.push.unregister);
  const saveNote = useMutation(api.studyNotes.save);
  const owner = useAccountId();
  return useCallback(async () => {
    if (owner && unsentNotes.all(owner).length > 0) await within(SEND_NOTES_WAIT_MS, sendAllNotes(owner, saveNote));
    const token = thisPhoneToken;
    if (token) {
      await within(UNREGISTER_WAIT_MS, unregister({ token }).catch((e: unknown) => console.warn("Push unregister failed:", e)));
    }
    try {
      await signOut();
      if (owner && Platform.OS === "web") unsentNotes.forget(owner);
      if (thisPhoneToken === token) thisPhoneToken = null;
    } catch (e) {
      if (token) void register({ token }).catch(() => {});
      throw e;
    }
  }, [signOut, register, unregister, saveNote, owner]);
};

export const usePushRegistration = (opts?: {
  navigationReady?: boolean;
  signedInAs?: string | null;
}) => {
  const register = useMutation(api.push.register);
  const signedInAs = opts?.signedInAs ?? null;
  const router = useRouter();
  const navigationReady = opts?.navigationReady ?? true;

  useEffect(() => {
    if (Platform.OS === "web" || !navigationReady) return;

    const openFrom = (response: Notifications.NotificationResponse | null) => {
      const url = consumeNotificationDeepLink(response, handledNotificationIds);
      if (response) {
        Notifications.clearLastNotificationResponse();
      }
      if (url && response) {
        router.push(withReopenToken(url, response.notification.request.identifier) as Href);
      }
    };

    const subscription =
      Notifications.addNotificationResponseReceivedListener(openFrom);
    void Notifications.getLastNotificationResponseAsync().then(openFrom);
    return () => subscription.remove();
  }, [router, navigationReady]);

  useEffect(() => {
    if (!signedInAs || Platform.OS === "web" || !Device.isDevice) return;
    let registered = false;
    let running = false;
    let asked = false;
    const run = async () => {
      if (registered || running) return;
      running = true;
      try {
        registered = await registerThisPhone(register, !asked);
      } catch (e) {
        console.warn("Push registration failed:", e);
      } finally {
        asked = true;
        running = false;
      }
    };
    void run();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void run();
    });
    return () => subscription.remove();
  }, [signedInAs, register]);
};
