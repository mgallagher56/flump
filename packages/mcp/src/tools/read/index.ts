import type { DefinedFlumpTool } from "../../define-tool.js";
import { getBalanceHistory } from "./getBalanceHistory.js";
import { getBudgetSummary } from "./getBudgetSummary.js";
import { getDataCoverage } from "./getDataCoverage.js";
import { getDebtOverview } from "./getDebtOverview.js";
import { getFinancialSnapshot } from "./getFinancialSnapshot.js";
import { getPayHistory } from "./getPayHistory.js";
import { getProfileAndPlan } from "./getProfileAndPlan.js";
import { getRetirementPicture } from "./getRetirementPicture.js";
import { getTaxAllowances } from "./getTaxAllowances.js";
import { getTaxYearPosition } from "./getTaxYearPosition.js";
import { getYearHistory } from "./getYearHistory.js";
import { getYearPlan } from "./getYearPlan.js";
import { listAccounts } from "./listAccounts.js";
import { listBalances } from "./listBalances.js";
import { listBudgetEntries } from "./listBudgetEntries.js";
import { listBusiness } from "./listBusiness.js";
import { listCheckIns } from "./listCheckIns.js";
import { listHoursLog } from "./listHoursLog.js";
import { listInvoices } from "./listInvoices.js";
import { listSavingsGoals } from "./listSavingsGoals.js";
import { listTaxRecords } from "./listTaxRecords.js";
import { listWorkLog } from "./listWorkLog.js";

/** Read tools (E17-N9 and the 2026-11 re-plan PR B), in the order they are listed to clients. */
export const READ_TOOLS: ReadonlyArray<DefinedFlumpTool> = [
  getFinancialSnapshot,
  getBalanceHistory,
  getDataCoverage,
  listAccounts,
  listBalances,
  listCheckIns,
  listSavingsGoals,
  getBudgetSummary,
  listBudgetEntries,
  getDebtOverview,
  listTaxRecords,
  getTaxYearPosition,
  listWorkLog,
  listInvoices,
  getRetirementPicture,
  getProfileAndPlan,
  listHoursLog,
  getPayHistory,
  listBusiness,
  getTaxAllowances,
  getYearPlan,
  getYearHistory,
];
