import type { ChangeHandlers } from "../changes/change-registry";
import { workLogHandler } from "../modules/invoicing/work-log-change.handler";

/** The real change handlers, as app.module.ts maps them, for specs that build ImportsService. */
export const CHANGE_HANDLERS_FOR_TESTS: ChangeHandlers = { work_log: workLogHandler };
