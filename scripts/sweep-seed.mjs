#!/usr/bin/env node
// Puts a throwaway local backend into the state the web sweep and verify's
// checks expect, whatever was in it: it empties every table, loads the rows
// that are plain data in one import (scripts/lib/sweepSeedData.mjs), then
// makes what needs the app's rules through the app's own mutations. Run it
// twice and the second run leaves what the first did. Times hang off one
// instant (SWEEP_NOW, else the top of the next hour), so a rerun within the
// hour gives the same dates.
//
// It refuses any backend that isn't on this machine (scripts/lib/seedTarget.mjs).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ConvexHttpClient } from "convex/browser";
import { seedTarget } from "./lib/seedTarget.mjs";
import { seedInstant } from "./lib/stableFrames.mjs";
import {
  bulkRows,
  DEVOTIONAL_DAYS,
  DEVOTIONAL_GROUP,
  devotionalGroupRows,
  DUPLICATE_MEMBERS,
  DUPLICATE_STAFF,
  staffYearAt,
  SWEEP_PEOPLE,
  sydneyDay,
  UNSW,
  chatHistoryRows,
} from "./lib/sweepSeedData.mjs";

const ENV_FILE = process.env.CONVEX_ENV_FILE ?? null;
const target = seedTarget({
  env: process.env,
  envFile: ENV_FILE === null ? null : readFileSync(ENV_FILE, "utf8"),
  envLocal: existsSync(".env.local") ? readFileSync(".env.local", "utf8") : null,
  dotEnv: existsSync(".env") ? readFileSync(".env", "utf8") : null,
});
if (!target.local) {
  console.error(`The seed empties the backend it runs against, so it only runs against a local one. Refusing: ${target.why}.`);
  process.exit(2);
}

const convex = (args, stdout = "ignore", timeout = undefined) =>
  execFileSync("npx", ["convex", ...args, ...(ENV_FILE === null ? [] : ["--env-file", ENV_FILE])], {
    encoding: "utf8",
    stdio: ["ignore", stdout, "inherit"],
    timeout,
    killSignal: "SIGKILL",
  });

// An import of this seed takes a few seconds (about 40 s with the backend
// start on a GitHub runner). One that hangs is stopped after this long and
// tried once more, so a stall costs minutes and not the job's whole limit.
const IMPORT_LIMIT_MS = 120_000;

// A backend named by URL and admin key (verify's) is called from this process: `convex run` starts the CLI
// afresh for each of the seed's forty-odd calls, about a second each. The CI sweep's anonymous one has no key here.
const run = async (fn, args, identity) => {
  if (target.url && target.adminKey) {
    const client = new ConvexHttpClient(target.url, { logger: false });
    client.setAdminAuth(target.adminKey, identity ? { email: identity, subject: identity, issuer: "sweep" } : undefined);
    return await client.function(fn, undefined, args);
  }
  const out = convex(
    ["run", fn, JSON.stringify(args), ...(identity ? ["--identity", JSON.stringify({ email: identity, subject: identity, issuer: "sweep" })] : [])],
    "pipe"
  ).trim();
  try {
    return JSON.parse(out);
  } catch {
    return out;
  }
};

