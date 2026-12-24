import type { FinanceData, FinanceLine, RiskData, RiskRow } from "../../../shared/eventRequests";

export type RiskDraft = { noRisks: boolean; risks: (RiskRow & { key: string })[]; contingencies: string };

let nextKey = 0;
const newKey = () => `row-${nextKey++}`;

export const blankRisk = (): RiskRow & { key: string } => ({ key: newKey(), description: "" });

export const riskDraftFrom = (data: RiskData | undefined): RiskDraft => ({
  noRisks: data?.noRisks ?? false,
  risks: (data?.risks.length ? data.risks : [{ description: "" }]).map((row) => ({
    ...row,
    key: newKey(),
  })),
  contingencies: data?.contingencies ?? "",
});

export const riskDataFrom = (draft: RiskDraft): RiskData => ({
  noRisks: draft.noRisks,
  risks: draft.risks.map(({ key, ...row }) => {
    void key;
    return row;
  }),
  ...(draft.contingencies.trim() ? { contingencies: draft.contingencies } : {}),
});

export type LineDraft = { key: string; label: string; amount: string };

export type FinanceDraft = { income: LineDraft[]; expenses: LineDraft[]; spreadsheetUrl: string };

export const line = (l?: FinanceLine): LineDraft => ({
  key: newKey(),
  label: l?.label ?? "",
  amount: l ? String(l.amount) : "",
});

export const financeDraftFrom = (data: FinanceData | undefined): FinanceDraft => ({
  income: (data?.income ?? []).map(line),
  expenses: (data?.expenses.length ? data.expenses : [undefined]).map(line),
  spreadsheetUrl: data?.spreadsheetUrl ?? "",
});

export const financeDataFrom = (draft: FinanceDraft): FinanceData => {
  const lines = (rows: LineDraft[]) =>
    rows.map((r) => ({ label: r.label, amount: r.amount.trim() ? Number(r.amount) : 0 }));
  return {
    income: lines(draft.income),
    expenses: lines(draft.expenses),
    ...(draft.spreadsheetUrl.trim() ? { spreadsheetUrl: draft.spreadsheetUrl } : {}),
  };
};
