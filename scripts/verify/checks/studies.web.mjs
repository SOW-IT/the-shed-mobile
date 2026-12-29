#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { PINNED } from "../../lib/pinnedBrowser.mjs";
import { failureLine } from "../../lib/checkError.mjs";

const arg = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
};
const BASE = (arg("base") ?? "http://localhost:8082").replace(/\/+$/, "");
const OUT = arg("out") ?? "check-studies";
const SECRET = process.env.SWEEP_E2E_SECRET ?? "sweep-only-secret";
const ADMIN = "sweep.admin@sow.org.au";
const LEADER = "sweep.person0@sow.org.au";
const STAMP = Date.now();
const TITLE = `Check Study ${STAMP}`;
const TAG = `Check Tag ${STAMP}`;
const QUESTION = "What does this passage say about God?";
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF");
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const SEED_FILE = resolve(arg("seed") ?? "sweep-seed.json");
const ENV_FILE = join(dirname(SEED_FILE), "env");
const seed = JSON.parse(readFileSync(SEED_FILE, "utf8"));

const asAdmin = (fn, args) =>
  JSON.parse(
    execFileSync("npx", ["convex", "run", fn, JSON.stringify(args), "--identity", JSON.stringify({ email: ADMIN, subject: ADMIN, issuer: "sweep" }), "--env-file", ENV_FILE], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
    }).trim() || "null"
  );

const draftNow = () => {
  const { _id } = asAdmin("studies:library", {}).studies.find((study) => study.title.startsWith(TITLE));
  const { title, tagIds, parts, revision } = asAdmin("studies:get", { studyId: _id });
  return { studyId: _id, title, tagIds, parts, baseRevision: revision };
};

mkdirSync(OUT, { recursive: true });
const failures = [];
const expect = (what, ok) => {
  if (!ok) failures.push(what);
};
const browser = await chromium.launch();

