#!/usr/bin/env node
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { BASE, finish, outFolder, signInAs } from "../../lib/webCheck.mjs";

const OUT = outFolder("check-reap-meetings");
const LEADER = "sweep.person0@sow.org.au";
const ADMIN = "sweep.admin@sow.org.au";
const STAMP = Date.now();
const NAME = `Check Meetings ${STAMP}`;
const PART = "Sweep John 15, Part 1: Remaining";

const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};
const browser = await chromium.launch();
const opened = async (email) => {
  const page = await (await browser.newContext({ ...PINNED, viewport: { width: 390, height: 844 } })).newPage();
  page.setDefaultTimeout(30_000);
  page.on("pageerror", (error) => failures.push(`page error: ${failureLine(error)}`));
  await signInAs(page, email);
  return page;
};
const shown = (locator) => locator.filter({ visible: true }).first();
const words = (page, text) => shown(page.getByText(text, { exact: true }));
const button = (page, name) => shown(page.getByRole("button", { name, exact: true }));
const shot = (page, name) => page.screenshot({ path: `${OUT}/reap-meetings-${name}.png`, fullPage: true });

try {
  const leader = await opened(LEADER);
  await leader.goto(`${BASE}/reap`);
  await button(leader, "Start a group").click();
  await shown(leader.getByTestId("reap-group-name")).fill(NAME);
  await button(leader, "Start group").click();
  await leader.waitForURL(/\/reap\/group\//);
  await button(leader, "Pick a study").click();
  await words(leader, "Sweep John 15").click();
  await button(leader, "Start this study").click();
  await shown(leader.getByRole("link", { name: /^Part 1/ })).waitFor();
  await words(leader, "Pick a study").waitFor({ state: "hidden" });

  await button(leader, "Add a meeting").click();
  await words(leader, "Who came").waitFor();
  await button(leader, "What you covered, None of the study").click();
  await words(leader, PART).click();
  await shown(leader.getByRole("checkbox", { name: "Abel Sweep" })).click();
  await shot(leader, "form");
  await button(leader, "Add meeting").click();
  await words(leader, PART).waitFor();
  await words(leader, "1 person came").waitFor();
  await shot(leader, "group");

  await leader.goto(`${BASE}/member/me`);
  const reap = shown(leader.getByTestId("member-reap"));
  await reap.getByText(NAME, { exact: true }).waitFor();
  expect("the profile counts the meeting", (await reap.getByText("1 meeting", { exact: true }).count()) > 0);
  await shot(leader, "profile");
  await leader.goto(`${BASE}/reap/all`);
  await words(leader, "Only admins can see every group").waitFor();

  const admin = await opened(ADMIN);
  await admin.goto(`${BASE}/reap`);
  await button(admin, "All groups").click();
  await shown(admin.getByRole("link", { name: new RegExp(NAME) })).click();
  await words(admin, "1 person came: Abel Sweep").waitFor();
  expect("an admin isn't offered a group that has a leader", (await admin.getByRole("button", { name: "Lead this group" }).count()) === 0);
  await shot(admin, "admin-group");
  await admin.goto(`${BASE}/reap/all`);
  await shown(admin.getByTestId("reap-all-group")).waitFor();
  await shot(admin, "admin-all");

  for (const [who, page] of [["staff", admin], ["campus-leader", leader]]) {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${BASE}/churches`);
    await shown(page.getByTestId("nav-item-insights")).waitFor();
    const inMenu = (await page.getByTestId("nav-item-reap").count()) > 0;
    expect(`REAP is ${inMenu ? "" : "not "}in the menu of a ${who}`, inMenu === (who === "staff"));
    await shot(page, `menu-${who}`);
    await page.setViewportSize({ width: 390, height: 844 });
  }

  await leader.goto(`${BASE}/reap`);
  await shown(leader.getByRole("link", { name: new RegExp(NAME) })).click();
  await shown(leader.getByTestId("reap-meeting")).click();
  await shown(leader.getByRole("checkbox", { name: "Abel Sweep" })).click();
  await button(leader, "Save").click();
  await words(leader, "Nobody ticked off").waitFor();
  await shown(leader.getByTestId("reap-meeting")).click();
  await button(leader, "Delete meeting").click();
  await button(leader, "Delete").click();
  await words(leader, "None yet.").waitFor();
} catch (error) {
  failures.push(failureLine(error));
  for (const [index, context] of browser.contexts().entries()) for (const page of context.pages()) await page.screenshot({ path: `${OUT}/failed-${index}.png` }).catch(() => {});
} finally {
  await browser.close();
}

finish(failures, "REAP meetings: a leader adds one with its part and who came; it shows on the group and the profile; an admin sees who came and other leaders can't; it can be changed and deleted; only staff have REAP in the menu.");
