import { WORK_LOG_ALL_CLIENTS, WORK_LOG_NO_CLIENT } from "@flump/finance-engine/invoicing";
import type { WorkLogFiltersProps } from "./WorkLogFilters";

const noop = () => undefined;
const choices = { clients: ["Albion Retail", "Britannia Media Ltd"], hasNoClient: true };

export const workLogFiltersStates = {
  allWork: {
    value: { client: WORK_LOG_ALL_CLIENTS, fromDate: "", toDate: "" },
    choices,
    onChange: noop,
  },
  noClientSet: {
    value: { client: WORK_LOG_NO_CLIENT, fromDate: "2026-11-01", toDate: "2026-11-30" },
    choices,
    onChange: noop,
  },
  reversedRange: {
    value: { client: "Albion Retail", fromDate: "2026-11-30", toDate: "2026-11-01" },
    choices,
    onChange: noop,
  },
} satisfies Record<string, WorkLogFiltersProps>;
