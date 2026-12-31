import { describe, expect, test } from "vitest";
import {
  activeNavKey,
  badgeText,
  drawerItems,
  NAV_HREFS,
  NAV_LABELS,
  navEntries,
  navViewer,
  roleLine,
  showsReimbursements,
  type NavKey,
  sidebarItems,
} from "./navMenu";

const staffProfile = { roles: ["Staff"], assignments: [{ role: "Staff" }] };

const signedOut = navViewer(false, undefined);
const guest = navViewer(true, { profile: null });
const staff = navViewer(true, { profile: staffProfile });
const campusLeader = navViewer(true, {
  profile: staffProfile,
  isCampusLeader: true,
});
const admin = navViewer(true, { profile: staffProfile, isAdmin: true });
const financeHead = navViewer(true, {
  profile: staffProfile,
  isFinanceHead: true,
});
const mentor = navViewer(true, { profile: staffProfile, isMentor: true });
const campusLeaderAdmin = navViewer(true, {
  profile: staffProfile,
  isCampusLeader: true,
  isAdmin: true,
});

describe("navViewer", () => {
  test("signed out is never staff, a campus leader or an admin", () => {
    expect(signedOut).toEqual({
      signedIn: false,
      isStaff: false,
      hasReap: false,
      isCampusLeader: false,
      canAdmin: false,
      canAnnounce: false,
      canMentoring: false,
    });
    expect(
      navViewer(false, {
        profile: staffProfile,
        isCampusLeader: true,
        isAdmin: true,
      }),
    ).toEqual(signedOut);
  });

  test("a guest is signed in but not staff", () => {
    expect(guest).toEqual({
      signedIn: true,
      isStaff: false,
      hasReap: false,
      isCampusLeader: false,
      canAdmin: false,
      canAnnounce: false,
      canMentoring: false,
    });
  });

  test("staff still loading their profile are not treated as staff yet", () => {
    expect(navViewer(true, undefined).isStaff).toBe(false);
    expect(navViewer(true, null).isStaff).toBe(false);
  });

  test("only admins can open Admin; the Finance Head's settings live in Reimbursements", () => {
    expect(admin.canAdmin).toBe(true);
    expect(financeHead.canAdmin).toBe(false);
    expect(staff.canAdmin).toBe(false);
  });

  test("only admins send announcements, not the Finance Head", () => {
    expect(admin.canAnnounce).toBe(true);
    expect(financeHead.canAnnounce).toBe(false);
    expect(staff.canAnnounce).toBe(false);
    expect(navViewer(true, { profile: null, isAdmin: true }).canAnnounce).toBe(
      false,
    );
  });

  test("admins and this year's mentors open Mentoring; staff and guests don't", () => {
    expect(admin.canMentoring).toBe(true);
    expect(mentor.canMentoring).toBe(true);
    expect(staff.canMentoring).toBe(false);
    expect(financeHead.canMentoring).toBe(false);
    expect(
      navViewer(true, { profile: null, isMentor: true }).canMentoring,
    ).toBe(false);
  });

  test("the campus-leader flag only counts for staff", () => {
    expect(campusLeader.isCampusLeader).toBe(true);
    expect(
      navViewer(true, { profile: null, isCampusLeader: true }).isCampusLeader,
    ).toBe(false);
  });
});

describe("showsReimbursements", () => {
  test("is staff only, minus campus leaders (the old Requests tab rule)", () => {
    expect(showsReimbursements(staff)).toBe(true);
    expect(showsReimbursements(admin)).toBe(true);
    expect(showsReimbursements(campusLeader)).toBe(false);
    expect(showsReimbursements(guest)).toBe(false);
    expect(showsReimbursements(signedOut)).toBe(false);
  });
});

