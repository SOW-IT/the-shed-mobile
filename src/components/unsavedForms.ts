import { isUnsaved } from "./ui/unsaved";

type Member = {
  name: string;
  email: string;
  metadata: Record<string, string>;
  churchId: string | null;
  notes: string;
};

export const memberUnsaved = (now: Member, saved: Member) =>
  isUnsaved({ ...now, email: now.email.toLowerCase() }, { ...saved, email: saved.email.toLowerCase() });

export const newEventNameUnsaved = (name: string, opened: { name: string; generated: string }) =>
  isUnsaved(name, opened.name) && isUnsaved(name, opened.generated);

export const optionsUnsaved = (texts: string[], saved: string[]) => isUnsaved(texts, saved);

type RequestDraft = { description: string; amount: string; department: string };

export const requestUnsaved = (now: RequestDraft, prefill: RequestDraft | null, openedDepartment: string) =>
  isUnsaved(now, {
    description: prefill?.description ?? "",
    amount: prefill?.amount ?? "",
    department: openedDepartment,
  });
