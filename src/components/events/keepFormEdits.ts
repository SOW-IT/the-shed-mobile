import { normalizeFinance, normalizeRisk, type FinanceData, type RiskData } from "../../../shared/eventRequests";
import { formatAnswer, normalizeAnswers, otherKey, type FormAnswers, type FormField } from "../../../shared/forms";
import { answersFromDraft, draftFromAnswers, type FormDraft } from "../forms/formDraft";
import { financeDataFrom, financeDraftFrom, riskDraftFrom, type FinanceDraft, type RiskDraft } from "./eventFormDrafts";

/** Something both people changed: `note` is what the other person put, or what to look for. */
export type Clash = { label: string; note: string };
type Merged<Draft> = { draft: Draft; clashes: Clash[] };
/** A form being filled in, and the saved version its edits started from. */
export type OpenForm<Draft, Saved> = Merged<Draft> & { saved: Saved; savedAt: number | null };

/** For comparing: Convex hands an object's keys back in its own order. */
const textOf = (value: unknown) =>
  JSON.stringify(value ?? null, (_, part: unknown) =>
    typeof part === "object" && part !== null && !Array.isArray(part)
      ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => (a < b ? -1 : 1)))
      : part
  );
const same = (a: unknown, b: unknown) => textOf(a) === textOf(b);

export const mergeMarketing = (
  fields: readonly FormField[],
  draft: FormDraft,
  saved: FormAnswers,
  latest: FormAnswers
): Merged<FormDraft> => {
  const read = (from: FormDraft) => normalizeAnswers(fields, answersFromDraft(fields, from));
  const theirDraft = draftFromAnswers(fields, latest);
  const [mine, was, theirs] = [read(draft), read(draftFromAnswers(fields, saved)), read(theirDraft)];
  const merged = { ...draft };
  for (const key of new Set([...Object.keys(was), ...Object.keys(theirs)])) {
    if (same(theirs[key], was[key])) continue;
    const [ticked, before, now] = [mine[key] ?? [], was[key] ?? [], theirs[key] ?? []];
    if (Array.isArray(ticked) && Array.isArray(before) && Array.isArray(now)) {
      merged[key] = [
        ...ticked.filter((tick) => now.includes(tick) || !before.includes(tick)),
        ...now.filter((tick) => !ticked.includes(tick) && !before.includes(tick)),
      ];
    } else if (same(mine[key], was[key])) {
      if (key in theirDraft) merged[key] = theirDraft[key];
      else delete merged[key];
    }
  }
  const after = read(merged);
  const clashes = fields.flatMap((field): Clash[] => {
    const lost = [field.key, otherKey(field)].some((key) =>
      [mine, theirs].some(
        (side) =>
          ![after, mine, was, theirs].some((answers) => Array.isArray(answers[key])) &&
          !same(side[key], was[key]) &&
          !same(after[key], side[key])
      )
    );
    return lost ? [{ label: field.shortLabel, note: `They put: ${formatAnswer(field, theirs) ?? "nothing"}` }] : [];
  });
  return { draft: merged, clashes };
};

/** `rows` without one of each of `others`. */
const without = (rows: string[], others: string[]) => {
  const left = [...others];
  return rows.filter((row) => {
    const at = left.indexOf(row);
    if (at !== -1) left.splice(at, 1);
    return at === -1;
  });
};

/**
 * Rows have no ids, so one that was changed looks like one removed and another added. A row both people changed is
 * therefore kept both ways: twice in the list is seen and put right, a lost one isn't. `textOfRow` is "" for a blank row.
 */
const mergeRows = <Row extends { key: string }>(
  typed: Row[],
  was: Row[],
  latest: Row[],
  textOfRow: (row: Row) => string
) => {
  const texts = (rows: Row[]) => rows.map(textOfRow).filter(Boolean);
  const myNew = without(texts(typed), texts(was));
  const theirNew = without(texts(latest), texts(was));
  const gone = without(texts(was), texts(latest));
  const kept = typed.filter((row) => {
    const at = gone.indexOf(textOfRow(row));
    if (at !== -1) gone.splice(at, 1);
    return at === -1;
  });
  const adding = without(theirNew, myNew);
  const added = latest.filter((row) => {
    const at = adding.indexOf(textOfRow(row));
    if (at !== -1) adding.splice(at, 1);
    return at !== -1;
  });
  // What is left in `gone` is a row that isn't as it was for either of them.
  const twice = gone.length > 0 && (added.length > 0 || without(myNew, theirNew).length > 0);
  return { rows: [...kept, ...added], twice, changed: theirNew.length > 0 || !same(texts(was), texts(latest)) };
};

