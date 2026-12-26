export type BankFormMode = "none" | "add" | "edit";

/**
 * The bank form to show. An account being edited can be deleted on another device, and its form and Cancel button go
 * with its card: nothing is being edited any more, so the other accounts' buttons work again.
 */
export const openBankForm = (
  mode: BankFormMode,
  editingId: string | null,
  accounts: readonly { id: string }[] | null | undefined
): BankFormMode => (mode === "edit" && accounts && !accounts.some(({ id }) => id === editingId) ? "none" : mode);
