import type { ChangeHandlers } from "../changes/change-registry";
import { budgetEntryHandler } from "../modules/budget/budget-entry-change.handler";
import { workLogHandler } from "../modules/invoicing/work-log-change.handler";
import { taxRecordHandler } from "../modules/tax/tax-record-change.handler";

/** The real change handlers, as app.module.ts maps them, for specs that build ImportsService. */
export const CHANGE_HANDLERS_FOR_TESTS: ChangeHandlers = {
  work_log: workLogHandler,
  tax_record: taxRecordHandler,
  budget_entry: budgetEntryHandler,
};
