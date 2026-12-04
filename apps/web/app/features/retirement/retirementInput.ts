/**
 * The retirement route's mapping into the shared engine builder. It lives in the engine's
 * Retirement plan page (`retirement-page.ts`, E12 S21), so the mobile app maps the same saved data
 * the same way; re-exported here under web's names.
 */
export {
  isRetirementSelfEmployed as isSelfEmployedFromLoader,
  retirementArgsFromSaved as retirementArgsFromLoader,
  retirementWorkplaceSalaryNotSet as workplaceSalaryNotSetFromLoader,
} from "@flump/finance-engine/retirement";
export type { RetirementSavedData as RetirementLoaderData } from "@flump/finance-engine/retirement";
