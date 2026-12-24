import { describe, expect, test } from "vitest";
import { MARKETING_FIELDS } from "../../../convex/eventRequestForm";
import type { FinanceData, RiskData } from "../../../shared/eventRequests";
import { normalizeAnswers, type FormAnswers } from "../../../shared/forms";
import { answersFromDraft, draftFromAnswers, type FormDraft } from "../forms/formDraft";
import { financeDataFrom, financeDraftFrom, riskDataFrom, riskDraftFrom, type FinanceDraft, type RiskDraft } from "./eventFormDrafts";
import { mergeFinance, mergeMarketing, mergeRisk, receiveSaved } from "./keepFormEdits";

describe("a Marketing form someone else saved while it was open", () => {
  const merge = (saved: FormAnswers, typed: FormDraft, latest: FormAnswers) => {
    const draft = { ...draftFromAnswers(MARKETING_FIELDS, saved), ...typed };
    const { draft: merged, clashes } = mergeMarketing(MARKETING_FIELDS, draft, saved, latest);
    return { saves: normalizeAnswers(MARKETING_FIELDS, answersFromDraft(MARKETING_FIELDS, merged)), merged, clashes };
  };

  test("has both people's answers to different questions", () => {
    const { saves, clashes } = merge({}, { keyMessage: "Give" }, { printed: ["posters"], printed_posters: "20 A3", multipleDrafts: true });
    expect(saves).toMatchObject({ keyMessage: "Give", printed: ["posters"], printed_posters: "20 A3", multipleDrafts: true });
    expect(clashes).toEqual([]);
  });

  test("keeps the ticks both made, and takes off the ones either took off", () => {
    const [a, b, c] = (MARKETING_FIELDS.find((field) => field.key === "printed")?.options ?? []).map((o) => o.value);
    const { saves, clashes } = merge({ printed: [a, b] }, { printed: [b, c] }, { printed: [a] });
    expect(saves.printed).toEqual([c]);
    expect(clashes).toEqual([]);
    expect(merge({ printed: [a, b] }, { printed: [b] }, { printed: [a] })).toMatchObject({ saves: {}, clashes: [] });
  });

  test("keeps what is typed where both changed the same answer, and shows theirs", () => {
    const { saves, clashes } = merge({ keyMessage: "Old" }, { keyMessage: "Mine" }, { keyMessage: "Theirs" });
    expect(saves.keyMessage).toBe("Mine");
    expect(clashes).toEqual([{ label: "Key message", note: "They put: Theirs" }]);
    expect(merge({ keyMessage: "Old" }, { keyMessage: "Same " }, { keyMessage: "Same" }).clashes).toEqual([]);
  });

  test("says so when an answer goes with the tick it hangs on", () => {
    const saved = { printed: ["posters"], printed_posters: "20 A3" };
    expect(merge(saved, { printed_posters: "50 A3" }, {}).clashes).toHaveLength(1);
    expect(merge(saved, { printed: [] }, { ...saved, printed_posters: "50 A3" }).clashes).toHaveLength(1);
  });

  test("leaves a half-typed answer as typed when they changed another", () => {
    expect(merge({ keyMessage: "Give" }, { keyMessage: "Give " }, { keyMessage: "Give", postInfo: "Friday" }).merged.keyMessage).toBe("Give ");
  });
});

describe("a Risk form someone else saved while it was open", () => {
  const risk = (...names: string[]): RiskData => ({ noRisks: false, risks: names.map((description) => ({ description })) });
  const merge = (saved: RiskData, edit: (draft: RiskDraft) => Partial<RiskDraft>, latest: RiskData) => {
    const draft = riskDraftFrom(saved);
    const { draft: merged, clashes } = mergeRisk({ ...draft, ...edit(draft) }, saved, latest);
    return { risks: riskDataFrom(merged).risks.map((row) => row.description).filter(Boolean), merged, clashes: clashes.map((c) => c.label) };
  };
  const rename = (from: string, to: string) => (draft: RiskDraft) => ({
    risks: draft.risks.map((row) => (row.description === from ? { ...row, description: to } : row)),
  });
  const add = (description: string) => (draft: RiskDraft) => ({ risks: [...draft.risks, { key: "new", description }] });

  test("has the risks both added, changed and removed", () => {
    expect(merge(risk("Fire"), add("Rain"), risk("Fire", "Heat"))).toMatchObject({ risks: ["Fire", "Rain", "Heat"], clashes: [] });
    expect(merge(risk("Fire", "Rain"), rename("Fire", "Big fire"), risk("Fire", "Hail"))).toMatchObject({ risks: ["Big fire", "Hail"], clashes: [] });
    expect(merge(risk("Fire", "Rain"), rename("Fire", "Big fire"), risk("Fire"))).toMatchObject({ risks: ["Big fire"], clashes: [] });
    expect(merge(risk("Fire"), add("Rain"), risk("Fire", "Rain"))).toMatchObject({ risks: ["Fire", "Rain"], clashes: [] });
  });

  test("keeps both versions of a risk both changed, and says so", () => {
    expect(merge(risk("Fire"), rename("Fire", "Mine"), risk("Theirs"))).toMatchObject({ risks: ["Mine", "Theirs"], clashes: ["Risks"] });
    expect(merge(risk("Fire"), rename("Fire", "Mine"), risk())).toMatchObject({ risks: ["Mine"], clashes: ["Risks"] });
    expect(merge(risk("Fire"), () => ({ risks: [] }), risk("Theirs"))).toMatchObject({ risks: ["Theirs"], clashes: ["Risks"] });
    expect(merge(risk("Fire"), () => ({ risks: [] }), risk())).toMatchObject({ risks: [], clashes: [] });
    expect(merge(risk("Fire"), rename("Fire", "Same"), risk("Same"))).toMatchObject({ risks: ["Same"], clashes: [] });
  });

  test("says so when one ticked that there are no risks and the other wrote some", () => {
    const none: RiskData = { noRisks: true, risks: [] };
    expect(merge(risk("Fire"), () => ({ noRisks: true }), risk("Fire", "Rain")).clashes).toEqual(["No notable risks"]);
    expect(merge(risk("Fire"), add("Rain"), none)).toMatchObject({ risks: ["Rain"], clashes: ["No notable risks"], merged: { noRisks: true } });
    expect(merge(risk("Fire"), () => ({}), none)).toMatchObject({ risks: [], clashes: [] });
    expect(merge(risk("Fire"), () => ({ noRisks: true }), { ...risk("Fire"), contingencies: "Tent" }).clashes).toEqual([]);
  });

  test("keeps the contingencies typed, or takes theirs", () => {
    const theirs = { ...risk("Fire"), contingencies: "Tent" };
    expect(merge(risk("Fire"), () => ({}), theirs).merged.contingencies).toBe("Tent");
    expect(merge(risk("Fire"), () => ({ contingencies: "Hall" }), theirs)).toMatchObject({ merged: { contingencies: "Hall" }, clashes: ["Contingencies"] });
  });
});

