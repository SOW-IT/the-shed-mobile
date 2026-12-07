import { describe, expect, it } from "vitest";
import { FIX_TAIL_LINES, assessSize, codeFingerprint, coveringReview, isAppCode, isDeployChain, isPlainsNetcode, isRevert, nearestReview, reviewedCommits, sensitiveReasons, skipReason, tailSince } from "./coderabbitGate.mjs";

const file = (filename, changes = 10, extra = {}) => ({ filename, status: "modified", sha: `blob-${filename}`, changes, ...extra });

describe("isAppCode", () => {
  it("counts app, shared and Convex source", () => {
    expect(isAppCode("src/app/index.tsx")).toBe(true);
    expect(isAppCode("shared/calendar.ts")).toBe(true);
    expect(isAppCode("convex/events.ts")).toBe(true);
  });

  it("leaves out tests, generated code, scripts, docs and config", () => {
    for (const path of [
      "convex/events.test.ts",
      "src/components/__tests__/Button.tsx",
      "convex/_generated/api.d.ts",
      "scripts/pr-status.mjs",
      "docs/verification.md",
      "package.json",
      "app.json",
      "convex/tsconfig.json",
      ".github/workflows/ci.yml",
    ]) {
      expect(isAppCode(path), path).toBe(false);
    }
  });
});

describe("sensitiveReasons", () => {
  it("names each sensitive area by path", () => {
    expect(sensitiveReasons(file("convex/schema.ts"))).toEqual(["the Convex schema (convex/schema.ts)"]);
    expect(sensitiveReasons(file("convex/cleanup.ts"))).toEqual(["data deletion or migration (convex/cleanup.ts)"]);
    expect(sensitiveReasons(file("convex/auth.ts"))).toEqual(["auth or permissions (convex/auth.ts)"]);
    expect(sensitiveReasons(file("convex/memberRoles.ts"))).toEqual(["auth or permissions (convex/memberRoles.ts)"]);
    expect(sensitiveReasons(file("convex/eventRequestAccess.ts"))).toEqual(["auth or permissions (convex/eventRequestAccess.ts)"]);
    expect(sensitiveReasons(file("convex/push.ts"))).toEqual(["push or email notifications (convex/push.ts)"]);
    expect(sensitiveReasons(file("convex/emails.ts"))).toEqual(["push or email notifications (convex/emails.ts)"]);
  });

  it("spots a delete in a patch whatever the file is called", () => {
    const patch = "@@ -1,2 +1,3 @@\n const x = 1;\n+    await ctx.db.delete(row._id);\n";
    expect(sensitiveReasons(file("convex/teams.ts", 3, { patch }))).toEqual(["data deletion or migration (convex/teams.ts)"]);
    expect(sensitiveReasons(file("convex/teams.ts", 3, { patch: " await ctx.db.delete(id);\n" }))).toEqual([]);
  });

  it("ignores sensitive-looking tests and tooling", () => {
    expect(sensitiveReasons(file("convex/auth.test.ts"))).toEqual([]);
    expect(sensitiveReasons(file("scripts/backup-storage-files.mjs"))).toEqual([]);
    expect(sensitiveReasons(file("src/components/AccessibilityLabel.tsx"))).toEqual([]);
  });

  it("counts the release and deploy workflows and their scripts (#616, #624)", () => {
    for (const path of [
      ".github/workflows/release-version.yml",
      ".github/workflows/convex-deploy.yml",
      ".github/workflows/convex-deploy-dev.yml",
      ".github/workflows/eas-update.yml",
      ".github/workflows/eas-staging-auto.yml",
      ".github/workflows/deploy-web-dev.yml",
      "scripts/release-version.mjs",
      "scripts/deploy-web-dev.mjs",
      "scripts/eas-update-report.mjs",
      "scripts/lib/releaseVersion.mjs",
      "scripts/lib/easStagingAuto.mjs",
      ".github/scripts/pr-merged-chat.sh",
      "scripts/chat-notify.mjs",
      "scripts/lib/chatCards.mjs",
    ]) {
      expect(sensitiveReasons(file(path)), path).toEqual([`the deploy chain (${path})`]);
    }
  });

  it("leaves CI, verify and their tests out of the deploy chain", () => {
    for (const path of [".github/workflows/ci.yml", ".github/workflows/review-gate.yml", "scripts/verify.mjs", "scripts/lib/releaseVersion.test.mjs", "scripts/lib/easStagingAuto.test.mjs"]) {
      expect(sensitiveReasons(file(path)), path).toEqual([]);
    }
  });
});

