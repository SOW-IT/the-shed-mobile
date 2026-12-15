import { describe, expect, it } from "vitest";
import { checksAtMerge, escapeCandidates, isFixTitle, isTransient, NOT_CODE, ownerReviews, prNumberOf, removedRanges, renderReport, retrying, reviewSummary } from "./reviewRetro.mjs";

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

describe("ownerReviews", () => {
  const isReviewer = (login) => /coderabbit|greptile/.test(login);

  it("finds the Fable and agy reviews posted from the owner's account, as reviews or as comments, with their commit", () => {
    const found = ownerReviews({
      isReviewer,
      reviews: [
        { login: "kimchankwon", body: "**Fable code review** (claude-fable-5-2) of 61b0c2e: two findings", commit: "61b0c2e9f1aa" },
        { login: "kimchankwon", body: "**agy review** (gemini-4-neon-high) of 61b0c2e", commit: "61b0c2e9f1aa" },
        { login: "kimchankwon", body: "", commit: "61b0c2e9f1aa" },
      ],
      comments: [
        { login: "kimchankwon", body: "## Fable review\n\nNo blocking issues. Reviewed at b53d0dc5." },
        { login: "kimchankwon", body: "**Review by Claude Fable** (instead of CodeRabbit)\n\nThree findings." },
      ],
    });
    expect(found).toEqual([
      { by: "Fable", commit: "61b0c2e9f1aa" },
      { by: "agy", commit: "61b0c2e9f1aa" },
      { by: "Fable", commit: "b53d0dc5" },
      { by: "Fable", commit: null },
    ]);
  });

  it("leaves out replies to a review, a reviewer bot's own posts and a mention further down", () => {
    const comments = [
      { login: "kimchankwon", body: "Thanks, Fable. All fixed in d8ab7d0." },
      { login: "kimchankwon", body: "## Fable review: fixes\n\nAll three are in d8ab7d0." },
      { login: "kimchankwon", body: "## Fable reviewed this at d8ab7d0" },
      { login: "kimchankwon", body: "**Fable review fixes** in d8ab7d0" },
      { login: "kimchankwon", body: "Re the agy review: both minors fixed in 83691cf." },
      { login: "kimchankwon", body: "Fable's tests finding (review body above) is fixed." },
      { login: "kimchankwon", body: "Merged main.\n\n## Fable review\n\nstill to come" },
      { login: "coderabbitai[bot]", body: "## Fable review\n\nquoted" },
    ];
    expect(ownerReviews({ isReviewer, reviews: [], comments })).toEqual([]);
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
    const fableOnly = { ...pr(857, "feat(plains): Ultimates", {}, false, true), review: { reviewed: false, triggered: false, findings: 0, unanswered: [], owner: [{ by: "Fable", commit: "abc1234" }, { by: "agy", commit: "abc1234" }, { by: "Fable", commit: "def5678" }] } };
    const prs = [pr(590, "feat: outfits", {}, false, true), pr(628, "fix(verify): outfits check", { 590: 15 }), fableOnly];
    const report = renderReport({ since: "2026-11-26", prs });
    expect(report).toContain("# Review retro: 3 PRs merged since 2026-11-26");
    expect(report).toContain("- Read by a Fable or agy review posted from the owner's account by the time it merged, which the gate doesn't count: 1; 1 of them had no other review.");
    expect(report).toContain("- Big under AGENTS.md's rule but never reviewed by CodeRabbit or Greptile: 2; 1 of them with no Fable or agy review either.");
    expect(report).toContain("| #590 | 608 changed lines of app or Convex code (over 300) | none | feat: outfits |");
    expect(report).toContain("| #857 | 608 changed lines of app or Convex code (over 300) | Fable 2, agy 1 | feat(plains): Ultimates |");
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
    const headOnly = { ...gated(819, "feat(plains): class weapons", { atMerge: "pending", covered: null, nearest: { commit: "73021e20aab", by: "Greptile", tail: { lines: 1, files: ["src/a.tsx"], sensitive: [] } } }) };
    headOnly.size = { ...headOnly.size, headOnly: true };
    expect(renderReport({ since: "2026-12-04", prs: [headOnly] })).toContain("| #819 | pending | the head itself needs a review: 1 line changed since Greptile's review of 73021e2 | feat(plains): class weapons |");
    expect(report).not.toContain("| #590 | none");
    expect(renderReport({ since: "2026-11-30", prs: [prs[4]] })).toContain("## Big PRs merged with changes no review covers\n\nCounting the reviews made by the time each PR merged. The gate passes");
    expect(renderReport({ since: "2026-11-30", prs: [prs[4]] })).toContain("sensitive areas; these went further. Check each against the fixes below.\n\nNone.");
  });
});

