import { useAppUpdate } from "@/hooks/useAppUpdate";
import { useMinuteTick } from "@/hooks/useMinuteTick";
import { keyed } from "@/lib/listKeys";
import { shrinkPhotoForUpload } from "@/lib/shrinkPhotoForUpload";
import { withRestartHeld } from "@/lib/restartHold";
import { uploadLocalFileToUrl } from "@/lib/uploadLocalFile";
import Ionicons from "@expo/vector-icons/Ionicons";
import { isSowStaffAddress } from "@shared/rollcallImport";
import { useMutation, useQuery } from "convex/react";
import Constants from "expo-constants";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { ReactNode, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Switch, type SwitchProps, Text, View } from "react-native";
import { api } from "../../convex/_generated/api";
import { timeAgo } from "../../shared/datetime";
import {
  formatAssignment,
  roleLabel,
  staffYearForDate,
} from "../../shared/flow";
import { radius, spacing, typography, useAppTheme, fixedColours } from "../theme";
import { ChromeScreen } from "./ChromeScreen";
import { ChurchDetails, ChurchPicker } from "./ChurchPicker";
import { DeleteAccountCard } from "./DeleteAccountCard";
import { useSpotifyPlaylist } from "./music/useSpotifyPlaylist";
import { SignInPrompt } from "./SignInPrompt";
import {
  Avatar,
  Btn,
  Card,
  ConfirmDialog,
  ErrorBanner,
  errorMessage,
  FadeInView,
  LoadingState,
  Muted,
  Screen,
  SectionTitle,
  stagger,
  Txt,
  Facts,
} from "./ui";
import { FontAwesomeSubsetIcons } from "./ui/subsetIcons";
import { backOr } from "@/lib/goBack";

const ProfileFrame = ({
  asTab,
  onBack,
  children,
}: {
  asTab: boolean;
  onBack?: () => void;
  children: ReactNode;
}) =>
  asTab ? (
    <ChromeScreen>{children}</ChromeScreen>
  ) : (
    <Screen title="Profile" onBack={onBack}>
      {children}
    </Screen>
  );

function SpotifyConnectionCard() {
  const t = useAppTheme();
  const spotify = useSpotifyPlaylist();
  const [confirmingDisconnect, setConfirmingDisconnect] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const statusColor = spotify.connected ? t.success : t.danger;

  const handleConnect = async () => {
    setError(null);
    try {
      await spotify.connect();
    } catch (e) {
      setError(`Couldn't connect Spotify. ${errorMessage(e)}`);
    }
  };

  const disconnect = async () => {
    setError(null);
    try {
      await spotify.disconnect();
    } catch (e) {
      setError(`Couldn't disconnect Spotify. ${errorMessage(e)}`);
    }
  };

  return (
    <Card style={{ gap: spacing.md }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.md,
        }}
      >
        {/* Spotify logo */}
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: fixedColours.spotifyGreen,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <FontAwesomeSubsetIcons name="spotify" size={27} color={fixedColours.onColour} />
        </View>

        {/* Account status */}
        <View style={{ flex: 1, gap: 5 }}>
          <Text
            style={[typography.label, { color: t.text, fontWeight: "700" }]}
          >
            Spotify
          </Text>

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 5,
            }}
          >
            {spotify.ready ? (
              <Ionicons
                name={spotify.connected ? "checkmark-circle" : "close-circle"}
                size={15}
                color={statusColor}
              />
            ) : (
              <Ionicons name="time-outline" size={15} color={t.muted} />
            )}

            <Text
              style={[
                typography.caption,
                {
                  color: spotify.ready ? statusColor : t.muted,
                  fontWeight: "600",
                },
              ]}
            >
              {!spotify.ready
                ? "Checking connection…"
                : spotify.connected
                  ? "Connected"
                  : "Not connected"}
            </Text>
          </View>
        </View>

        {/* Connect / Disconnect */}
        {spotify.ready && (
          <Pressable
            disabled={spotify.connecting}
            accessibilityRole="button"
            onPress={
              spotify.connected
                ? () => setConfirmingDisconnect(true)
                : () => void handleConnect()
            }
            style={{
              minHeight: 44,
              justifyContent: "center",
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              borderRadius: radius.md,
              backgroundColor: t.inputBackground,
              opacity: spotify.connecting ? 0.5 : 1,
            }}
          >
            <Text
              style={[
                typography.caption,
                {
                  color: t.text,
                  fontWeight: "700",
                },
              ]}
            >
              {spotify.connecting
                ? "Connecting…"
                : spotify.connected
                  ? "Disconnect"
                  : "Connect"}
            </Text>
          </Pressable>
        )}
      </View>
      <Muted>Imports playlists into Praise List requests.</Muted>
      <ErrorBanner message={error ?? spotify.error} />
      <ConfirmDialog
        visible={confirmingDisconnect}
        title="Disconnect Spotify?"
        message="You'll need to connect again to import playlists."
        confirmLabel="Disconnect Spotify"
        onConfirm={() => void disconnect()}
        onClose={() => setConfirmingDisconnect(false)}
      />
    </Card>
  );
}