describe("assessSize", () => {
  it("any change to the Plains netcode, however small, needs a review of the head", () => {
    for (const path of ["src/world/plains/usePlainsRoom.ts", "shared/plains.ts", "shared/plainsRoom.ts", "plains-server/src/index.ts"]) {
      const size = assessSize([file(path, 2)]);
      expect(size.big).toBe(true);
      expect(size.headOnly).toBe(true);
      expect(size.reasons).toEqual([`the Plains netcode (${path})`]);
    }
    expect(isPlainsNetcode("shared/plainsRoom.test.ts")).toBe(false);
    expect(isPlainsNetcode("src/world/plains/PlainsView.tsx")).toBe(false);
    expect(assessSize([file("src/world/plains/PlainsView.tsx", 2)]).headOnly).toBe(false);
  });

  it("a revert of any size needs a review of the head", () => {
    const size = assessSize([file("src/app/index.tsx", 3)], null, { revert: true });
    expect(size).toEqual({ big: true, lines: 3, reasons: ["a revert"], overridden: false, headOnly: true });
    expect(assessSize([file("src/world/plains/usePlainsRoom.ts", 3)], false).headOnly).toBe(false);
  });

  it("knows a revert by GitHub's revert title or git's revert line", () => {
    expect(isRevert(['Revert "feat(plains): server-first hits (#802)"\n\nThis reverts commit cc9b1585.'])).toBe(true);
    expect(isRevert(["fix(plains): undo the guess\n\nThis reverts commit cc9b15856f0e2c1b.\n"])).toBe(true);
    expect(isRevert(["fix(plains): revert the knockback to 0.5", "docs: Reverts are verified like new code"])).toBe(false);
  });

  it("a small or tooling PR is not big", () => {
    const size = assessSize([file("src/app/index.tsx", 120), file("scripts/verify.mjs", 900), file("convex/events.test.ts", 500)]);
    expect(size).toEqual({ big: false, lines: 120, reasons: [], overridden: false, headOnly: false });
  });

  it("more than 300 lines of app or Convex code is big", () => {
    const size = assessSize([file("src/app/index.tsx", 200), file("convex/events.ts", 101)]);
    expect(size.big).toBe(true);
    expect(size.reasons).toEqual(["301 changed lines of app or Convex code (over 300)"]);
  });

  it("exactly 300 lines is not big", () => {
    expect(assessSize([file("src/app/index.tsx", 300)]).big).toBe(false);
  });

  it("a pure move counts no lines", () => {
    expect(assessSize([file("src/lib/b.ts", 0, { status: "renamed", previous_filename: "src/lib/a.ts" })]).lines).toBe(0);
  });

  it("a rename out of the Plains netcode is still a netcode change, however few lines move", () => {
    const moved = assessSize([file("docs/old/usePlainsRoom.ts", 0, { status: "renamed", previous_filename: "src/world/plains/usePlainsRoom.ts" })]);
    expect(moved.big).toBe(true);
    expect(moved.headOnly).toBe(true);
    expect(moved.reasons.join(" ")).toContain("src/world/plains/usePlainsRoom.ts");
    expect(assessSize([file("tools/plainsRoom.ts", 120, { status: "renamed", previous_filename: "shared/plainsRoom.ts" })]).lines).toBe(120);
    expect(assessSize([file("docs/old/usePlainsRoom.ts", 0, { status: "renamed", previous_filename: "src/world/plains/usePlainsRoom.ts" })], false).big).toBe(false);
  });

  it("falls back to additions plus deletions", () => {
    expect(assessSize([{ filename: "src/a.ts", status: "modified", additions: 250, deletions: 60 }]).big).toBe(true);
  });

  it("a one-line schema change is big", () => {
    expect(assessSize([file("convex/schema.ts", 1)])).toEqual({ big: true, lines: 1, reasons: ["the Convex schema (convex/schema.ts)"], overridden: false, headOnly: false });
  });

  it("--big and --not-big override the path rules", () => {
    expect(assessSize([file("scripts/verify.mjs")], true)).toMatchObject({ big: true, reasons: ["--big"], overridden: true });
    expect(assessSize([file("convex/schema.ts")], false)).toMatchObject({ big: false, reasons: ["--not-big", "the Convex schema (convex/schema.ts)"], overridden: true });
  });
});

