import type { FormAnswer, FormAnswers, FormField } from "../../../shared/forms";

export type FormDraft = Record<string, FormAnswer>;

export const emptyDraft = (fields: readonly FormField[], department: string): FormDraft => {
  const draft: FormDraft = {};
  for (const field of fields) {
    if (field.kind === "department" && department) draft[field.key] = department;
    if (field.kind === "yesNo") draft[field.key] = false;
  }
  return draft;
};

const typedAsText = (field: FormField) => field.kind === "money" || field.kind === "number";

export const draftFromAnswers = (
  fields: readonly FormField[],
  answers: FormAnswers
): FormDraft => {
  const draft: FormDraft = { ...emptyDraft(fields, ""), ...answers };
  for (const field of fields) {
    const value = answers[field.key];
    if (typedAsText(field) && typeof value === "number") draft[field.key] = String(value);
  }
  return draft;
};

export const answersFromDraft = (fields: readonly FormField[], draft: FormDraft): FormAnswers => {
  const answers: FormAnswers = { ...draft };
  for (const field of fields) {
    const value = draft[field.key];
    if (typeof value !== "string") continue;
    if (typedAsText(field)) {
      if (value.trim() === "") delete answers[field.key];
      else answers[field.key] = Number(value);
    }
    if (field.kind === "date" && value === "") delete answers[field.key];
    if (field.kind === "dateTime" && (value === "T" || value === "")) delete answers[field.key];
  }
  return answers;
};