describe("who sees which pages", () => {
  const REQUESTS: NavKey[] = ["reimbursements", "eventRequests", "designRequests"];
  const PUBLIC: NavKey[] = ["org", "churches", "grievances"];
  const STAFF_PAGES: NavKey[] = ["garden", "devotionals", "music", "attendance", "calendar", "insights"];
  const ADMIN_PAGES: NavKey[] = ["mentoring", "announcements", "admin"];

  test.each([
    [
      "signed-out people",
      signedOut,
      PUBLIC,
      [...STAFF_PAGES, ...REQUESTS, ...ADMIN_PAGES, "profile"],
    ],
    [
      "guests",
      guest,
      [...PUBLIC, "garden", "devotionals"],
      ["music", "attendance", "calendar", "insights", ...REQUESTS, ...ADMIN_PAGES],
    ],
    ["staff", staff, [...PUBLIC, ...STAFF_PAGES, ...REQUESTS], ADMIN_PAGES],
    ["the Finance Head", financeHead, [...STAFF_PAGES, ...REQUESTS], ADMIN_PAGES],
    [
      "mentors",
      mentor,
      [...STAFF_PAGES, ...REQUESTS, "mentoring"],
      ["announcements", "admin"],
    ],
    ["admins", admin, [...STAFF_PAGES, ...REQUESTS, ...ADMIN_PAGES], []],
    ["campus leaders", campusLeader, STAFF_PAGES, [...REQUESTS, ...ADMIN_PAGES]],
    [
      "campus leaders who are admins",
      campusLeaderAdmin,
      [...STAFF_PAGES, ...ADMIN_PAGES],
      REQUESTS,
    ],
  ] as const)("%s", (_, viewer, shows, hides) => {
    const pages = new Set([
      ...drawerItems(viewer),
      ...sidebarItems(viewer),
    ]);
    expect(shows.filter((key) => !pages.has(key))).toEqual([]);
    expect(hides.filter((key) => pages.has(key))).toEqual([]);
  });

  test("the drawer holds only what the bottom tabs and sidebar leave out", () => {
    expect(drawerItems(signedOut)).toEqual([]);
    expect(drawerItems(guest)).toEqual(["org", "garden", "games"]);
    expect(drawerItems(financeHead)).toEqual(drawerItems(staff));
    for (const viewer of [staff, campusLeader, admin]) {
      const drawer = drawerItems(viewer);
      expect(drawer).toEqual(
        expect.arrayContaining(["garden", "org", "music", "churches", "insights"]),
      );
      expect(
        drawer.filter((key) =>
          ["home", "attendance", "calendar", "devotionals", "grievances", "profile"].includes(key),
        ),
      ).toEqual([]);
    }
  });
});

describe("Devotionals and People", () => {
  test("signed in, Devotionals takes People's place in the tabs and sidebar, and People moves to the drawer", () => {
    for (const viewer of [guest, staff, admin, campusLeader]) {
      expect(drawerItems(viewer)).toContain("org");
      expect(drawerItems(viewer)).not.toContain("devotionals");
      const sidebar = sidebarItems(viewer);
      expect(sidebar.indexOf("devotionals")).toBeLessThan(sidebar.indexOf("org"));
      const next = viewer.hasReap ? ["reap", "churches"] : ["churches"];
      expect(sidebar.slice(sidebar.indexOf("devotionals") + 1).slice(0, next.length)).toEqual(next);
      expect(drawerItems(viewer).includes("reap")).toBe(viewer.hasReap);
    }
    const noRole = { profile: { assignments: [] } };
    expect(drawerItems(navViewer(true, noRole))).not.toContain("reap");
    expect(drawerItems(navViewer(true, { ...noRole, isAdmin: true }))).toContain("reap");
  });

  test("only staff see REAP in the menus, not campus leaders or guests", () => {
    for (const viewer of [staff, admin, financeHead, mentor]) {
      expect(drawerItems(viewer)).toContain("reap");
      expect(sidebarItems(viewer)).toContain("reap");
    }
    for (const viewer of [signedOut, guest, campusLeader]) {
      expect(drawerItems(viewer)).not.toContain("reap");
      expect(sidebarItems(viewer)).not.toContain("reap");
    }
  });

  test("signed out, People stays where it was, since there's no drawer and no Devotionals", () => {
    expect(sidebarItems(signedOut, true)).toEqual(["home", "org", "churches", "grievances", "games"]);
  });

  test("the org chart is called People", () => {
    expect(NAV_LABELS.org).toBe("People");
  });
});