describe("coveringReview", () => {
  const reviewed = [file("convex/events.ts", 400), file("README.md")];

  it("a review of the head covers it", () => {
    expect(coveringReview({ head: "h", headFiles: reviewed, reviewed: [{ sha: "h", files: null }] })).toEqual({ commit: "h", how: "reviewed head" });
  });

  it("a clean merge of main keeps the review: the PR's app and Convex changes are the same", () => {
    expect(coveringReview({ head: "merge", headFiles: reviewed, reviewed: [{ sha: "r", files: reviewed }] })).toEqual({
      commit: "r",
      how: "same app and Convex changes",
    });
  });

  it("a later change to docs, tests or scripts alone keeps the review", () => {
    const headFiles = [...reviewed.map((f) => (f.filename === "README.md" ? { ...f, sha: "new" } : f)), file("convex/events.test.ts"), file("scripts/x.mjs")];
    expect(coveringReview({ head: "h", headFiles, reviewed: [{ sha: "r", files: reviewed }] })?.commit).toBe("r");
  });

  it("a merge of main that changes one of the PR's files needs a new review", () => {
    const headFiles = [{ ...reviewed[0], sha: "merged-blob" }, reviewed[1]];
    expect(coveringReview({ head: "merge", headFiles, reviewed: [{ sha: "r", files: reviewed }] })).toBeNull();
  });

  it("a big new app file needs a new review", () => {
    expect(coveringReview({ head: "h", headFiles: [...reviewed, file("src/app/new.tsx", FIX_TAIL_LINES + 1)], reviewed: [{ sha: "r", files: reviewed }] })).toBeNull();
  });

  it("a small push of review fixes keeps the review", () => {
    const then = [{ ...reviewed[0], sha: "then", patch: "@@ -1,2 +1,2 @@\n-old\n+new\n context" }, reviewed[1]];
    const headFiles = [{ ...reviewed[0], sha: "now", patch: "@@ -1,3 +1,3 @@\n-old\n+new\n context\n-slow\n+fast" }, file("src/app/new.tsx", 5)];
    expect(coveringReview({ head: "h", headFiles, reviewed: [{ sha: "r", files: then }] })).toEqual({ commit: "r", how: "small change since", lines: 7 });
  });

  it("review fixes over the limit need a new review", () => {
    const lines = (sign, n) => Array.from({ length: n }, (_, i) => `${sign}line ${i}`).join("\n");
    const then = [{ ...reviewed[0], sha: "then", patch: lines("+", 10) }];
    const at = (n) => [{ ...reviewed[0], sha: "now", patch: `${lines("+", 10)}\n${lines("+fix ", n)}` }];
    expect(coveringReview({ head: "h", headFiles: at(FIX_TAIL_LINES), reviewed: [{ sha: "r", files: then }] })?.how).toBe("small change since");
    expect(coveringReview({ head: "h", headFiles: at(FIX_TAIL_LINES + 1), reviewed: [{ sha: "r", files: then }] })).toBeNull();
  });

  it("any change after the review to a sensitive file needs a new review", () => {
    const workflow = (sha, patch) => ({ filename: ".github/workflows/eas-update-legacy.yml", status: "modified", sha, changes: 80, patch });
    expect(coveringReview({ head: "h", headFiles: [workflow("now", "+a\n+b")], reviewed: [{ sha: "r", files: [workflow("then", "+a")] }] })).toBeNull();
    const schema = (sha, patch) => ({ filename: "convex/schema.ts", status: "modified", sha, changes: 4, patch });
    expect(coveringReview({ head: "h", headFiles: [schema("now", "+a\n+b")], reviewed: [{ sha: "r", files: [schema("then", "+a")] }] })).toBeNull();
  });

  it("an older review can cover the head when a later one doesn't", () => {
    const changed = [{ ...reviewed[0], sha: "other" }];
    const result = coveringReview({
      head: "h",
      headFiles: reviewed,
      reviewed: [
        { sha: "newer", files: changed },
        { sha: "gone", files: null },
        { sha: "older", files: reviewed },
      ],
    });
    expect(result).toEqual({ commit: "older", how: "same app and Convex changes" });
  });

  it("no reviews means not covered", () => {
    expect(coveringReview({ head: "h", headFiles: reviewed, reviewed: [] })).toBeNull();
  });
});