/** Taps this close together count towards the three that open the games. */
const TAP_WINDOW_MS = 600;

/**
 * The app version at the foot of your profile. Three quick taps open the
 * games; it looks and reads the same as plain text.
 */
const VersionText = () => {
  const t = useAppTheme();
  const router = useRouter();
  const taps = useRef({ count: 0, at: 0 });
  const onPress = () => {
    const now = Date.now();
    const count = now - taps.current.at < TAP_WINDOW_MS ? taps.current.count + 1 : 1;
    taps.current = { count: count === 3 ? 0 : count, at: now };
    if (count === 3) router.push("/games");
  };
  return (
    <Text
      onPress={onPress}
      suppressHighlighting
      testID="profile-version"
      style={[typography.caption, styles.versionText, { color: t.muted }]}
    >
      Version {Constants.expoConfig?.version ?? "—"}
    </Text>
  );
};

const AppUpdateButton = () => {
  const update = useAppUpdate();
  if (!update.button) return null;
  return (
    <View style={styles.updateApp} testID="profile-update">
      {update.button === "restart" ? (
        <Btn
          title={update.restarting ? "Updating…" : update.state === "ready" ? "Update ready" : "Update"}
          icon="refresh"
          variant="tonal"
          disabled={update.restarting}
          onPress={update.restart}
        />
      ) : (
        <Btn title={`Open the ${update.store}`} icon="arrow-down-circle-outline" variant="tonal" onPress={update.openStore} />
      )}
      <ErrorBanner message={update.button === "restart" && update.failed ? "The update didn't download. Check your connection and try again." : null} />
    </View>
  );
};

/**
 * A person's profile. Your own (`asTab`) is a root screen from the side menu,
 * with the top bar; anyone else's opens on top of the screen you came from,
 * with a back button.
 */
/**
 * iOS draws the native switch. On web it's a 40×20 box, so a transparent
 * 44pt box around it takes the click instead (the switch ignores the pointer,
 * so a click toggles once); Tab and Space still reach the switch itself.
 */
const ToggleSwitch = (props: SwitchProps) => {
  if (Platform.OS !== "web") return <Switch {...props} />;
  const { value, onValueChange, disabled } = props;
  return (
    <Pressable
      accessible={false}
      focusable={false}
      disabled={disabled}
      onPress={() => onValueChange?.(!value)}
      style={styles.switchTarget}
    >
      <Switch {...props} style={styles.switchOnWeb} />
    </Pressable>
  );
};

