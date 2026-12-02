import { describe, expect, test } from "vitest";
import {
  chatMessage,
  checkUpdate,
  dashboardLink,
  publishedUpdates,
  raisedOutcome,
  recommendationFailed,
  olderBuildsWaiting,
  recommendationPlan,
  stranded,
  summaryMarkdown,
} from "./easUpdateReport.mjs";

const IOS_RUNTIME = "d1da5791a67cef4d58e462cffe8ce268bbbe7bc3";
const ANDROID_RUNTIME = "ff959e96ad34947a1d94fc4014d4d61227cb222b";
const OTHER_RUNTIME = "318a7ba8aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const COMMIT = "1fe5e74988013ee2eb622b7e6cc68483310fb3b4";
const PROJECT = { owner: "xtectras-team", slug: "the-shed-mobile" };

const update = (platform, runtimeVersion, group) => ({
  id: `${platform}-update`,
  group,
  branch: "production",
  message: "Merge pull request #503",
  runtimeVersion,
  platform,
  gitCommitHash: COMMIT,
});

const iosUpdate = update("ios", IOS_RUNTIME, "d9471418-d611-4542-bc94-0375fb5c8404");
const androidUpdate = update("android", ANDROID_RUNTIME, "8a4e35a9-3c5a-4633-936b-114c86946317");

const build = (runtime, appBuildVersion) => ({
  appVersion: "2.11.10",
  appBuildVersion,
  runtime: { version: runtime },
});

describe("publishedUpdates", () => {
  test("reads eas update --json output, iOS first", () => {
    expect(publishedUpdates(JSON.stringify([androidUpdate, iosUpdate]))).toEqual([iosUpdate, androidUpdate]);
  });

  test("skips anything printed before the JSON", () => {
    expect(publishedUpdates(`Using eas-cli 27\n${JSON.stringify([iosUpdate])}`)).toEqual([iosUpdate]);
  });

  test.each([[undefined], [""], ["  \n"]])("treats %j as nothing published", (output) => {
    expect(publishedUpdates(output)).toEqual([]);
  });

  test("drops entries without a platform or runtime", () => {
    expect(publishedUpdates(JSON.stringify([{ id: "x" }, iosUpdate]))).toEqual([iosUpdate]);
  });

  test("refuses output that isn't a list", () => {
    expect(() => publishedUpdates(JSON.stringify({ id: "x" }))).toThrow("list of updates");
  });
});

describe("checkUpdate", () => {
  test("matches the newest store build's runtime", () => {
    expect(checkUpdate(iosUpdate, build(IOS_RUNTIME, "64"))).toEqual({
      platform: "ios",
      runtime: IOS_RUNTIME,
      group: iosUpdate.group,
      buildLabel: "2.11.10 (build 64)",
      buildRuntime: IOS_RUNTIME,
      result: "match",
    });
  });

  test("flags a runtime no store build has", () => {
    expect(checkUpdate(update("ios", OTHER_RUNTIME), build(IOS_RUNTIME, "64"))).toMatchObject({
      result: "mismatch",
      group: null,
    });
  });

  test("flags a missing store build", () => {
    expect(checkUpdate(iosUpdate, null)).toMatchObject({ result: "no-build", buildLabel: null, buildRuntime: null });
  });

  test("reads the fingerprint when the build has no runtime", () => {
    expect(checkUpdate(iosUpdate, { fingerprint: { hash: IOS_RUNTIME } })).toMatchObject({
      result: "match",
      buildLabel: "? (build ?)",
    });
  });
});

const matching = [checkUpdate(iosUpdate, build(IOS_RUNTIME, "64")), checkUpdate(androidUpdate, build(ANDROID_RUNTIME, "55"))];
const strandedIos = [
  checkUpdate(update("ios", OTHER_RUNTIME, "g1"), build(IOS_RUNTIME, "64")),
  checkUpdate(androidUpdate, build(ANDROID_RUNTIME, "55")),
];
const details = { version: "2.12.7", channel: "production", commit: COMMIT, project: PROJECT };

describe("stranded", () => {
  test("lists the platforms whose update reaches no store build", () => {
    expect(stranded(matching)).toEqual([]);
    expect(stranded(strandedIos).map((check) => check.platform)).toEqual(["ios"]);
  });
});

