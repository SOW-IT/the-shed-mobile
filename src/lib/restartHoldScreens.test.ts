import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

// A downloaded update restarts the app unless something holds it (restartHold.ts), and typed text goes with it.
// The shared Sheet holds it by itself. A file with a text field outside one holds it, or says here why it needn't.
const NEEDS_NO_HOLD: Record<string, string> = {
  "app/attendance/event/[eventId].tsx": "a guest's name, one short line",
  "app/checkin/[token].tsx": "opened in a browser, which has no updates of this kind",
  "components/attendance/RequestAbsenceSheet.tsx": "typed in its own Sheet",
  "components/devotionals/DevotionalEditor.tsx": "keeps what's typed on the phone",
  "components/devotionals/GroupFormSheet.tsx": "typed in its own Sheet",
  "components/devotionals/PassagePicker.tsx": "the picked passage goes into the devotional, which is kept",
  "components/devotionals/PokeGroupSheet.tsx": "typed in its own Sheet",
  "components/events/FinanceForm.tsx": "part of event-requests/[id]/[form], which holds it",
  "components/events/LabelledField.tsx": "part of event-requests/[id]/[form], which holds it",
  "components/events/RiskForm.tsx": "part of event-requests/[id]/[form], which holds it",
  "components/finance/FinanceSettings.tsx": "short lines and amounts",
  "components/forms/FormQuestions.tsx": "part of the request forms, which hold it",
  "components/reap/QuestionNotes.tsx": "keeps what's typed on the phone, and StudyNoteSync holds it when it can't",
  "components/reap/GroupDetailsSheet.tsx": "typed in its own Sheet",
  "components/ui/forms.tsx": "the fields themselves",
};

const SRC = join(__dirname, "..");
const files = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".tsx") && !file.startsWith("world/") && !file.startsWith("components/games/"));

test("a screen someone types in holds back an update's restart", () => {
  const missing = files.filter((file) => {
    const code = readFileSync(join(SRC, file), "utf8");
    const outsideSheets = code.replace(/<Sheet\b[\s\S]*?<\/Sheet>/g, "");
    return /<(Field|TextInput)\b/.test(outsideSheets) && !code.includes("useRestartHold(");
  });
  expect(missing.sort()).toEqual(Object.keys(NEEDS_NO_HOLD).sort());
});

test("the shared sheet holds it while it's open", () => {
  const overlays = readFileSync(join(SRC, "components/ui/overlays.tsx"), "utf8");
  const sheet = overlays.split("export const Sheet = ")[1].split("\nexport const ")[0];
  expect(sheet).toContain("useRestartHold(visible)");
});
