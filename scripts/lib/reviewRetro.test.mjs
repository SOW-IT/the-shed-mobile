import { describe, expect, it } from "vitest";
import { escapeCandidates, isFixTitle, NOT_CODE, prNumberOf, removedRanges, renderReport, reviewSummary } from "./reviewRetro.mjs";

describe("prNumberOf", () => {
  it("reads the squash-merge suffix", () => {
    expect(prNumberOf("fix(hop): the propeller hat sits on the head (2.14.1) (#618)")).toBe(618);
    expect(prNumberOf("chore(release): 2.14.49")).toBeNull();
    expect(prNumberOf("see (#12) for why")).toBeNull();
  });
});

describe("removedRanges", () => {
  const patch = [
    "diff --git a/src/a.ts b/src/a.ts",
    "--- a/src/a.ts",
    "+++ b/src/a.ts",
    "@@ -10,3 +10,2 @@",
    "@@ -40 +39 @@",
    "@@ -50,0 +49,4 @@",
    "diff --git a/src/new.ts b/src/new.ts",
    "--- /dev/null",
    "+++ b/src/new.ts",
    "@@ -0,0 +1,9 @@",
    "diff --git a/package.json b/package.json",
    "--- a/package.json",
    "+++ b/package.json",
    "@@ -3 +3 @@",
  ].join("\n");

  it("lists the old-side lines each hunk replaced, skipping pure additions and new files", () => {
    expect(removedRanges(patch, (path) => NOT_CODE.test(path))).toEqual([
      { path: "src/a.ts", start: 10, end: 12 },
      { path: "src/a.ts", start: 40, end: 40 },
    ]);
  });

  it("keeps skipped files when nothing is skipped", () => {
    expect(removedRanges(patch).map((r) => r.path)).toEqual(["src/a.ts", "src/a.ts", "package.json"]);
  });
});

describe("NOT_CODE", () => {
  it("covers version files, notes, generated code and media", () => {
    for (const path of ["package.json", "package-lock.json", "app.json", "CHANGELOG.md", "changelog.d/fix-x.md", "convex/_generated/api.d.ts", "assets/a.png", "x.snap"]) {
      expect(NOT_CODE.test(path), path).toBe(true);
    }
    expect(NOT_CODE.test("src/package.ts")).toBe(false);
  });
});

describe("isFixTitle", () => {
  it("spots fixes and follow-ups", () => {
    expect(isFixTitle("fix(ui): 44pt targets")).toBe(true);
    expect(isFixTitle("Sit on furniture: follow-up")).toBe(true);
    expect(isFixTitle("Verify: fix café walk and character editor flakes")).toBe(true);
    expect(isFixTitle("feat(games): Crossing")).toBe(false);
  });
});

describe("reviewSummary", () => {
  const isReviewer = (login) => /coderabbit|greptile/.test(login);
  const isRabbit = (login) => /coderabbit/.test(login);

  it("counts findings and the ones nobody answered", () => {
    const inline = [
      { id: 1, login: "coderabbitai[bot]", replyTo: null, path: "a.ts" },
      { id: 2, login: "kimchankwon", replyTo: 1 },
      { id: 3, login: "greptile-apps[bot]", replyTo: null, path: "b.ts" },
      { id: 4, login: "kimchankwon", replyTo: null, path: "c.ts" },
    ];
    const summary = reviewSummary({ comments: [], reviews: [{ login: "coderabbitai[bot]" }], inline, isReviewer, isRabbit, reviewedShas: [] });
    expect(summary.reviewed).toBe(true);
    expect(summary.findings).toBe(2);
    expect(summary.unanswered.map((t) => t.id)).toEqual([3]);
  });

  it("counts a finished review with no findings, and not a skipped one", () => {
    const finished = [
      { login: "kimchankwon", body: "@coderabbitai review" },
      { login: "coderabbitai", body: "Review finished." },
    ];
    expect(reviewSummary({ comments: finished, reviews: [], inline: [], isReviewer, isRabbit, reviewedShas: [] })).toMatchObject({ reviewed: true, triggered: true });
    const greptileOnly = [{ login: "greptile-apps[bot]", body: "Review finished." }];
    expect(reviewSummary({ comments: greptileOnly, reviews: [{ login: "greptile-apps[bot]" }], inline: [], isReviewer, isRabbit, reviewedShas: [] }).reviewed).toBe(false);
    const skipped = [{ login: "coderabbitai", body: "Review skipped: auto reviews are disabled" }];
    expect(reviewSummary({ comments: skipped, reviews: [], inline: [], isReviewer, isRabbit, reviewedShas: [] })).toMatchObject({ reviewed: false, triggered: false });
  });
});