describe("summaryMarkdown", () => {
  test("says the update is on its way and how phones pick it up", () => {
    const summary = summaryMarkdown({ ...details, checks: matching });
    expect(summary).toContain("### Over the air: The SHED 2.12.7 is on its way to phones");
    expect(summary).toContain("| iOS | `d1da579` | 2.11.10 (build 64), `d1da579` | Reaches the store build |");
    expect(summary).toContain(`[d9471418](${dashboardLink(PROJECT, iosUpdate.group)})`);
    expect(summary).toContain("after 10 minutes away");
  });

  test("names the stranded platform and what to do", () => {
    const summary = summaryMarkdown({ ...details, checks: strandedIos });
    expect(summary).toContain("reaches no iOS store build");
    expect(summary).toContain("| iOS | `318a7ba` | 2.11.10 (build 64), `d1da579` | Reaches no store build |");
    expect(summary).toContain("iOS phones won't get this update");
    expect(summary).toContain("EAS Production");
  });

  test("shows a missing store build and a missing group", () => {
    const summary = summaryMarkdown({ ...details, checks: [checkUpdate(update("android", ANDROID_RUNTIME), null)] });
    expect(summary).toContain("| Android | `ff959e9` | none | No finished store build to compare with | ? |");
  });

  test("says when nothing was published", () => {
    const summary = summaryMarkdown({ ...details, checks: [] });
    expect(summary).toContain("failed to publish");
    expect(summary).toContain("for `1fe5e74`");
  });
});