const signedIn = async (email) => {
  const context = await browser.newContext({ ...PINNED, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("pageerror", (error) => failures.push(`page error: ${failureLine(error)}`));
  await page.goto(`${BASE}/e2e-auth?email=${encodeURIComponent(email)}&secret=${encodeURIComponent(SECRET)}`);
  await page.waitForURL((url) => !url.pathname.startsWith("/e2e-auth"));
  return page;
};
const words = (page, text) => page.getByText(text, { exact: true }).filter({ visible: true }).first();
const button = (page, name) => page.getByRole("button", { name, exact: true }).filter({ visible: true }).first();
const field = (page, id) => page.getByTestId(id).filter({ visible: true }).last();
const shot = (page, name) => page.screenshot({ path: `${OUT}/studies-${name}.png`, fullPage: true });

try {
  const page = await signedIn(ADMIN);
  await page.goto(`${BASE}/reap`);
  await words(page, "Sweep John 15").waitFor();

  await button(page, "Tags").click();
  await field(page, "study-tag-name").fill(TAG);
  await button(page, "Add tag").click();
  await words(page, TAG).waitFor();
  await shot(page, "tags");
  await page.getByTestId("sheet-close").filter({ visible: true }).click();

  await button(page, "New study").click();
  await field(page, "study-new-title").fill(TITLE);
  await button(page, "Start writing").click();
  await page.waitForURL(/\/reap\/edit\//);
  await field(page, "study-summary").fill("Made by the check.");
  await button(page, "Add part").click();
  await field(page, "study-part-title").fill("Week one");
  await button(page, "Add section").click();
  await words(page, "Question").click();
  await field(page, "study-question").fill(QUESTION);
  await button(page, "Add section").click();
  await words(page, "Text").click();
  await field(page, "study-text").fill("Read it aloud first.");
  await button(page, "Move 2. Text up").click();
  const chooser = page.waitForEvent("filechooser");
  await button(page, "Attach PDF").click();
  await (await chooser).setFiles({ name: "slides.pdf", mimeType: "application/pdf", buffer: PDF });
  await words(page, "slides.pdf").waitFor();
  await shot(page, "editor");
  await words(page, "Preview").click();
  await words(page, "Question 1").waitFor();
  await shot(page, "preview");
  await button(page, "Save").click();

  await page.waitForURL(/\/reap\/study\//);
  const studyUrl = page.url();
  await words(page, QUESTION).waitFor();
  const [text, question] = await Promise.all([words(page, "Read it aloud first.").boundingBox(), words(page, QUESTION).boundingBox()]);
  expect("the text moved above the question", text && question && text.y < question.y);
  expect("the PDF opens as a link", await page.getByRole("link", { name: "slides.pdf. Open the PDF" }).isVisible());
  await shot(page, "draft");

  const leader = await signedIn(LEADER);
  await leader.goto(studyUrl);
  await words(leader, "We couldn't open this study").waitFor();
  await leader.goto(`${BASE}/reap`);
  await words(leader, "Sweep John 15").waitFor();
  expect("a leader doesn't see drafts", (await leader.getByText(TITLE).count()) === 0);
  expect("a leader can't add a study", (await leader.getByRole("button", { name: "New study" }).count()) === 0);
  await leader.getByPlaceholder("Search studies").fill("nothing like this");
  await words(leader, "No studies match").waitFor();
  await leader.getByPlaceholder("Search studies").fill("vine");
  await words(leader, "Sweep John 15").click();
  await words(leader, "What does it mean to remain in the vine?").waitFor();
  expect("a leader can't edit a study", (await leader.getByRole("button", { name: "Edit" }).count()) === 0);
  await shot(leader, "leader");
  await leader.goto(`${BASE}/reap/edit/${seed.studyId}`);
  await words(leader, "You can't edit this study").waitFor();

  const member = await signedIn(`no.role.studies.${STAMP}@sow.org.au`);
  await member.goto(`${BASE}/reap/study/${seed.studyId}`);
  await words(member, "We couldn't open this study").waitFor();

  await button(page, "Edit").click();
  await page.waitForURL(/\/reap\/edit\//);
  await field(page, "study-title").fill(`${TITLE} changed`);
  await page.goBack();
  await button(page, "Keep editing").click();
  expect("the browser's back keeps the edits when asked to", (await field(page, "study-title").inputValue()) === `${TITLE} changed`);
  asAdmin("studies:save", { ...draftNow(), summary: "Saved by someone else." });
  await page.getByText(/while you were editing/).filter({ visible: true }).first().waitFor();
  await shot(page, "saved-by-other");
  await button(page, "Save").click();
  await button(page, "Replace").click();
  await page.goBack().catch(() => {});
  await page.waitForURL(/\/reap\/study\//);
  expect("back while it saves doesn't offer to discard", (await page.getByText("Discard changes?").filter({ visible: true }).count()) === 0);
  await words(page, `${TITLE} changed`).waitFor();
  await button(page, "Edit").click();
  await page.waitForURL(/\/reap\/edit\//);
  await field(page, "study-title").fill(`${TITLE} again`);
  await button(page, "Cancel").click();
  await button(page, "Discard").click();
  await page.waitForURL(/\/reap\/study\//);
  await words(page, `${TITLE} changed`).waitFor();
  await button(page, "Delete").click();
  await button(page, "Delete draft").click();
  await page.waitForURL(/\/reap$/);
  await words(page, "Sweep John 15").waitFor();
  expect("a deleted draft leaves the library", (await page.getByText(TITLE).filter({ visible: true }).count()) === 0);

  await page.goto(`${BASE}/reap/study/${seed.studyId}`);
  await button(page, "Retire").click();
  await words(page, "Retire this study?").waitFor();
  await page.getByRole("button", { name: "Retire", exact: true }).last().click();
  await button(page, "Publish").click();
  await words(page, "Publish this study?").waitFor();
  await page.getByRole("button", { name: "Publish", exact: true }).last().click();
  await button(page, "Retire").waitFor();
} catch (error) {
  failures.push(failureLine(error));
  for (const [index, context] of browser.contexts().entries()) for (const page of context.pages()) await page.screenshot({ path: `${OUT}/failed-${index}.png` }).catch(() => {});
} finally {
  await browser.close();
}

try {
  const library = asAdmin("studies:library", {});
  for (const study of library.studies) if (study.title.startsWith(TITLE)) asAdmin("studies:remove", { studyId: study._id });
  for (const tag of library.tags) if (tag.name === TAG) asAdmin("studies:removeTag", { tagId: tag._id });
  if (library.studies.find((study) => study._id === seed.studyId)?.status === "retired") asAdmin("studies:setStatus", { studyId: seed.studyId, status: "published" });
} catch (error) {
  failures.push(`cleanup: ${failureLine(error)}`);
}

for (const failure of failures) console.log(`✘ ${failure}`);
if (failures.length === 0) console.log("An admin writes a study with a PDF, previews, saves, deletes, retires and publishes; a leader finds and reads published ones only; a member with no staff role reads none.");
process.exit(failures.length === 0 ? 0 : 1);
