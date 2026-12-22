import type { BudgetSetupWizard } from "./BudgetSetupWizard";

export type BudgetSetupWizardComponent = typeof BudgetSetupWizard;

let fetched: BudgetSetupWizardComponent | null = null;

/** The wizard, if its file has arrived since the app opened. */
export const fetchedBudgetSetupWizard = (): BudgetSetupWizardComponent | null => fetched;

/** Fetches the wizard's own file. After a failure the next call asks for it again. */
export const fetchBudgetSetupWizard = async (): Promise<BudgetSetupWizardComponent> => {
  const module = await import("./BudgetSetupWizard");
  fetched = module.BudgetSetupWizard;
  return fetched;
};