describe("tailSince", () => {
  const app = (name, sha, patch, changes = 10) => ({ filename: name, status: "modified", sha, changes, patch });

  it("counts the diff lines that differ, in app, Convex and deploy-chain files only", () => {
    const reviewedFiles = [app("src/a.ts", "1", "@@ -1 +1 @@\n-x\n+y"), app("src/same.ts", "s", "+same"), app("scripts/x.mjs", "1", "+a"), app("src/gone.ts", "g", "+one\n+two")];
    const headFiles = [app("src/a.ts", "2", "@@ -5 +5 @@\n-x\n+z"), app("src/same.ts", "s", "+same"), app("scripts/x.mjs", "2", "+b"), app("convex/new.ts", "n", "+n")];
    expect(tailSince({ headFiles, reviewedFiles })).toEqual({ lines: 5, files: ["convex/new.ts", "src/a.ts", "src/gone.ts"], sensitive: [] });
  });

  it("a repeated line counts each time", () => {
    expect(tailSince({ headFiles: [app("src/a.ts", "2", "+}\n+}\n+}")], reviewedFiles: [app("src/a.ts", "1", "+}")] }).lines).toBe(2);
  });

  it("counts the whole file when GitHub leaves its patch out", () => {
    expect(tailSince({ headFiles: [app("src/a.ts", "2", undefined, 900)], reviewedFiles: [app("src/a.ts", "1", "+x", 880)] }).lines).toBe(900);
    expect(tailSince({ headFiles: [], reviewedFiles: [app("src/a.ts", "1", undefined, 0)] }).lines).toBe(1);
  });

  it("names the sensitive areas of the files that changed", () => {
    const headFiles = [app("convex/schema.ts", "2", "+a\n+b"), app("convex/world.ts", "w", "+ctx.db.delete(id)")];
    const reviewedFiles = [app("convex/schema.ts", "1", "+a"), app("convex/world.ts", "w", "+ctx.db.delete(id)")];
    expect(tailSince({ headFiles, reviewedFiles })).toEqual({ lines: 1, files: ["convex/schema.ts"], sensitive: ["the Convex schema (convex/schema.ts)"] });
  });
});