const TWICE = "You both changed these. Every version is in the list, so remove the ones you don't need.";

const mergeText = (label: string, typed: string, was = "", latest = "") => {
  const mine = typed.trim();
  if (latest === was || mine === latest) return { text: typed, clashes: [] };
  if (mine === was) return { text: latest, clashes: [] };
  return { text: typed, clashes: [{ label, note: `They put: ${latest || "nothing"}` }] };
};

export const mergeRisk = (draft: RiskDraft, saved: RiskData, latest: RiskData): Merged<RiskDraft> => {
  const textOfRow = ({ key, ...row }: RiskDraft["risks"][number]) => {
    void key;
    const [filled] = normalizeRisk({ noRisks: false, risks: [row] }).risks;
    return filled ? textOf(filled) : "";
  };
  const risks = mergeRows(draft.risks, riskDraftFrom(saved).risks, riskDraftFrom(latest).risks, textOfRow);
  const contingencies = mergeText("Contingencies", draft.contingencies, saved.contingencies, latest.contingencies);
  const theyTicked = latest.noRisks !== saved.noRisks;
  const noRisks = theyTicked ? latest.noRisks : draft.noRisks;
  const clashes: Clash[] = risks.twice ? [{ label: "Risks", note: TWICE }] : [];
  if (noRisks && (risks.changed || theyTicked) && risks.rows.some((row) => textOfRow(row) !== "")) {
    clashes.push({
      label: "No notable risks",
      note: "One of you ticked this and the other wrote risks. The risks are only saved if you untick it.",
    });
  }
  return {
    draft: { noRisks, risks: risks.rows, contingencies: contingencies.text },
    clashes: [...clashes, ...contingencies.clashes],
  };
};

export const mergeFinance = (draft: FinanceDraft, saved: FinanceData, latest: FinanceData): Merged<FinanceDraft> => {
  const [was, theirs] = [financeDraftFrom(saved), financeDraftFrom(latest)];
  const lines = (list: "income" | "expenses") =>
    mergeRows(draft[list], was[list], theirs[list], (row) => {
      const [filled] = normalizeFinance(financeDataFrom({ income: [row], expenses: [], spreadsheetUrl: "" })).income;
      return filled ? textOf(filled) : "";
    });
  const [income, expenses] = [lines("income"), lines("expenses")];
  const url = mergeText("Spreadsheet", draft.spreadsheetUrl, saved.spreadsheetUrl, latest.spreadsheetUrl);
  return {
    draft: { income: income.rows, expenses: expenses.rows, spreadsheetUrl: url.text },
    clashes: [
      ...(income.twice ? [{ label: "Income", note: TWICE }] : []),
      ...(expenses.twice ? [{ label: "Expenses", note: TWICE }] : []),
      ...url.clashes,
    ],
  };
};

/**
 * The open form when a saved version arrives: opened from it, or with what someone else saved taken into it, answer by
 * answer. `sent` is the save on its way from here, whose arrival is no change to take in.
 */
export const receiveSaved = <Draft, Saved>(
  open: OpenForm<Draft, Saved> | undefined,
  latest: Saved,
  savedAt: number | null,
  sent: unknown,
  draftFrom: (saved: Saved) => Draft,
  merge: (draft: Draft, saved: Saved, latest: Saved) => Merged<Draft>
): OpenForm<Draft, Saved> => {
  if (!open) return { draft: draftFrom(latest), clashes: [], saved: latest, savedAt };
  if (open.savedAt === savedAt) return open;
  if (sent !== undefined && same(latest, sent)) return { ...open, clashes: [], saved: latest, savedAt };
  const { draft, clashes } = merge(open.draft, open.saved, latest);
  const again = new Set(clashes.map(({ label }) => label));
  return { draft, clashes: [...open.clashes.filter(({ label }) => !again.has(label)), ...clashes], saved: latest, savedAt };
};