describe("checksAtMerge", () => {
  const MERGED = "2026-12-07T11:01:18Z";
  const run = (name, conclusion, started, completed) => ({ name, conclusion, started, completed });

  it("keeps the checks that had failed, or hadn't finished, when the PR merged", () => {
    const runs = [
      run("ci", "success", "2026-12-07T10:37:10Z", "2026-12-07T10:45:00Z"),
      run("Verify web (area checks, before and after)", "failure", "2026-12-07T11:00:53Z", "2026-12-07T11:01:01Z"),
      run("Web sweep", "success", "2026-12-07T10:58:00Z", "2026-12-07T11:03:00Z"),
      run("Review gate", "skipped", "2026-12-07T10:37:10Z", "2026-12-07T10:37:12Z"),
    ];
    expect(checksAtMerge(runs, MERGED)).toEqual({ failed: ["Verify web (area checks, before and after)"], running: ["Web sweep"] });
  });

  it("reads each check's latest run started by the merge, not a rerun after it", () => {
    const runs = [
      run("Verify web", "success", "2026-12-07T11:30:00Z", "2026-12-07T11:40:00Z"),
      run("Verify web", "failure", "2026-12-07T10:40:00Z", "2026-12-07T10:50:00Z"),
      run("ci", "failure", "2026-12-07T10:37:00Z", "2026-12-07T10:40:00Z"),
      run("ci", "success", "2026-12-07T10:41:00Z", "2026-12-07T10:50:00Z"),
      run("never started", null, null, null),
    ];
    expect(checksAtMerge(runs, MERGED)).toEqual({ failed: ["Verify web"], running: [] });
  });

  it("is listed in the report with the PR that merged on it", () => {
    const red = { ...pr(824, "feat(plains): Mage and Archer basic attacks a little faster"), checks: { failed: ["Verify web (area checks, before and after)"], running: [] } };
    const green = { ...pr(825, "feat(plains): Group Heal heals more"), checks: { failed: [], running: [] } };
    const report = renderReport({ since: "2026-12-04", prs: [red, green, pr(590, "feat: outfits")] });
    expect(report).toContain("- Merged with a check failed or still running: 1.");
    expect(report).toContain("| #824 | Verify web (area checks, before and after) | none | feat(plains): Mage and Archer basic attacks a little faster |");
    expect(report).not.toContain("| #825 |");
    expect(renderReport({ since: "2026-12-04", prs: [green] })).toContain("red on `main` for everyone.\n\nNone.");
  });
});

describe("retrying", () => {
  const failure = (stderr) => Object.assign(new Error("Command failed: gh api"), { stderr });
  const flaky = (failures, error) => {
    let calls = 0;
    return {
      call: () => {
        calls += 1;
        if (calls <= failures) throw error;
        return "ok";
      },
      calls: () => calls,
    };
  };

  it("tells GitHub's passing failures from its answers", () => {
    expect(isTransient(failure("gh: Server Error: Sorry, this diff is temporarily unavailable due to heavy server load. (HTTP 500)"))).toBe(true);
    expect(isTransient(failure("gh: Bad Gateway (HTTP 502)"))).toBe(true);
    expect(isTransient(failure("gh: Not Found (HTTP 404)"))).toBe(false);
    expect(isTransient(failure("gh: Validation Failed (HTTP 422)"))).toBe(false);
    expect(isTransient(null)).toBe(false);
  });

  it("runs the call again after a passing failure, waiting longer each time", () => {
    const waits = [];
    const twice = flaky(2, failure("gh: Server Error (HTTP 500)"));
    expect(retrying(twice.call, { waitMs: 10, wait: (ms) => waits.push(ms) })).toBe("ok");
    expect(twice.calls()).toBe(3);
    expect(waits).toEqual([10, 20]);
  });

  it("gives up after its tries, and at once on an answer", () => {
    const always = flaky(Infinity, failure("gh: Server Error (HTTP 500)"));
    expect(() => retrying(always.call, { tries: 3, wait: () => {} })).toThrow("Command failed");
    expect(always.calls()).toBe(3);
    const missing = flaky(Infinity, failure("gh: Not Found (HTTP 404)"));
    expect(() => retrying(missing.call, { wait: () => {} })).toThrow("Command failed");
    expect(missing.calls()).toBe(1);
  });
});