describe("tailSince, after review", () => {
  const at = (name, sha, patch, more = {}) => ({ filename: name, status: "modified", sha, changes: 10, patch, ...more });

  it("counts two swapped lines, which the same lines in another order are", () => {
    const tail = tailSince({ headFiles: [at("convex/auth.ts", "2", "+mutate()\n+check()")], reviewedFiles: [at("convex/auth.ts", "1", "+check()\n+mutate()")] });
    expect(tail).toEqual({ lines: 2, files: ["convex/auth.ts"], sensitive: ["auth or permissions (convex/auth.ts)"] });
  });

  it("counts a changed blob at least once, so a sensitive file never slips through on the same diff lines", () => {
    const tail = tailSince({ headFiles: [at("convex/schema.ts", "merged", "@@ -9 +9 @@\n+a")], reviewedFiles: [at("convex/schema.ts", "1", "@@ -1 +1 @@\n+a")] });
    expect(tail).toEqual({ lines: 1, files: ["convex/schema.ts"], sensitive: ["the Convex schema (convex/schema.ts)"] });
    expect(tailSince({ headFiles: [at("convex/schema.ts", "1", "+a")], reviewedFiles: [at("convex/schema.ts", "1", "+a")] }).lines).toBe(0);
  });

  it("counts lines without order when the patches are too long to line up", () => {
    const lines = (prefix, n) => Array.from({ length: n }, (_, i) => `+${prefix}${i}`).join("\n");
    const tail = tailSince({ headFiles: [at("src/a.ts", "2", `${lines("x", 2100)}\n+new`)], reviewedFiles: [at("src/a.ts", "1", lines("x", 2100))] });
    expect(tail.lines).toBe(1);
  });

  it("follows a file renamed out of the code under review", () => {
    const moved = at("tools/auth.ts", "same", undefined, { status: "renamed", previous_filename: "src/auth.ts", changes: 0 });
    expect(tailSince({ headFiles: [moved], reviewedFiles: [] })).toEqual({ lines: 1, files: ["tools/auth.ts"], sensitive: ["auth or permissions (src/auth.ts)"] });
    const outside = at("tools/b.mjs", "same", undefined, { status: "renamed", previous_filename: "scripts/b.mjs", changes: 0 });
    expect(tailSince({ headFiles: [outside], reviewedFiles: [] }).lines).toBe(0);
  });

  it("keeps a file sensitive when the fix takes out what made it so", () => {
    const tail = tailSince({ headFiles: [at("convex/world.ts", "2", "+await archive(id)")], reviewedFiles: [at("convex/world.ts", "1", "+await ctx.db.delete(id)")] });
    expect(tail.sensitive).toEqual(["data deletion or migration (convex/world.ts)"]);
    expect(coveringReview({ head: "h", headFiles: [at("convex/world.ts", "2", "+await archive(id)")], reviewed: [{ sha: "r", files: [at("convex/world.ts", "1", "+await ctx.db.delete(id)")] }] })).toBeNull();
  });
});

describe("coveringReview, over several reviews", () => {
  const app = (sha, patch) => ({ filename: "src/a.ts", status: "modified", sha, changes: 10, patch });
  const schema = (sha, patch) => ({ filename: "convex/schema.ts", status: "modified", sha, changes: 4, patch });

  it("takes an older review that qualifies when the nearest one differs in a sensitive file", () => {
    const headFiles = [app("a2", "+a\n+b\n+c\n+d\n+e"), schema("s2", "+x\n+y")];
    const reviewed = [
      { sha: "newer", files: [app("a2", "+a\n+b\n+c\n+d\n+e"), schema("s1", "+x")] },
      { sha: "older", files: [app("a1", "+a"), schema("s2", "+x\n+y")] },
    ];
    expect(nearestReview({ headFiles, reviewed })?.commit).toBe("newer");
    expect(coveringReview({ head: "h", headFiles, reviewed })).toEqual({ commit: "older", how: "small change since", lines: 4 });
  });
});

