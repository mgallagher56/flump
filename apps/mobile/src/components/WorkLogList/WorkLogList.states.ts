import type { InvoicingPageWorkLogEntry } from "@flump/finance-engine/invoicing";
import type { WorkLogListProps } from "./WorkLogList";

const noop = () => undefined;

const UNBILLED_ENTRY: InvoicingPageWorkLogEntry = {
  id: "22222222-2222-4222-8222-222222222201",
  date: "2026-11-18",
  description: "Frontend accessibility pass",
  hoursWorked: 10,
  hourlyRate: 62.5,
  amount: 625,
  clientName: "Britannia Media Ltd",
  invoiceId: null,
  updatedAt: "2026-11-18T17:00:00.000Z",
};

const NO_CLIENT_ENTRY: InvoicingPageWorkLogEntry = {
  id: "22222222-2222-4222-8222-222222222202",
  date: "2026-11-19",
  description: "Backend contract wiring",
  hoursWorked: 2.5,
  hourlyRate: 80,
  amount: 200,
  clientName: null,
  invoiceId: null,
  updatedAt: "2026-11-19T17:00:00.000Z",
};

const BILLED_ENTRY: InvoicingPageWorkLogEntry = {
  id: "22222222-2222-4222-8222-222222222203",
  date: "2026-11-05",
  description: "Locked billed entry",
  hoursWorked: 5,
  hourlyRate: 80,
  amount: 400,
  clientName: "Albion Retail",
  invoiceId: "33333333-3333-4333-8333-333333333301",
  updatedAt: "2026-11-05T17:00:00.000Z",
};

export const workLogListStates = {
  empty: {
    entries: [],
    billedFilter: "all",
    onBilledFilterChange: noop,
    searchText: "",
    onSearchTextChange: noop,
    onEdit: noop,
    onDelete: noop,
  },
  mixedRows: {
    entries: [UNBILLED_ENTRY, NO_CLIENT_ENTRY, BILLED_ENTRY],
    billedFilter: "all",
    onBilledFilterChange: noop,
    searchText: "",
    onSearchTextChange: noop,
    onEdit: noop,
    onDelete: noop,
  },
  withNotes: {
    entries: [
      { ...UNBILLED_ENTRY, notes: "Checked every form.\nFixed two labels." },
      NO_CLIENT_ENTRY,
    ],
    billedFilter: "all",
    onBilledFilterChange: noop,
    searchText: "",
    onSearchTextChange: noop,
    onEdit: noop,
    onDelete: noop,
  },
  offline: {
    entries: [UNBILLED_ENTRY, BILLED_ENTRY],
    billedFilter: "all",
    onBilledFilterChange: noop,
    searchText: "",
    onSearchTextChange: noop,
    offline: true,
    onEdit: noop,
    onDelete: noop,
  },
  selecting: {
    entries: [UNBILLED_ENTRY, NO_CLIENT_ENTRY, BILLED_ENTRY],
    billedFilter: "all",
    onBilledFilterChange: noop,
    searchText: "",
    onSearchTextChange: noop,
    onEdit: noop,
    onDelete: noop,
    selectedIds: [UNBILLED_ENTRY.id],
    onToggleSelect: noop,
  },
  selectionFull: {
    entries: [UNBILLED_ENTRY, NO_CLIENT_ENTRY],
    billedFilter: "all",
    onBilledFilterChange: noop,
    searchText: "",
    onSearchTextChange: noop,
    onEdit: noop,
    onDelete: noop,
    selectedIds: [UNBILLED_ENTRY.id],
    onToggleSelect: noop,
    selectionFull: true,
  },
  /**
   * A phone that keeps changes (11 December 2026): one row added and one changed on the phone and
   * not sent yet, each saying so with no Delete or checkbox; the third row is as ever.
   */
  notSent: {
    entries: [
      { ...UNBILLED_ENTRY, id: "local-22222222-2222-4222-8222-222222222299" },
      NO_CLIENT_ENTRY,
      BILLED_ENTRY,
    ],
    billedFilter: "all",
    onBilledFilterChange: noop,
    searchText: "",
    onSearchTextChange: noop,
    onEdit: noop,
    onDelete: noop,
    selectedIds: [],
    onToggleSelect: noop,
    notSent: new Set(["local-22222222-2222-4222-8222-222222222299", NO_CLIENT_ENTRY.id]),
  },
  /** Offline on a phone that keeps changes: Edit stays, Delete (which needs the connection) goes. */
  offlineKeepsEdits: {
    entries: [UNBILLED_ENTRY, NO_CLIENT_ENTRY],
    billedFilter: "all",
    onBilledFilterChange: noop,
    searchText: "",
    onSearchTextChange: noop,
    onEdit: noop,
    notSent: new Set([NO_CLIENT_ENTRY.id]),
  },
  moreThanEight: {
    entries: Array.from({ length: 10 }, (_, idx) => ({
      ...UNBILLED_ENTRY,
      id: `22222222-2222-4222-8222-22222222221${idx}`,
      description: `Entry ${idx + 1}`,
    })),
    billedFilter: "all",
    onBilledFilterChange: noop,
    searchText: "",
    onSearchTextChange: noop,
    onEdit: noop,
    onDelete: noop,
  },
} satisfies Record<string, WorkLogListProps>;