/** Loads `{ table: rows }` in one `convex import`, as a ZIP of one folder per table. `mode` is --replace-all (empty everything else too) or --replace (these tables only). */
const importTables = (tables, mode) => {
  const dir = mkdtempSync(join(tmpdir(), "sweep-seed-"));
  try {
    for (const [table, rows] of Object.entries(tables)) {
      mkdirSync(join(dir, "tables", table), { recursive: true });
      writeFileSync(join(dir, "tables", table, "documents.jsonl"), rows.map((row) => JSON.stringify(row)).join("\n"));
    }
    execFileSync("zip", ["-qr", join(dir, "seed.zip"), "."], { cwd: join(dir, "tables"), stdio: ["ignore", "ignore", "inherit"] });
    // --replace and --replace-all land the same rows however often they run, so a second try is safe.
    for (let attempt = 1; ; attempt++) {
      try {
        convex(["import", mode, "--yes", join(dir, "seed.zip")], "ignore", IMPORT_LIMIT_MS);
        break;
      } catch (error) {
        const why = error.code === "ETIMEDOUT" || error.signal === "SIGKILL" ? `took over ${IMPORT_LIMIT_MS / 1000} s` : `failed (${error.status ?? error.signal})`;
        if (attempt === 2) throw new Error(`sweep seed: convex import ${mode} ${why} twice; giving up`, { cause: error });
        console.error(`sweep seed: convex import ${mode} ${why}; trying once more`);
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

const now = Number(process.env.SWEEP_NOW) || seedInstant(Date.now());
// The app reads the staff year off the real clock.
const year = staffYearAt(Date.now());
const { admin, staff, leader, finance } = SWEEP_PEOPLE;
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

// Verify seeds a branch's base with this script too, and a base can be older
// than a table: load only what the tree being seeded has.
const schema = readFileSync("convex/schema.ts", "utf8");
const hasTable = (table) => new RegExp(`^\\s*${table}: defineTable\\(`, "m").test(schema);
importTables(bulkRows({ now, year, hasTable, versionedBoards: schema.includes("by_game_and_version_and_score"), classRanks: schema.includes("classRanks:") }), "--replace-all");

await run("admin:seed", { adminEmail: admin });
await run("admin:upsertDepartment", { year, name: "Marketing", division: "Engagement", headEmail: staff }, admin);
await run("admin:setStaffProfile", { year, email: staff, roles: ["Head of Department"], department: "Marketing" }, admin);
await run("admin:upsertDepartment", { year, name: "Finance", division: "Governance", headEmail: finance }, admin);
await run("admin:setStaffProfile", { year, email: finance, roles: ["Head of Department"], department: "Finance" }, admin);
await run("admin:setBudgetManager", { year, email: finance }, admin);
await run("admin:upsertUniversity", { year, name: UNSW }, admin);
await run("admin:setStaffProfile", { year, email: leader, roles: ["Student Leader"], university: UNSW }, admin);
// Two of the forty are campus leaders, so Possible duplicates has staff to
// match members against (it only suggests for people with a role).
for (const { email } of DUPLICATE_STAFF) {
  await run("admin:setStaffProfile", { year, email, roles: ["Student Leader"], university: UNSW }, admin);
}

// The event is on for the whole of a verify run, and checks run against the
// real clock: ending an hour after `now` (the top of the next hour) ended it
// before a full run's after-phase checks, and the roll call hid "Add guest".
const eventId = await run(
  "events:create",
  { name: "Sweep weekly", dateStart: now - HOUR, dateEnd: now + 6 * HOUR, subgroups: [UNSW] },
  leader
);
const memberId = await run("attendanceMembers:create", { name: "Sweep Member", metadata: { Campus: UNSW } }, leader);
await run("attendance:signIn", { eventId, memberId }, leader);
// Possible duplicates: members who match someone on staff, and members who
// match each other. The pairs are worked out by a nightly job, run here.
for (const { name, campus } of DUPLICATE_MEMBERS) {
  await run("attendanceMembers:create", { name, ...(campus ? { metadata: { Campus: campus } } : {}) }, leader);
}
await run("memberPairSuggestions:rebuild", {});
await run("requests:submit", { description: "Sweep reimbursement", amount: 42 }, staff);
const checkInToken = await run("checkIn:enable", { eventId }, leader);
// The calendar shows deadlines and an entry running over several days.
// The week view only draws the week it's on, so there are two deadlines, three
// hours before `now` and a day after it: screens opened within a day of the
// seed always have one in the week they show, even when the seed is late on a
// Sunday and the screens open on the Monday. The later one alone fell in next
// week whenever the seed was on a Sunday, so the tap-target audit only met its
// block on the other six days. Three hours back keeps the earlier one clear of
// "Sweep weekly", so neither is squeezed into half a day's column.
for (const [name, at] of [["Sweep deadline", now + DAY], ["Sweep deadline today", now - 3 * HOUR]]) {
  await run("calendar:addEntry", { name, dateStart: at, dateEnd: at, due: "time" }, staff);
}
await run("calendar:addEntry", { name: "Sweep camp", dateStart: now, dateEnd: now + 2 * DAY }, staff);

// A saved devotional for the editor's screenshots, and an empty day beside it.
// Days in the past, so the device's time zone can't make either one "future".
const devotionalDate = sydneyDay(now, DEVOTIONAL_DAYS.single);
const devotionalEmptyDate = sydneyDay(now, DEVOTIONAL_DAYS.empty);
await run(
  "devotionals:save",
  { date: devotionalDate, passage: "John 15:1-17", notes: "Remain in the vine.", prayerPoints: "For the campus teams.", base: null },
  admin
);

// A devotional group. The app makes it, which gives it its id; its members
// are then loaded as having joined on its first day (joining through the app
// dates them today, and the group's calendar would show nobody but the owner
// on the days before). The two invitations go through the app, so each
// invited person gets the notification too.
let devotionalGroupId;
if (hasTable("devotionalGroups")) {
  ({ groupId: devotionalGroupId } = await run(
    "devotionalGroups:create",
    {
      name: DEVOTIONAL_GROUP.name,
      startDate: sydneyDay(now, DEVOTIONAL_GROUP.daysBack),
      endDate: sydneyDay(now, -DEVOTIONAL_GROUP.daysAhead),
      sharingLevel: DEVOTIONAL_GROUP.sharingLevel,
    },
    admin
  ));
  importTables(devotionalGroupRows(now, devotionalGroupId), "--replace");
  for (const email of DEVOTIONAL_GROUP.invited) await run("devotionalGroups:invite", { groupId: devotionalGroupId, email }, admin);
}

let studyId;
if (hasTable("studies")) {
  studyId = await run("studies:create", { title: "Sweep John 15" }, admin);
  const tagId = await run("studies:saveTag", { name: "Sweep Gospels" }, admin);
  await run(
    "studies:save",
    {
      studyId,
      title: "Sweep John 15",
      summary: "Two weeks on the vine and the branches.",
      tagIds: [tagId],
      baseRevision: 1,
      parts: [
        {
          id: "part-1",
          title: "Remaining",
          files: [],
          blocks: [
            { id: "b1", type: "heading", text: "Read together" },
            { id: "b2", type: "passage", reference: "John 15:1-17" },
            { id: "b3", type: "text", text: "Jesus says this on the night before he dies." },
            { id: "b4", type: "question", text: "What does it mean to remain in the vine?" },
            { id: "b5", type: "question", text: "Where do you find that hard?" },
          ],
        },
        { id: "part-2", title: "", files: [], blocks: [{ id: "b6", type: "question", text: "What fruit have you seen this week?" }] },
      ],
    },
    admin
  );
  await run("studies:setStatus", { studyId, status: "published" }, admin);
}

let reapGroupId;
if (hasTable("reapGroups")) {
  reapGroupId = await run("reapGroups:start", { name: "Sweep REAP", campus: UNSW, studyId }, admin);
}

// A week of the World's chat, for the log's older pages. Its lines need a
// real room and member, so someone comes into the World and goes; the lines
// then replace the ones their visit wrote.
if (hasTable("worldChat")) {
  const visitor = "sweep.person0@sow.org.au";
  const { roomId, memberId } = await run("world:join", {}, visitor);
  await run("world:leave", {}, visitor);
  importTables(chatHistoryRows(now, { roomId, memberId }), "--replace");
}

// A minimum store build in force on iOS (build 65, with the App Store live on
// its version), for verify's update-blocker check: a dev app asking as build
// 64 (`?storeBuild=64`) gets the blocker. Apps that send no build, as every
// other check's does, are unaffected.
if (schema.includes("minimumBuild:")) {
  await run("appInstalls:recordStoreVersion", { platform: "ios", version: "2.14.90" });
  await run("appInstalls:setUpdatePolicy", { platform: "ios", minimumBuild: 65 });
}

const seeded = {
  year,
  eventId,
  memberId,
  checkInToken,
  devotionalDate,
  devotionalEmptyDate,
  devotionalMultiDate: sydneyDay(now, DEVOTIONAL_DAYS.multi),
  ...(devotionalGroupId ? { devotionalGroupId } : {}),
  ...(studyId ? { studyId } : {}),
  ...(reapGroupId ? { reapGroupId } : {}),
  people: SWEEP_PEOPLE,
};
writeFileSync(process.env.SWEEP_SEED_OUT ?? "sweep-seed.json", JSON.stringify(seeded, null, 2));
console.log(JSON.stringify(seeded));