describe("nearestReview", () => {
  const at = (sha, patch) => ({ sha, files: [{ filename: "src/a.ts", status: "modified", sha, changes: 10, patch }] });

  it("picks the reviewed commit the head has moved least from", () => {
    const headFiles = at("h", "+a\n+b\n+c").files;
    expect(nearestReview({ headFiles, reviewed: [at("far", "+z"), { sha: "gone", files: null }, at("near", "+a\n+b")] })).toEqual({
      commit: "near",
      tail: { lines: 1, files: ["src/a.ts"], sensitive: [] },
    });
  });

  it("is null when nothing reviewed can be compared", () => {
    expect(nearestReview({ headFiles: [], reviewed: [{ sha: "gone", files: null }] })).toBeNull();
    expect(nearestReview({ headFiles: [], reviewed: [] })).toBeNull();
  });
});

describe("codeFingerprint", () => {
  it("ignores file order and non-code files", () => {
    const a = [file("src/a.ts"), file("convex/b.ts"), file("docs/x.md")];
    const b = [file("convex/b.ts"), file("src/a.ts")];
    expect(codeFingerprint(a)).toBe(codeFingerprint(b));
  });

  it("compares every file when there is no app or Convex code", () => {
    expect(codeFingerprint([file("scripts/a.mjs")])).not.toBe(codeFingerprint([{ ...file("scripts/a.mjs"), sha: "changed" }]));
  });

  it("tracks a file moved out of app code", () => {
    expect(codeFingerprint([file("docs/a.ts", 0, { status: "renamed", previous_filename: "src/a.ts" })])).toContain("src/a.ts -> docs/a.ts");
  });
});

describe("skipReason", () => {
  it("gives the reason after the notice, or a plain one when there is none", () => {
    expect(skipReason("Review skipped: Auto reviews are disabled on this repository.")).toBe("Auto reviews are disabled on this repository.");
    expect(skipReason("Review skipped")).toBe("review skipped");
    expect(skipReason("Review skipped:   ")).toBe("review skipped");
  });
});

describe("reviewedCommits", () => {
  const sha = (c) => c.repeat(40);
  const summary = (text, head) => ({ text, body: `${text} Reviewing files that changed from the base of the PR and between ${sha("a")} and ${head}.` });

  it("counts submitted reviews, newest first, then summaries that found nothing to add", () => {
    expect(
      reviewedCommits({
        reviews: [
          { commit: sha("1"), at: "2026-11-24T01:00:00Z" },
          { commit: sha("2"), at: "2026-11-24T02:00:00Z" },
          { commit: null, at: "2026-11-24T03:00:00Z" },
        ],
        comments: [summary("No actionable comments were generated in the recent review.", sha("3"))],
      })
    ).toEqual([sha("2"), sha("1"), sha("3")]);
  });

  it("leaves out a range named while a review runs, or in a rate-limit or skip notice", () => {
    expect(
      reviewedCommits({
        reviews: [],
        comments: [
          summary("Review in progress.", sha("4")),
          summary("Rate limited by coderabbit.ai. No actionable comments were generated in the recent review.", sha("5")),
          summary("Review skipped: draft. No actionable comments were generated in the recent review.", sha("6")),
        ],
      })
    ).toEqual([]);
  });
});

describe("isDeployChain and the fingerprint", () => {
  it("a later edit to a deploy file changes the fingerprint even with app code in the PR", () => {
    const reviewed = [file("src/app/index.tsx", 5), file(".github/workflows/convex-deploy.yml", 20, { sha: "workflow-v1" })];
    const head = [file("src/app/index.tsx", 5), file(".github/workflows/convex-deploy.yml", 24, { sha: "workflow-v2" })];
    expect(isDeployChain(".github/workflows/convex-deploy.yml")).toBe(true);
    expect(codeFingerprint(head)).not.toBe(codeFingerprint(reviewed));
  });

  it("a later edit to a file outside the app and deploy chain keeps the fingerprint", () => {
    const reviewed = [file("src/app/index.tsx", 5), file("docs/verification.md", 2, { sha: "doc-v1" })];
    const head = [file("src/app/index.tsx", 5), file("docs/verification.md", 9, { sha: "doc-v2" })];
    expect(codeFingerprint(head)).toBe(codeFingerprint(reviewed));
  });
});
