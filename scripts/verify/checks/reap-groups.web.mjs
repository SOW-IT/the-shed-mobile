#!/usr/bin/env node
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";
import { BASE, finish, outFolder, signInAs } from "../../lib/webCheck.mjs";

const OUT = outFolder("check-reap-groups");
const LEADER = "sweep.person0@sow.org.au";
const STAMP = Date.now();
const NAME = `Check Group ${STAMP}`;
const NEWCOMER = `reap.new.${STAMP}@sow.org.au`;
const STUDY = "Sweep John 15";
const QUESTION = "What does it mean to remain in the vine?";

const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};
const browser = await chromium.launch();

const opened = async (email) => {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 390, height: 844 }, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("pageerror", (error) => failures.push(`page error: ${failureLine(error)}`));
  if (email) await signInAs(page, email);
  return page;
};
const shown = (locator) => locator.filter({ visible: true }).first();
const words = (page, text) => shown(page.getByText(text, { exact: true }));
const button = (page, name) => shown(page.getByRole("button", { name, exact: true }));
const link = (page, name) => shown(page.getByRole("link", { name }));
const shot = (page, name) => page.screenshot({ path: `${OUT}/reap-groups-${name}.png`, fullPage: true });
const confirm = (page, name) => page.getByRole("button", { name, exact: true }).filter({ visible: true }).last().click();

try {
  const leader = await opened(LEADER);
  await leader.goto(`${BASE}/reap`);
  await button(leader, "Start a group").click();
  await shown(leader.getByTestId("reap-group-name")).fill(NAME);
  await shot(leader, "start");
  await button(leader, "Start group").click();
  await leader.waitForURL(/\/reap\/group\//);
  const groupUrl = leader.url();
  await words(leader, "1 person").waitFor();

  await button(leader, "Pick a study").click();
  await words(leader, STUDY).click();
  await button(leader, "Start this study").click();
  await link(leader, /^Part 1/).waitFor();
  await words(leader, "Pick a study").waitFor({ state: "hidden" });

  await button(leader, "Share link").click();
  await button(leader, "Link copied").waitFor();
  const joinUrl = await leader.evaluate(() => navigator.clipboard.readText());
  expect("the copied link is the one on the page", joinUrl === (await shown(leader.getByTestId("reap-group-link")).textContent()));

  const signedOut = await opened(null);
  await signedOut.goto(joinUrl);
  await words(signedOut, "Sign in to see this group").waitFor();
  expect("signed out, the link doesn't name the group", (await signedOut.getByText(NAME).count()) === 0);

  const newcomer = await opened(NEWCOMER);
  await newcomer.goto(groupUrl);
  await words(newcomer, "You're not in this group").waitFor();
  await newcomer.goto(joinUrl);
  await newcomer.waitForURL(/\/reap\/(group|join)\//);
  const nameField = shown(newcomer.getByTestId("reap-join-name"));
  await nameField.fill("Newcomer Nia");
  await shot(newcomer, "join");
  await button(newcomer, "Join group").click();
  await newcomer.waitForURL(/\/reap\/group\//);
  await words(newcomer, "2 people").waitFor();
  expect("someone who isn't a leader can't add people", (await newcomer.getByRole("button", { name: "Add people" }).count()) === 0);
  expect("someone who isn't a leader doesn't see the link", (await newcomer.getByTestId("reap-group-link").count()) === 0);
  await shot(newcomer, "member");
  await link(newcomer, /^Part 1/).click();
  await words(newcomer, QUESTION).waitFor();
  await shot(newcomer, "reading");
  await shown(newcomer.getByTestId("note-b4")).fill("Stay close to him.");
  await shown(newcomer.getByText("Only you can see this. Saved")).waitFor();
  await leader.getByRole("link", { name: /^Part 1/ }).filter({ visible: true }).first().click();
  await words(leader, QUESTION).waitFor();
  await shown(leader.getByTestId("note-b4")).waitFor();
  expect("the group's leader can't see a private note", (await leader.getByText("Stay close to him.").count()) === 0);
  await shown(newcomer.getByRole("checkbox", { name: "Share with the group" })).click();
  await words(leader, "Stay close to him.").waitFor();
  await words(leader, "Newcomer Nia").waitFor();
  await shot(leader, "shared");
  await shown(newcomer.getByText("Your group can see this. Saved")).waitFor();
  await shown(newcomer.getByTestId("note-b4")).fill("Stay close to him, and pray.");
  await button(newcomer, "Next part").click();
  await words(leader, "Stay close to him, and pray.").waitFor();
  await leader.goto(groupUrl);
  await button(newcomer, "Previous part").waitFor();
  await words(newcomer, "What fruit have you seen this week?").waitFor();
  await newcomer.goto(`${BASE}/reap`);
  await link(newcomer, new RegExp(NAME)).waitFor();
  expect("someone who isn't a leader doesn't see the library", (await newcomer.getByPlaceholder("Search studies").count()) === 0);
  await shot(newcomer, "mine");

  await words(leader, "2 people").waitFor();
  await button(leader, "Add people").click();
  await leader.getByPlaceholder("Search members by name").filter({ visible: true }).fill("Newcomer");
  await words(leader, "In the group").waitFor();
  await shot(leader, "add");
  await leader.getByTestId("sheet-close").filter({ visible: true }).click();
  await shot(leader, "leader");

  await button(leader, "Change Newcomer Nia").click();
  expect("someone who isn't a leader in SOW can't be made a group leader", (await leader.getByRole("button", { name: "Make a group leader" }).count()) === 0);
  await button(leader, "Remove from the group").click();
  await words(leader, "Remove Newcomer Nia?").waitFor();
  await confirm(leader, "Remove");
  await words(leader, "1 person").waitFor();
  await newcomer.goto(groupUrl);
  await words(newcomer, "You're not in this group").waitFor();

  await button(leader, "Add people").click();
  await leader.getByPlaceholder("Search members by name").filter({ visible: true }).fill("Newcomer Nia");
  await button(leader, "Invite").click();
  await shown(leader.getByTestId("reap-person").filter({ hasText: "Invited" })).waitFor();
  await leader.getByTestId("sheet-close").filter({ visible: true }).click();
  await shown(newcomer.getByText(`You're invited to join ${NAME}`)).waitFor();
  await shot(newcomer, "invited");
  await button(newcomer, "Join").click();
  await words(newcomer, "2 people").waitFor();

  await button(leader, "End group").click();
  await words(leader, "End this group?").waitFor();
  await confirm(leader, "End group");
  await words(newcomer, "This group has ended, so it can only be read.").waitFor();
  await link(newcomer, /^Part 1/).waitFor();
  expect("an ended group can't be left", (await newcomer.getByRole("button", { name: "Leave group" }).count()) === 0);
  await shot(newcomer, "ended");
  await signInAs(signedOut, "sweep.person1@sow.org.au");
  await signedOut.goto(joinUrl);
  await words(signedOut, "This link doesn't work any more").waitFor();
} catch (error) {
  failures.push(failureLine(error));
  for (const [index, context] of browser.contexts().entries()) for (const page of context.pages()) await page.screenshot({ path: `${OUT}/failed-${index}.png` }).catch(() => {});
} finally {
  await browser.close();
}

finish(failures, "REAP groups: a leader starts one, picks a study and shares its link; a newcomer joins, reads, is removed, invited back, and can still read it once it ends.");