describe("chatMessage", () => {
  const extra = { commitUrl: "https://c", runUrl: "https://r" };
  const card = (message) => message.cardsV2[0].card;
  const widgets = (message) => card(message).sections[0].widgets;

  test("replies in the release thread with a row and a button per platform", () => {
    const { message, threadKey } = chatMessage({ ...details, ...extra, checks: matching });
    expect(threadKey).toBe("release-2.12.7");
    expect(card(message).header).toMatchObject({ title: "The SHED 2.12.7", subtitle: "Over the air (EAS Update)" });
    expect(message.fallbackText).toBe("✅ The SHED 2.12.7 Published to phones: production channel");
    expect(widgets(message)[1].decoratedText).toMatchObject({
      topLabel: "iOS",
      text: "Reaches store build 2.11.10 (build 64)",
      bottomLabel: "runtime d1da579",
    });
    expect(widgets(message).some((widget) => widget.decoratedText?.topLabel === "Commit")).toBe(false);
    expect(card(message).sections[1].widgets[0].buttonList.buttons.map((button) => button.text)).toEqual([
      "Open run",
      "iOS update",
      "Android update",
    ]);
  });

  test("warns about a stranded update on its own, without markdown", () => {
    const { message, threadKey } = chatMessage({ ...details, ...extra, checks: strandedIos });
    expect(threadKey).toBeUndefined();
    expect(widgets(message).at(-2).decoratedText).toMatchObject({ topLabel: "Commit", text: '<a href="https://c">1fe5e74</a>' });
    expect(widgets(message)[0].decoratedText.text).toContain("Reaches no iOS store build");
    expect(widgets(message)[1].decoratedText.text).toBe("Reaches no store build (newest is 2.11.10 (build 64), runtime d1da579)");
    const paragraph = widgets(message).find((widget) => widget.textParagraph);
    expect(paragraph.textParagraph.text).toContain("Start EAS Production");
    expect(paragraph.textParagraph.text).not.toMatch(/[*`]/);
  });

  test("reports a failed publish", () => {
    const { message, threadKey } = chatMessage({ ...details, ...extra, checks: [] });
    expect(threadKey).toBeUndefined();
    expect(message.fallbackText).toBe("❌ The SHED 2.12.7 Over-the-air update failed: nothing was published to the production channel");
    expect(widgets(message).find((widget) => widget.textParagraph).textParagraph.text).toContain("publish step's error");
    expect(card(message).sections[1].widgets[0].buttonList.buttons).toHaveLength(1);
  });

  test("shows no store build", () => {
    const { message } = chatMessage({ ...details, ...extra, checks: [checkUpdate(androidUpdate, null)] });
    expect(widgets(message)[1].decoratedText.text).toBe("No finished store build to compare with");
  });

  test("a failed raise outranks a stranded platform, keeping its note", () => {
    const { message, threadKey } = chatMessage({
      ...details,
      ...extra,
      checks: strandedIos,
      recommendations: [
        { platform: "ios", action: "stranded" },
        { platform: "android", action: "failed", error: "boom" },
      ],
    });
    expect(threadKey).toBeUndefined();
    expect(widgets(message)[0].decoratedText.text).toContain("#d93025");
    expect(widgets(message)[0].decoratedText.text).toContain("latest over-the-air version not raised");
    expect(widgets(message).find((widget) => widget.textParagraph).textParagraph.text).toContain("Start EAS Production");
  });

  test("flags a latest over-the-air version it couldn't raise", () => {
    const { message, threadKey } = chatMessage({
      ...details,
      ...extra,
      checks: matching,
      recommendations: [{ platform: "ios", action: "failed", error: "boom" }],
    });
    expect(threadKey).toBeUndefined();
    expect(widgets(message)[0].decoratedText.text).toContain("latest over-the-air version not raised");
  });
});

const PROD_KEY = "prod:giant-bloodhound-191|secret";

describe("recommendationPlan", () => {
  test("raises every platform whose update reaches its store build", () => {
    expect(recommendationPlan({ checks: matching, published: true, deployKey: PROD_KEY })).toEqual([
      { platform: "ios", action: "raise" },
      { platform: "android", action: "raise" },
    ]);
  });

  test("leaves a stranded platform alone", () => {
    expect(recommendationPlan({ checks: strandedIos, published: true, deployKey: PROD_KEY })).toEqual([
      { platform: "ios", action: "stranded" },
      { platform: "android", action: "raise" },
    ]);
  });

  test("holds a platform whose older build hasn't been sent the update yet", () => {
    expect(recommendationPlan({ checks: matching, published: true, deployKey: PROD_KEY, waiting: ["ios"] })).toEqual([
      { platform: "ios", action: "older-build" },
      { platform: "android", action: "raise" },
    ]);
  });

  test("says why a held platform wasn't raised", () => {
    expect(
      summaryMarkdown({ ...details, checks: matching, recommendations: [{ platform: "ios", action: "older-build" }] })
    ).toContain("iOS not changed yet: phones on the older build get it once this update is published for them too");
  });

  test("does nothing when the production publish didn't succeed", () => {
    expect(recommendationPlan({ checks: matching, published: false, deployKey: PROD_KEY })).toEqual([]);
  });

  test.each([[undefined], [""], ["dev:successful-lynx-56|secret"], ["preview:sow:the-shed|secret"]])(
    "won't raise with deploy key %j",
    (deployKey) => {
      expect(
        recommendationPlan({ checks: matching, published: true, deployKey }).map((step) => step.action)
      ).toEqual(["no-key", "no-key"]);
    }
  );
});

describe("raisedOutcome", () => {
  test("reads convex run output", () => {
    const output = JSON.stringify({ raised: true, previous: "2.12.9", latestOta: "2.12.10" }, null, 2);
    expect(raisedOutcome("ios", output)).toEqual({
      platform: "ios",
      action: "raised",
      previous: "2.12.9",
      latestOta: "2.12.10",
    });
  });

  test("skips anything printed before the JSON and keeps a version already past", () => {
    const output = `Running...\n${JSON.stringify({ raised: false, previous: "2.12.40", latestOta: "2.12.40" })}`;
    expect(raisedOutcome("android", output)).toMatchObject({ action: "kept", latestOta: "2.12.40" });
  });

  test("reads a first latest over-the-air version", () => {
    expect(raisedOutcome("ios", JSON.stringify({ raised: true, previous: null, latestOta: "2.12.10" }))).toMatchObject({
      previous: null,
    });
  });

  test("refuses output without a latest over-the-air version", () => {
    expect(() => raisedOutcome("ios", "null")).toThrow("latest over-the-air version");
    expect(() => raisedOutcome("ios", JSON.stringify({ raised: true }))).toThrow("latest over-the-air version");
  });
});

describe("latest over-the-air version in the report", () => {
  const recommendations = [
    { platform: "ios", action: "raised", previous: "2.12.6", latestOta: "2.12.7" },
    { platform: "android", action: "raised", previous: null, latestOta: "2.12.7" },
  ];

  test("lists what each platform's latest over-the-air version is now", () => {
    const summary = summaryMarkdown({ ...details, checks: matching, recommendations });
    expect(summary).toContain(
      "**Latest over-the-air version** (phones below it fetch it and restart; the store prompt follows the recommended version set by hand):"
    );
    expect(summary).toContain("- iOS raised from 2.12.6 to 2.12.7");
    expect(summary).toContain("- Android set to 2.12.7");
  });

  test("says why a version wasn't raised", () => {
    const summary = summaryMarkdown({
      ...details,
      checks: strandedIos,
      recommendations: [
        { platform: "ios", action: "stranded" },
        { platform: "android", action: "kept", previous: "2.12.8", latestOta: "2.12.8" },
      ],
    });
    expect(summary).toContain("- iOS not changed, because this update reaches no store build");
    expect(summary).toContain("- Android stays 2.12.8, already at or past 2.12.7");
    expect(
      summaryMarkdown({ ...details, checks: matching, recommendations: [{ platform: "ios", action: "no-key" }] })
    ).toContain("- iOS not changed, because the workflow has no production Convex deploy key");
    expect(
      summaryMarkdown({
        ...details,
        checks: matching,
        recommendations: [{ platform: "ios", action: "failed", error: "Command failed" }],
      })
    ).toContain("- iOS not changed: Command failed");
    expect(
      summaryMarkdown({ ...details, checks: matching, recommendations: [{ platform: "ios", action: "failed" }] })
    ).toContain("- iOS not changed: appInstalls:raiseLatestOta failed");
    expect(
      summaryMarkdown({ ...details, checks: matching, recommendations: [{ platform: "ios", action: "dry-run" }] })
    ).toContain("- iOS would be raised to 2.12.7 (dry run, not changed)");
  });

  test("leaves the section out when nothing was planned", () => {
    expect(summaryMarkdown({ ...details, checks: matching })).not.toContain("Latest over-the-air version");
  });

  test("adds each platform's latest over-the-air version to its Chat row", () => {
    const { message } = chatMessage({
      ...details,
      commitUrl: "https://c",
      runUrl: "https://r",
      checks: matching,
      recommendations,
    });
    const rows = message.cardsV2[0].card.sections[0].widgets.slice(1).map((widget) => widget.decoratedText.bottomLabel);
    expect(rows).toEqual([
      "runtime d1da579 · latest over the air raised from 2.12.6 to 2.12.7",
      "runtime ff959e9 · latest over the air set to 2.12.7",
    ]);
  });

  test("picks out the failures", () => {
    expect(
      recommendationFailed([...recommendations, { platform: "ios", action: "failed", error: "x" }]).map(
        (outcome) => outcome.platform
      )
    ).toEqual(["ios"]);
  });
});

describe("olderBuildsWaiting", () => {
  const checks = [
    { platform: "ios", runtime: "new-ios" },
    { platform: "android", runtime: "old-android" },
  ];
  const builds = { "ios:old-ios": true, "android:old-android": true };
  const hasBuild = (platform, runtime) => Boolean(builds[`${platform}:${runtime}`]);

  test("holds a platform with an older build that wasn't sent this update", () => {
    expect(olderBuildsWaiting({ checks, runtimes: ["old-ios"], hasBuild })).toEqual(["ios"]);
  });

  test("doesn't hold a platform whose listed runtime is the one just published", () => {
    // Android didn't change runtime: its "older" build is main's own.
    expect(olderBuildsWaiting({ checks, runtimes: ["old-ios", "old-android"], hasBuild })).toEqual(["ios"]);
    // The variable set before the native release, naming today's runtime.
    expect(olderBuildsWaiting({ checks: [{ platform: "ios", runtime: "old-ios" }], runtimes: ["old-ios"], hasBuild })).toEqual([]);
  });

  test("holds nothing when no listed runtime has a store build", () => {
    expect(olderBuildsWaiting({ checks, runtimes: ["gone"], hasBuild })).toEqual([]);
    expect(olderBuildsWaiting({ checks, runtimes: [], hasBuild })).toEqual([]);
  });
});