export const ProfileView = ({
  email,
  asTab = false,
}: {
  email?: string;
  asTab?: boolean;
}) => {
  const t = useAppTheme();
  const profile = useQuery(api.profile.get, email ? { email } : {});
  const me = useQuery(api.directory.me);
  const isStaff = me?.profile != null;
  const spotifyConnected =
    useQuery(api.spotifyConnections.getConnection)?.connected === true;
  useMinuteTick();
  const generateAvatarUploadUrl = useMutation(
    api.profile.generateAvatarUploadUrl,
  );
  const setAvatar = useMutation(api.profile.setAvatar);
  const setReminderEmails = useMutation(api.profile.setReminderEmails);
  const setDevotionalReminders = useMutation(api.profile.setDevotionalReminders);

  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const router = useRouter();
  const goBack = () => backOr(router, "/org");

  if (profile === undefined) {
    return (
      <ProfileFrame asTab={asTab} onBack={goBack}>
        <LoadingState />
      </ProfileFrame>
    );
  }
  if (profile === null) {
    return (
      <ProfileFrame asTab={asTab} onBack={goBack}>
        <SignInPrompt what="page" />
        {email ? null : <VersionText />}
        {email ? null : <AppUpdateButton />}
      </ProfileFrame>
    );
  }

  const currentYear = staffYearForDate(new Date());
  const current = profile.serviceHistory.find((h) => h.year === currentYear);
  const neverStaff = profile.serviceHistory.length === 0;

  const pickPhoto = async () => {
    setError(null);
    try {
      const result = await withRestartHeld(() =>
        ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 1,
        })
      );
      if (result.canceled) return;
      setUploading(true);
      const picked = result.assets[0];
      const photo = await shrinkPhotoForUpload(picked.uri, picked.mimeType);
      const uploadUrl = await generateAvatarUploadUrl();
      const storageId = await uploadLocalFileToUrl(uploadUrl, photo);
      await setAvatar({ storageId });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setUploading(false);
    }
  };

  return (
    <ProfileFrame asTab={asTab} onBack={goBack}>
      <FadeInView delay={40}>
        <Card style={styles.hero}>
          <View>
            <Avatar photo={profile.photo} name={profile.name} size={92} />
            {profile.isMe && (
              <Pressable
                disabled={uploading}
                onPress={() => void pickPhoto()}
                accessibilityRole="button"
                accessibilityLabel="Change your photo"
                testID="profile-change-photo"
                style={styles.cameraTarget}
              >
                {({ pressed }) => (
                  <View
                    style={[
                      styles.cameraBadge,
                      { backgroundColor: t.primary, borderColor: t.card },
                      (pressed || uploading) && { opacity: 0.7 },
                    ]}
                  >
                    <Ionicons name="camera" size={14} color={t.onPrimary} />
                  </View>
                )}
              </Pressable>
            )}
          </View>
          <Text
            style={[typography.title, { color: t.text, textAlign: "center" }]}
          >
            {profile.name ?? profile.email}
          </Text>
          {profile.email ? (
            <Text style={[typography.caption, { color: t.muted }]}>
              {profile.email}
            </Text>
          ) : null}
          {profile.isMe ? (
            profile.googleSyncedAt ? (
              <View
                style={[
                  styles.syncChip,
                  { backgroundColor: t.inputBackground },
                ]}
              >
                <Ionicons name="logo-google" size={12} color={t.muted} />
                <Text style={[typography.caption, { color: t.muted }]}>
                  Synced from Google {timeAgo(profile.googleSyncedAt)}
                </Text>
              </View>
            ) : null
          ) : profile.lastOnlineAt ? (
            <Text style={[typography.caption, { color: t.muted }]}>
              Last online {timeAgo(profile.lastOnlineAt)}
            </Text>
          ) : profile.hasSignedIn === false ? (
            <Text style={[typography.caption, { color: t.muted }]}>
              Hasn&apos;t signed in to The SHED yet
            </Text>
          ) : null}
          {current ? (
            <View
              style={[
                styles.assignmentPill,
                { backgroundColor: t.primarySoft },
              ]}
            >
              <Facts
                style={{ color: t.dark ? t.text : t.primary, fontWeight: "600" }}
                parts={[
                  (current.assignments ?? []).length > 0
                    ? current.assignments
                        .map((a) => formatAssignment(a, current.roleTitles))
                        .join(", ")
                    : current.roles
                        .map((r) => roleLabel(r, current.roleTitles))
                        .join(", "),
                  current.year,
                ]}
              />
            </View>
          ) : neverStaff && !isSowStaffAddress(profile.email ?? undefined) ? (
            <Muted>Personal account</Muted>
          ) : neverStaff ? (
            <Muted>No staff profile for {currentYear}</Muted>
          ) : (
            <Muted>No assignment for {currentYear}</Muted>
          )}
          <ErrorBanner message={error} />
        </Card>
      </FadeInView>

      {profile.isMe && (
        <FadeInView delay={stagger(1)}>
          <Card>
            <ChurchPicker church={profile.church} />
          </Card>
        </FadeInView>
      )}

      {profile.isMe && profile.reminderEmails !== null && (
        <FadeInView delay={stagger(2)}>
          <Card>
            <Text style={[typography.label, { color: t.muted }]}>
              Notifications
            </Text>
            <View style={styles.toggleRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt style={{ fontWeight: "600" }}>
                  Email me daily reminders
                </Txt>
                <Muted>
                  One morning email listing what&apos;s waiting on you.
                </Muted>
              </View>
              <ToggleSwitch
                accessibilityLabel="Email me daily reminders"
                value={profile.reminderEmails}
                onValueChange={(enabled) => {
                  setError(null);
                  void setReminderEmails({ enabled }).catch((e: unknown) =>
                    setError(errorMessage(e)),
                  );
                }}
                trackColor={{ false: t.ghost, true: t.primarySoft }}
                thumbColor={profile.reminderEmails ? t.primary : t.faint}
              />
            </View>
            {profile.devotionalReminders !== null && (
              <View
                style={[
                  styles.toggleRow,
                  {
                    paddingTop: spacing.md,
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: t.separator,
                  },
                ]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt style={{ fontWeight: "600" }}>
                    Devotional reminders
                  </Txt>
                  <Muted>
                    8 pm reminder if you haven&apos;t done today&apos;s devotional in an active group.
                  </Muted>
                </View>
                <ToggleSwitch
                  accessibilityLabel="Devotional reminders"
                  value={profile.devotionalReminders}
                  onValueChange={(enabled) => {
                    setError(null);
                    void setDevotionalReminders({ enabled }).catch((e: unknown) =>
                      setError(errorMessage(e)),
                    );
                  }}
                  trackColor={{ false: t.ghost, true: t.primarySoft }}
                  thumbColor={profile.devotionalReminders ? t.primary : t.faint}
                />
              </View>
            )}
          </Card>
        </FadeInView>
      )}

      {!profile.isMe && profile.church ? (
        <FadeInView delay={stagger(1)}>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`${profile.church.name}. See who goes there`}
            onPress={() =>
              router.push({
                pathname: "/churches",
                params: { church: profile.church!._id },
              })
            }
            style={({ pressed }) => pressed && { opacity: 0.85 }}
          >
            <Card style={{ gap: spacing.sm }}>
              <Text style={[typography.label, { color: t.muted }]}>
                Local church
              </Text>
              <ChurchDetails church={profile.church} />
              <View style={styles.seeWho}>
                <Text
                  style={[
                    typography.caption,
                    { color: t.primary, fontWeight: "700" },
                  ]}
                >
                  See who goes there
                </Text>
                <Ionicons name="chevron-forward" size={16} color={t.primary} />
              </View>
            </Card>
          </Pressable>
        </FadeInView>
      ) : null}

      {neverStaff ? null : <SectionTitle>Service history</SectionTitle>}
      {neverStaff ? null : (
        <FadeInView delay={stagger(2)}>
          <Card style={styles.history}>
            {profile.serviceHistory.map((entry, index) => (
              <View
                key={entry.year}
                style={[
                  styles.historyRow,
                  index > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: t.separator,
                  },
                ]}
              >
                <View style={styles.yearCol}>
                  <Text style={[styles.yearText, { color: t.text }]}>
                    {entry.year}
                  </Text>
                  {entry.year === currentYear ? (
                    <Text style={[typography.caption, { color: t.muted }]}>
                      This year
                    </Text>
                  ) : null}
                </View>
                <View style={{ flex: 1 }}>
                  {(entry.assignments ?? []).length > 0 ? (
                    <View style={styles.assignmentChips}>
                      {keyed(entry.assignments, (a) => formatAssignment(a, entry.roleTitles)).map(({ item: a, key }) => (
                        <View
                          key={key}
                          style={[
                            styles.assignmentChip,
                            { backgroundColor: t.primarySoft },
                          ]}
                        >
                          <Text
                            style={[
                              styles.assignmentChipText,
                              { color: t.dark ? t.text : t.primary },
                            ]}
                          >
                            {formatAssignment(a, entry.roleTitles)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Txt style={{ fontWeight: "700" }}>
                      {entry.roles
                        .map((r) => roleLabel(r, entry.roleTitles))
                        .join(", ") || "—"}
                    </Txt>
                  )}
                </View>
              </View>
            ))}
          </Card>
        </FadeInView>
      )}
      {profile.isMe && (isStaff || spotifyConnected) && (
        <FadeInView delay={stagger(2)}>
          <SpotifyConnectionCard />
        </FadeInView>
      )}
      {profile.isMe && <DeleteAccountCard />}
      {profile.isMe && <VersionText />}
      {profile.isMe && <AppUpdateButton />}
    </ProfileFrame>
  );
};

const styles = StyleSheet.create({
  // A plain cursor, so the easter egg doesn't show itself on web.
  versionText: { textAlign: "center", cursor: "auto" },
  updateApp: { alignItems: "center", gap: spacing.sm },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  switchTarget: { minWidth: 44, minHeight: 44, margin: -12, alignItems: "center", justifyContent: "center" },
  switchOnWeb: { pointerEvents: "none" },
  syncChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  seeWho: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    alignSelf: "flex-end",
  },
  hero: { alignItems: "center", paddingVertical: spacing.xxl },
  // A transparent 44pt target centred where the 28pt badge sits (its old
  // right and bottom were -2), so the badge doesn't move.
  cameraTarget: {
    position: "absolute",
    right: -10,
    bottom: -10,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  cameraBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2.5,
    alignItems: "center",
    justifyContent: "center",
  },
  assignmentPill: {
    borderRadius: radius.full,
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginTop: 2,
  },
  assignmentChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  assignmentChip: {
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  assignmentChipText: {
    fontSize: 12,
    fontWeight: "600",
  },
  history: { paddingVertical: spacing.xs, gap: 0 },
  historyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  yearCol: { width: 64 },
  yearText: { ...typography.section },
});
