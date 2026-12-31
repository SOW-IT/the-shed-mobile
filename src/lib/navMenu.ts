import {
  type Assignment,
  formatAssignment,
  roleLabel,
  type RoleTitles,
} from "../../shared/flow";
import { HOME_TAB_SHOWN } from "../../shared/homeContent";

export type NavKey =
  | "home"
  | "music"
  | "devotionals"
  | "reap"
  | "reimbursements"
  | "designRequests"
  | "eventRequests"
  | "attendance"
  | "calendar"
  | "insights"
  | "org"
  | "profile"
  | "churches"
  | "mentoring"
  | "announcements"
  | "grievances"
  | "garden"
  | "games"
  | "admin";

export const NAV_HREFS = {
  home: "/home",
  music: "/music",
  devotionals: "/devotionals",
  reap: "/reap",
  reimbursements: "/",
  designRequests: "/design-requests",
  eventRequests: "/event-requests",
  attendance: "/attendance",
  calendar: "/calendar",
  insights: "/insights",
  org: "/org",
  profile: "/profile",
  churches: "/churches",
  mentoring: "/mentoring",
  announcements: "/announcements",
  grievances: "/grievances",
  garden: "/world",
  games: "/games",
  admin: "/admin",
} as const satisfies Record<NavKey, string>;

export const NAV_LABELS: Record<NavKey, string> = {
  home: "Home",
  reimbursements: "Reimbursements",
  designRequests: "Design Requests",
  eventRequests: "Event Requests",
  music: "Praise List",
  devotionals: "Devotionals",
  reap: "REAP",
  attendance: "Attendance",
  calendar: "Calendar",
  insights: "Insights",
  org: "People",
  profile: "Profile",
  churches: "Churches",
  mentoring: "Mentoring",
  announcements: "Announcements",
  grievances: "Grievances",
  garden: "World",
  games: "Games",
  admin: "Admin",
};

type NavViewer = {
  signedIn: boolean;
  isStaff: boolean;
  hasReap: boolean;
  isCampusLeader: boolean;
  canAdmin: boolean;
  canAnnounce: boolean;
  canMentoring: boolean;
};

type MeForNav =
  | {
      profile: { assignments?: readonly unknown[] } | null;
      isCampusLeader?: boolean;
      isAdmin?: boolean;
      isFinanceHead?: boolean;
      isMentor?: boolean;
    }
  | null
  | undefined;

export const navViewer = (signedIn: boolean, me: MeForNav, inReapGroup = false): NavViewer => {
  const isStaff = signedIn && !!me?.profile;
  const isLeader = isStaff && (!!me?.isAdmin || !!me?.profile?.assignments?.length);
  return {
    signedIn,
    isStaff,
    hasReap: isLeader || (signedIn && inReapGroup),
    isCampusLeader: isStaff && !!me?.isCampusLeader,
    canAdmin: signedIn && !!me?.isAdmin,
    canAnnounce: isStaff && !!me?.isAdmin,
    canMentoring: isStaff && !!(me?.isAdmin || me?.isMentor),
  };
};

const REQUEST_KEYS = [
  "reimbursements",
  "eventRequests",
  "designRequests",
] as const;

export type NavGroupKey = "requests";

export const NAV_GROUP_LABELS: Record<NavGroupKey, string> = {
  requests: "Requests",
};

type NavEntry =
  | { kind: "item"; key: NavKey }
  | { kind: "group"; key: NavGroupKey; items: NavKey[] };

const isRequestKey = (key: NavKey) =>
  (REQUEST_KEYS as readonly NavKey[]).includes(key);

export const navEntries = (items: NavKey[]): NavEntry[] => {
  const requests = items.filter(isRequestKey);
  const entries: NavEntry[] = [];
  for (const key of items) {
    if (!isRequestKey(key)) entries.push({ kind: "item", key });
    else if (key === requests[0])
      entries.push({ kind: "group", key: "requests", items: requests });
  }
  return entries;
};

export const showsReimbursements = (viewer: NavViewer) =>
  viewer.isStaff && !viewer.isCampusLeader;