const pr = (number, title, origins = {}, reviewed = true, big = false) => ({
  number,
  title,
  origins,
  review: { reviewed, triggered: reviewed, findings: 0, unanswered: [] },
  size: { big, lines: 0, reasons: big ? ["608 changed lines of app or Convex code (over 300)"] : [] },
});

describe("escapeCandidates", () => {
  it("pairs a fix PR with the PRs in the window whose lines it changed", () => {
    const prs = [pr(590, "feat: outfits", {}, false, true), pr(614, "feat: Hop"), pr(628, "fix(verify): outfits check", { 590: 15, 12: 3 }), pr(650, "feat: Dash v2", { 614: 400 })];
    expect(escapeCandidates(prs)).toEqual([
      { fix: 628, fixTitle: "fix(verify): outfits check", origin: 590, originTitle: "feat: outfits", lines: 15, originReviewed: false, originBig: true },
    ]);
  });
});

describe("renderReport", () => {
  it("summarises each section and marks unreviewed big origins", () => {
    const prs = [pr(590, "feat: outfits", {}, false, true), pr(628, "fix(verify): outfits check", { 590: 15 })];
    const report = renderReport({ since: "2026-11-26", prs });
    expect(report).toContain("# Review retro: 2 PRs merged since 2026-11-26");
    expect(report).toContain("- Big under AGENTS.md's rule but never reviewed: 1.");
    expect(report).toContain("| #590 | 608 changed lines of app or Convex code (over 300) | feat: outfits |");
    expect(report).toContain("| #628 | #590 | 15 | **no (big)** | fix(verify): outfits check |");
    expect(report).toContain("## Review threads with no reply\n\nNone.");
  });

  it("lists big PRs merged with changes no review covers, and merges past a pending gate", () => {
    const gated = (number, title, gate) => ({ ...pr(number, title, {}, true, true), gate });
    const tail = { lines: 628, files: ["src/a.ts"], sensitive: [] };
    const prs = [
      gated(696, "feat(native): next native release", { atMerge: "pending", covered: null, nearest: { commit: "63fa900aaaa", by: "CodeRabbit", tail } }),
      gated(740, "chore(lint): src/ gets the retro rules", { atMerge: "pending", covered: null, nearest: null }),
      gated(741, "ci: faster", { atMerge: "pending", covered: null, nearest: null, reviewedCommits: 2 }),
      gated(670, "feat(games): Snakes", { atMerge: "pending", covered: { commit: "096538d", how: "small change since", by: "CodeRabbit" }, nearest: null }),
      gated(679, "feat(cafe): Bot offline", { atMerge: "success", covered: { commit: "abc", how: "reviewed head", by: "CodeRabbit" }, nearest: null }),
      pr(590, "feat: outfits", {}, false, true),
    ];
    const report = renderReport({ since: "2026-11-30", prs });
    expect(report).toContain("- Big PRs whose merged head no review covers: 3. Merged while the review gate was pending: 4.");
    expect(report).toContain("| #696 | pending | 628 lines changed since CodeRabbit's review of 63fa900 (over 100) | feat(native): next native release |");
    expect(report).toContain("| #740 | pending | no review of any commit | chore(lint): src/ gets the retro rules |");
    expect(report).toContain("| #741 | pending | reviewed, but no reviewed commit could be compared with the head | ci: faster |");
    expect(report).toContain("Pending at merge, but covered under today's rule: #670.");
    expect(report).not.toContain("| #590 | none");
    expect(renderReport({ since: "2026-11-30", prs: [prs[4]] })).toContain("## Big PRs merged with changes no review covers\n\nCounting the reviews made by the time each PR merged. The gate passes");
    expect(renderReport({ since: "2026-11-30", prs: [prs[4]] })).toContain("sensitive areas; these went further. Check each against the fixes below.\n\nNone.");
  });
});
