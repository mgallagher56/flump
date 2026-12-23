import type { TaxRecordListProps } from "./TaxRecordList";

const noop = () => undefined;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const taxRecordListStates = {
  /** Rent in and mortgage interest out, each monthly, and a one-off repair with pence. */
  rental: {
    onOpen: noop,
    records: [
      {
        id: "rent",
        name: "Flat rent",
        source: "rental",
        type: "income",
        category: "rental_income",
        amount: 1500,
        frequency: "monthly",
        date: "2026-04-06",
        endDate: null,
        hasReceipt: false,
      },
      {
        id: "interest",
        name: "Mortgage interest",
        source: "rental",
        type: "expense",
        category: "mortgage_interest",
        amount: 900,
        frequency: "monthly",
        date: "2026-04-06",
        endDate: "2027-03-06",
        hasReceipt: true,
      },
      {
        id: "boiler",
        name: "Boiler repair",
        source: "rental",
        type: "expense",
        category: "repairs_maintenance",
        amount: 245.5,
        frequency: "one-off",
        date: "2026-11-02",
        endDate: null,
        hasReceipt: false,
      },
    ],
  },
  /** A record saved before categories were checked: its id stands in for a name. */
  unlisted: {
    onOpen: noop,
    records: [
      {
        id: "old",
        name: "Old record",
        source: "self-employed",
        type: "income",
        category: "consulting",
        amount: 2000,
        frequency: "annual",
        date: "2026-05-01",
        endDate: null,
        hasReceipt: false,
      },
    ],
  },
} satisfies Record<string, TaxRecordListProps>;