describe("Home", () => {
  test("hidden, it's in no menu, so signed out the sidebar starts at People", () => {
    for (const viewer of [signedOut, guest, staff, admin, campusLeader]) {
      expect(sidebarItems(viewer, false)).not.toContain("home");
      expect(drawerItems(viewer)).not.toContain("home");
      expect(sidebarItems(viewer, false)).toEqual(sidebarItems(viewer, true).slice(1));
    }
    expect(sidebarItems(signedOut, false)[0]).toBe("org");
  });

  test("shown, it comes first in the sidebar for everyone", () => {
    for (const viewer of [signedOut, guest, staff, admin, campusLeader]) {
      expect(sidebarItems(viewer, true)[0]).toBe("home");
    }
  });
});

describe("Insights in the menus", () => {
  test("sits at the bottom for everyone who has it there, with only Announcements, World, Games and Admin below", () => {
    const viewers = [
      guest,
      staff,
      campusLeader,
      admin,
      financeHead,
      mentor,
      campusLeaderAdmin,
    ];
    for (const items of viewers.flatMap((viewer) => [
      drawerItems(viewer),
      sidebarItems(viewer),
    ])) {
      if (!items.includes("insights")) continue;
      const below = items.slice(items.indexOf("insights") + 1);
      expect(
        below.filter(
          (key) => key !== "announcements" && key !== "garden" && key !== "games" && key !== "admin",
        ),
      ).toEqual([]);
      if (items.includes("announcements")) {
        expect(below[0]).toBe("announcements");
        expect(below[1]).toBe("garden");
      } else expect(below[0]).toBe("garden");
    }
  });
});

describe("navEntries", () => {
  test("folds the three request pages into one Requests group where the first sat", () => {
    expect(navEntries(drawerItems(admin))).toEqual([
      { kind: "item", key: "reap" },
      { kind: "item", key: "churches" },
      { kind: "item", key: "music" },
      { kind: "item", key: "org" },
      {
        kind: "group",
        key: "requests",
        items: ["reimbursements", "eventRequests", "designRequests"],
      },
      { kind: "item", key: "mentoring" },
      { kind: "item", key: "insights" },
      { kind: "item", key: "announcements" },
      { kind: "item", key: "garden" },
      { kind: "item", key: "games" },
      { kind: "item", key: "admin" },
    ]);
    expect(navEntries(sidebarItems(staff, true)).slice(0, 3)).toEqual([
      { kind: "item", key: "home" },
      {
        kind: "group",
        key: "requests",
        items: ["reimbursements", "eventRequests", "designRequests"],
      },
      { kind: "item", key: "attendance" },
    ]);
    const sidebar = sidebarItems(staff);
    expect(sidebar[sidebar.indexOf("churches") + 1]).toBe("music");
    expect(sidebar).not.toContain("profile");
  });

  test("no group when there are no request pages", () => {
    expect(navEntries(drawerItems(campusLeader))).toEqual([
      { kind: "item", key: "churches" },
      { kind: "item", key: "music" },
      { kind: "item", key: "org" },
      { kind: "item", key: "insights" },
      { kind: "item", key: "garden" },
      { kind: "item", key: "games" },
    ]);
  });
});

