import type { BudgetEditor } from "./BudgetEditor";

export type BudgetEditorComponent = typeof BudgetEditor;

let fetched: BudgetEditorComponent | null = null;

/** The editor, if its file has arrived since the app opened. */
export const fetchedBudgetEditor = (): BudgetEditorComponent | null => fetched;

/** Fetches the editor's own file. After a failure the next call asks for it again. */
export const fetchBudgetEditor = async (): Promise<BudgetEditorComponent> => {
  const module = await import("./BudgetEditor");
  fetched = module.BudgetEditor;
  return fetched;
};