export const drawerItems = (viewer: NavViewer): NavKey[] => {
  if (!viewer.signedIn) return [];
  const items: NavKey[] = [];
  if (viewer.hasReap) items.push("reap");
  if (viewer.isStaff) items.push("churches", "music");
  items.push("org");
  if (showsReimbursements(viewer)) items.push(...REQUEST_KEYS);
  if (viewer.canMentoring) items.push("mentoring");
  // Staff have the Calendar as a bottom tab, so Insights moves in here.
  if (viewer.isStaff) items.push("insights");
  if (viewer.canAnnounce) items.push("announcements");
  items.push("garden", "games");
  if (viewer.canAdmin) items.push("admin");
  return items;
};

export const sidebarItems = (viewer: NavViewer, homeShown = HOME_TAB_SHOWN): NavKey[] => {
  const items: NavKey[] = homeShown ? ["home"] : [];
  if (showsReimbursements(viewer)) items.push(...REQUEST_KEYS);
  if (viewer.isStaff) items.push("attendance", "calendar");
  items.push(viewer.signedIn ? "devotionals" : "org");
  if (viewer.hasReap) items.push("reap");
  items.push("churches");
  if (viewer.isStaff) items.push("music");
  if (viewer.signedIn) items.push("org");
  items.push("grievances");
  if (viewer.canMentoring) items.push("mentoring");
  if (viewer.isStaff) items.push("insights");
  if (viewer.canAnnounce) items.push("announcements");
  // Games sits right under World (Daniel, 15 Dec). The games need no account (Daniel, 12 Dec), so signed out,
  // with no World, it stands in World's place.
  if (viewer.signedIn) items.push("garden");
  items.push("games");
  if (viewer.canAdmin) items.push("admin");
  return items;
};

export const activeNavKey = (pathname: string): NavKey | null => {
  if (pathname === "/" || pathname === "/review" || pathname === "/all") {
    return "reimbursements";
  }
  if (pathname.startsWith("/request/")) return "reimbursements";
  if (
    pathname === "/design-requests" ||
    pathname.startsWith("/design-requests/")
  ) {
    return "designRequests";
  }
  if (
    pathname === "/event-requests" ||
    pathname.startsWith("/event-requests/")
  ) {
    return "eventRequests";
  }
  if (pathname === "/home" || pathname === "/edit-home") return "home";
  if (pathname === "/attendance" || pathname.startsWith("/attendance/")) {
    return "attendance";
  }
  if (pathname === "/calendar") return "calendar";
  if (pathname === "/insights") return "insights";
  if (pathname === "/org") return "org";
  if (pathname === "/profile") return "profile";
  if (pathname === "/churches") return "churches";
  if (pathname === "/announcements" || pathname.startsWith("/announcements/")) {
    return "announcements";
  }
  if (pathname === "/mentoring") return "mentoring";
  if (pathname === "/grievances" || pathname.startsWith("/grievances/"))
    return "grievances";
  if (pathname === "/world") return "garden";
  if (pathname === "/games" || pathname.startsWith("/games/")) return "games";
  if (pathname === "/admin") return "admin";
  if (pathname === "/music" || pathname.startsWith("/music/")) {
    return "music";
  }
  if (pathname === "/reap" || pathname.startsWith("/reap/")) return "reap";
  if (pathname === "/devotionals" || pathname.startsWith("/devotionals/")) {
    return "devotionals";
  }
  return null;
};

export const roleLine = (
  profile:
    | { roles: readonly string[]; assignments?: readonly Assignment[] }
    | null
    | undefined,
  titles?: RoleTitles,
): string | null => {
  if (!profile) return null;
  const assignments = profile.assignments ?? [];
  const text =
    assignments.length > 0
      ? assignments.map((a) => formatAssignment(a, titles)).join(", ")
      : profile.roles.map((r) => roleLabel(r, titles)).join(", ");
  return text || null;
};

export const badgeText = (count: number) =>
  count > 99 ? "99+" : String(count);