describe("activeNavKey", () => {
  test("each menu link's own route highlights it", () => {
    for (const key of Object.keys(NAV_HREFS) as (keyof typeof NAV_HREFS)[]) {
      expect(activeNavKey(NAV_HREFS[key])).toBe(key);
    }
  });

  test("screens opened from a section highlight that section", () => {
    expect(activeNavKey("/request/abc123")).toBe("reimbursements");
    expect(activeNavKey("/reap/study/abc123")).toBe("reap");
    expect(activeNavKey("/review")).toBe("reimbursements");
    expect(activeNavKey("/calendar")).toBe("calendar");
    expect(activeNavKey("/all")).toBe("reimbursements");
    expect(activeNavKey("/design-requests/abc123")).toBe("designRequests");
    expect(activeNavKey("/design-requests/new")).toBe("designRequests");
    expect(activeNavKey("/grievances/new")).toBe("grievances");
    expect(activeNavKey("/event-requests/abc123/risk")).toBe("eventRequests");
    expect(activeNavKey("/event-requests/new")).toBe("eventRequests");
    expect(activeNavKey("/attendance/member/member:abc123")).toBe("attendance");
    expect(activeNavKey("/attendance/event/abc123")).toBe("attendance");
    expect(activeNavKey("/edit-home")).toBe("home");
    expect(activeNavKey("/announcements/abc123")).toBe("announcements");
    expect(activeNavKey("/devotionals/2026-11-24")).toBe("devotionals");
  });

  test("screens outside any section highlight nothing", () => {
    expect(activeNavKey("/notifications")).toBeNull();
    expect(activeNavKey("/person/someone@sow.org.au")).toBeNull();
    expect(activeNavKey("/e2e-auth")).toBeNull();
    expect(activeNavKey("/attendancex")).toBeNull();
  });
});

describe("roleLine", () => {
  test("shows this year's assignments like the Profile page, without the year", () => {
    expect(
      roleLine({
        roles: ["Head of Department"],
        assignments: [{ role: "Head of Department", department: "Finance" }],
      }),
    ).toBe("HOD → Finance");
    expect(
      roleLine({
        roles: ["Head of Department", "Staff"],
        assignments: [
          { role: "Head of Department", department: "Finance" },
          { role: "Staff", department: "Data and IT" },
        ],
      }),
    ).toBe("HOD → Finance, Staff → Data and IT");
  });

  test("falls back to roles when there are no assignments", () => {
    expect(roleLine({ roles: ["Director"], assignments: [] })).toBe("Director");
    expect(roleLine({ roles: ["Head of Department", "Staff"] })).toBe(
      "HOD, Staff",
    );
  });

  test("is empty for guests and for staff with nothing assigned", () => {
    expect(roleLine(null)).toBeNull();
    expect(roleLine(undefined)).toBeNull();
    expect(roleLine({ roles: [], assignments: [] })).toBeNull();
  });
});

describe("badgeText", () => {
  test("caps at 99+", () => {
    expect(badgeText(1)).toBe("1");
    expect(badgeText(99)).toBe("99");
    expect(badgeText(100)).toBe("99+");
  });
});

describe("Games", () => {
  test("signed out, the sidebar offers the Games list, which needs no account, and no game of its own", () => {
    expect(sidebarItems(signedOut).filter((key) => NAV_HREFS[key].startsWith("/games"))).toEqual(["games"]);
    expect(NAV_HREFS.games).toBe("/games");
    expect(NAV_LABELS.games).toBe("Games");
  });

  test("signed in, it sits right under World in the sidebar and the drawer", () => {
    for (const viewer of [guest, staff, admin, campusLeader, financeHead, mentor, campusLeaderAdmin]) {
      for (const items of [sidebarItems(viewer), drawerItems(viewer)]) {
        expect(items.filter((key) => key === "games")).toEqual(["games"]);
        expect(items[items.indexOf("garden") + 1]).toBe("games");
      }
    }
  });

  test("the list and every game under it are Games", () => {
    for (const path of ["/games", "/games/guess", "/games/cafe", "/games/hop", "/games/leaderboard"]) {
      expect(activeNavKey(path)).toBe("games");
    }
    expect(activeNavKey("/gamesx")).toBeNull();
  });
});
