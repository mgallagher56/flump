import {
  filterWorkLogEntries,
  listWorkLogClients,
  WORK_LOG_ALL_CLIENTS,
  workLogClientFilterValue,
} from "@flump/finance-engine/invoicing";
import type {
  InvoicingPageWorkLogEntry,
  WorkLogBilledFilter,
  WorkLogNarrowing,
} from "@flump/finance-engine/invoicing";

export interface WorkLogFilterValues extends Required<WorkLogNarrowing> {
  billed: WorkLogBilledFilter;
  searchText: string;
}

export const NO_WORK_LOG_FILTERS: WorkLogFilterValues = {
  billed: "all",
  searchText: "",
  client: WORK_LOG_ALL_CLIENTS,
  fromDate: "",
  toDate: "",
};

export function filterWorkLog<T extends InvoicingPageWorkLogEntry>(
  entries: ReadonlyArray<T>,
  { billed, searchText, client, fromDate, toDate }: WorkLogFilterValues,
): Array<T> {
  return filterWorkLogEntries(entries, billed, searchText, {
    client: workLogClientFilterValue(client, listWorkLogClients(entries)),
    fromDate,
    toDate,
  });
}