describe("a Finance form someone else saved while it was open", () => {
  const budget = (...lines: [string, number][]): FinanceData => ({ income: [], expenses: lines.map(([label, amount]) => ({ label, amount })) });
  const merge = (saved: FinanceData, edit: (draft: FinanceDraft) => Partial<FinanceDraft>, latest: FinanceData) => {
    const draft = financeDraftFrom(saved);
    const { draft: merged, clashes } = mergeFinance({ ...draft, ...edit(draft) }, saved, latest);
    return { expenses: financeDataFrom(merged).expenses.filter((l) => l.label || l.amount).map((l) => `${l.label} ${l.amount}`), clashes: clashes.map((c) => c.label) };
  };
  const amount = (label: string, to: string) => (draft: FinanceDraft) => ({ expenses: draft.expenses.map((l) => (l.label === label ? { ...l, amount: to } : l)) });

  test("has both people's lines, and one of each of two the same", () => {
    expect(merge(budget(["Hall", 100], ["Food", 50]), amount("Hall", "120"), budget(["Hall", 100], ["Food", 60]))).toEqual({ expenses: ["Hall 120", "Food 60"], clashes: [] });
    expect(merge(budget(["Bus", 10], ["Bus", 10]), () => ({}), budget(["Bus", 10]))).toEqual({ expenses: ["Bus 10"], clashes: [] });
  });

  test("keeps both amounts for a line both changed, and says so", () => {
    expect(merge(budget(["Hall", 100]), amount("Hall", "120"), budget(["Hall", 90]))).toEqual({ expenses: ["Hall 120", "Hall 90"], clashes: ["Expenses"] });
  });

  test("doesn't take an amount typed another way for a change", () => {
    expect(merge(budget(["Hall", 100]), amount("Hall", "100.00"), budget(["Hall", 90]))).toEqual({ expenses: ["Hall 90"], clashes: [] });
  });
});

describe("a saved form arriving", () => {
  const arrive = (open: Parameters<typeof receiveSaved<FinanceDraft, FinanceData>>[0], latest: FinanceData, savedAt: number | null, sent?: unknown) =>
    receiveSaved(open, latest, savedAt, sent, financeDraftFrom, mergeFinance);
  const hall = (amount: number): FinanceData => ({ income: [], expenses: [{ label: "Hall", amount }] });
  const typed = (form: ReturnType<typeof arrive>, amount: string) => ({
    ...form,
    draft: { ...form.draft, expenses: form.draft.expenses.map((l) => ({ ...l, amount })) },
  });

  test("opens the form, and the same version again leaves the edits", () => {
    const open = typed(arrive(undefined, hall(1), 5), "2");
    expect(arrive(open, hall(1), 5)).toBe(open);
  });

  test("is not taken for someone else's when it was sent from here, whatever was typed since", () => {
    const open = typed({ ...arrive(undefined, hall(1), 5), clashes: [{ label: "Expenses", note: "" }] }, "3");
    const now = arrive(open, { expenses: [{ amount: 2, label: "Hall" }], income: [] }, 6, hall(2));
    expect(now).toMatchObject({ draft: open.draft, clashes: [], savedAt: 6 });
  });

  test("keeps an unanswered clash through a later save of something else", () => {
    const first = arrive(typed(arrive(undefined, hall(1), 5), "2"), hall(3), 6);
    expect(first.clashes.map((c) => c.label)).toEqual(["Expenses"]);
    const second = arrive(first, { ...hall(3), spreadsheetUrl: "https://x.test" }, 7);
    expect(second.clashes.map((c) => c.label)).toEqual(["Expenses"]);
    expect(second.draft.spreadsheetUrl).toBe("https://x.test");
  });
});
