import { useWideLayout } from "@/components/nav/layout";
import { TabBarShownContext } from "@/components/nav/tabBarShown";
import { hapticSelect, LoadingState, usePressScale } from "@/components/ui";
import { useBadgeSync } from "@/hooks/useBadgeSync";
import { useGrievancesBadge } from "@/hooks/useGrievancesBadge";
import { usePushRegistration } from "@/hooks/usePushRegistration";
import { useOpensSignedOut } from "@/hooks/useOpensSignedOut";
import { useReportAppVersion } from "@/hooks/useReportAppVersion";
import { BOTTOM_TAB_HEIGHT, radius, useAppTheme, fixedColours } from "@/theme";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useConvexAuth, useQuery } from "convex/react";
import { Redirect, Tabs } from "expo-router";
import type { ReactElement } from "react";
import {
  AccessibilityState,
  Animated,
  ColorValue,
  GestureResponderEvent,
  Platform,
  Pressable,
  PressableStateCallbackType,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../../../convex/_generated/api";
import { HOME_LINKS, HOME_TAB_SHOWN } from "../../../shared/homeContent";

const TabPill = ({
  focused,
  children,
}: {
  focused: boolean;
  children: React.ReactNode;
}) => {
  const t = useAppTheme();
  return (
    <View
      style={[styles.tabPill, focused && { backgroundColor: t.primarySoft }]}
    >
      {children}
    </View>
  );
};

const tabIcon = (
  outline: keyof typeof Ionicons.glyphMap,
  filled: keyof typeof Ionicons.glyphMap,
) => {
  const TabBarIcon = ({
    color,
    focused,
  }: {
    color: ColorValue;
    focused: boolean;
  }) => (
    <TabPill focused={focused}>
      <Ionicons
        name={focused ? filled : outline}
        size={22}
        color={color as string}
      />
    </TabPill>
  );
  return TabBarIcon;
};

type TabBarButtonProps = {
  children?:
    React.ReactNode | ((state: PressableStateCallbackType) => React.ReactNode);
  style?: StyleProp<ViewStyle>;
  href?: string | null;
  onPress?: ((e: GestureResponderEvent) => void) | null;
  onPressIn?: ((e: GestureResponderEvent) => void) | null;
  onPressOut?: ((e: GestureResponderEvent) => void) | null;
  onLongPress?: ((e: GestureResponderEvent) => void) | null;
  accessibilityState?: AccessibilityState;
  accessibilityLabel?: string;
  testID?: string;
  disabled?: boolean | null;
};

const inactivePressableState = {
  pressed: false,
  hovered: false,
  focused: false,
};

const ShowsTabBar = ({ children }: { children: ReactElement }) => (
  <TabBarShownContext.Provider value>{children}</TabBarShownContext.Provider>
);

const sideMenuOnly = { tabBarItemStyle: { display: "none" as const } };

const AnimatedTabBarButton = ({
  children,
  style,
  onPress,
  onPressIn,
  onPressOut,
  onLongPress,
  disabled,
  ...rest
}: TabBarButtonProps) => {
  const { scale, onPressIn: scaleIn, onPressOut: scaleOut } = usePressScale();
  const handlePress = (e: GestureResponderEvent) => {
    if (Platform.OS === "web" && rest.href != null) {
      // On the web the press is a click, which also carries its keys and button.
      const we: GestureResponderEvent & {
        metaKey?: boolean;
        altKey?: boolean;
        ctrlKey?: boolean;
        shiftKey?: boolean;
        button?: number | null;
      } = e;
      const hasModifier = we.metaKey || we.altKey || we.ctrlKey || we.shiftKey;
      const isLeftClick = we.button == null || we.button === 0;
      if (!hasModifier && isLeftClick) {
        we.preventDefault?.();
        onPress?.(e);
      }
      return;
    }
    onPress?.(e);
  };
  return (
    <Pressable
      {...rest}
      disabled={disabled ?? undefined}
      onLongPress={onLongPress ?? undefined}
      style={[style, styles.tabButton]}
      onPress={handlePress}
      onPressIn={(e) => {
        scaleIn();
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scaleOut();
        onPressOut?.(e);
      }}
    >
      <Animated.View
        style={[styles.tabButtonInner, { transform: [{ scale }] }]}
      >
        {typeof children === "function"
          ? children(inactivePressableState)
          : children}
      </Animated.View>
    </Pressable>
  );
};

export default function TabsLayout() {
  const { isAuthenticated } = useConvexAuth();
  const me = useQuery(api.directory.me);
  const t = useAppTheme();
  const insets = useSafeAreaInsets();
  const waitingForRole = isAuthenticated && me === undefined;
  usePushRegistration({
    navigationReady: !waitingForRole,
    signedInAs: me?.email ?? null,
  });
  useReportAppVersion();
  useBadgeSync(me === undefined ? undefined : !!me?.profile);

  const isStaff = !!me?.profile;
  const grievancesBadge = useGrievancesBadge();

  const wide = useWideLayout();
  const opensOnGames = useOpensSignedOut();

  if (waitingForRole) {
    return <LoadingState />;
  }
  // Here, not in the index screen, so the tab bar isn't drawn on the way.
  if (opensOnGames) {
    return (
      <>
        <LoadingState />
        <Redirect href={HOME_LINKS.opensSignedOut} />
      </>
    );
  }

  return (
    <Tabs
      backBehavior="history"
      screenLayout={ShowsTabBar}
      tabBar={
        wide ? () => <View style={{ height: insets.bottom }} /> : undefined
      }
      screenListeners={{ tabPress: () => hapticSelect() }}
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarActiveTintColor: t.primary,
        tabBarInactiveTintColor: t.faint,
        tabBarButton: (props) => <AnimatedTabBarButton {...props} />,
        tabBarBadgeStyle: {
          backgroundColor: t.accent,
          color: fixedColours.onColour,
          fontSize: 11,
          fontWeight: "700",
        },
        tabBarStyle: {
          backgroundColor: t.card,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: t.border,
          height: BOTTOM_TAB_HEIGHT + insets.bottom,
          paddingBottom: insets.bottom,
          paddingTop: 0,
          elevation: 0,
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Home",
          ...(HOME_TAB_SHOWN ? {} : sideMenuOnly),
          tabBarIcon: tabIcon("home-outline", "home"),
        }}
      />
      <Tabs.Screen
        name="index"
        options={{
          title: "Reimbursements",
          ...sideMenuOnly,
        }}
      />
      <Tabs.Screen
        name="design-requests"
        options={{ title: "Design Requests", ...sideMenuOnly }}
      />
      <Tabs.Screen
        name="event-requests"
        options={{ title: "Event Requests", ...sideMenuOnly }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: "Profile", ...sideMenuOnly }}
      />
      <Tabs.Screen
        name="attendance"
        options={{
          title: "Attendance",
          ...(isStaff ? {} : sideMenuOnly),
          tabBarIcon: tabIcon("checkbox-outline", "checkbox"),
        }}
      />
      {/* Staff get the Calendar in Insights' place; Insights moves to their side menu. */}
      <Tabs.Screen
        name="calendar"
        options={{
          title: "Calendar",
          ...(isStaff ? {} : sideMenuOnly),
          // The same as the side menu's, so it isn't mistaken for Event Requests.
          tabBarIcon: tabIcon("calendar-outline", "calendar"),
        }}
      />
      <Tabs.Screen
        name="devotionals"
        options={{
          title: "Devotionals",
          ...(isAuthenticated ? {} : sideMenuOnly),
          tabBarIcon: tabIcon("book-outline", "book"),
        }}
      />
      <Tabs.Screen
        name="org"
        options={{
          title: "People",
          ...(isAuthenticated ? sideMenuOnly : {}),
          tabBarIcon: tabIcon("people-outline", "people"),
        }}
      />
      <Tabs.Screen
        name="music"
        options={{
          title: "Praise List",
          ...sideMenuOnly,
        }}
      />
      <Tabs.Screen
        name="insights"
        options={{
          title: "Insights",
          ...sideMenuOnly,
        }}
      />
      <Tabs.Screen
        name="churches"
        options={{
          title: "Churches",
          ...(isStaff ? sideMenuOnly : {}),
          tabBarIcon: tabIcon("business-outline", "business"),
        }}
      />
      <Tabs.Screen
        name="grievances"
        options={{
          title: "Grievances",
          tabBarIcon: tabIcon("shield-checkmark-outline", "shield-checkmark"),
          tabBarBadge: grievancesBadge > 0 ? grievancesBadge : undefined,
        }}
      />
      <Tabs.Screen
        name="mentoring"
        options={{ title: "Mentoring", ...sideMenuOnly }}
      />
      <Tabs.Screen
        name="announcements"
        options={{ title: "Announcements", ...sideMenuOnly }}
      />
      <Tabs.Screen
        name="admin"
        options={{
          title: "Admin",
          ...sideMenuOnly,
          tabBarIcon: tabIcon("settings-outline", "settings"),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabButton: {
    paddingVertical: 0,
  },
  tabButtonInner: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  tabPill: {
    width: 58,
    height: 32,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
