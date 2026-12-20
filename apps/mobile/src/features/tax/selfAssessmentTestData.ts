/**
 * Tests only: tax records, accounts and profiles as the API answers them for Self Assessment (E12
 * S13), the same cases as web's `TaxContainer.characterisation.test.tsx`, so the phone's figures
 * can be compared with web's pinned ones. Ids are UUIDs, as the contract reads them.
 */
import type { TaxRecordDto, UserProfileResponse } from "@flump/api-contract";

/** A record as `GET /tax-records` answers it. */
export const taxRecord = (over: Partial<TaxRecordDto> & { id: string }): TaxRecordDto => ({
  userId: "user-1",
  name: "Record",
  source: "self-employed",
  type: "income",
  category: "self_employed_income",
  amount: 100,
  frequency: "monthly",
  date: "2026-04-06",
  endDate: null,
  notes: null,
  receiptFilename: null,
  receiptMimeType: null,
  receiptDriveFileId: null,
  accountId: null,
  hasReceipt: false,
  createdAt: "2026-04-06T09:00:00.000Z",
  updatedAt: "2026-04-06T09:00:00.000Z",
  ...over,
});

/** A profile with Self Assessment on, as `GET /user-profile` answers it (the fields read). */
export const profileWith = (facts: Partial<UserProfileResponse>) => ({
  onboardingCompleted: true,
  enabledPages: ["accounts", "budget", "debt", "savings", "pension", "mortgage", "tax"],
  dashboardWidgets: ["netWorth"],
  updatedAt: "2026-11-01T09:00:00.000Z",
  ...facts,
});

/** Self-employed in England with no salary saved: the salary is not PAYE pay. */
export const SELF_EMPLOYED = profileWith({
  employmentType: "self-employed",
  annualSalary: null,
  taxRegion: "ENGLAND",
});

/** Web's `EMPLOYED`: £60,000 through PAYE in England. */
export const EMPLOYED = profileWith({
  employmentType: "employed",
  annualSalary: 60_000,
  taxRegion: "ENGLAND",
});

export const IDS = {
  trading: "00000000-0000-4000-8000-000000000001",
  rent: "00000000-0000-4000-8000-000000000002",
  interest: "00000000-0000-4000-8000-000000000003",
  rentB: "00000000-0000-4000-8000-000000000004",
  expense: "00000000-0000-4000-8000-000000000005",
  flatA: "00000000-0000-4000-8000-0000000000a1",
  flatB: "00000000-0000-4000-8000-0000000000b1",
} as const;

/** £2,000 a month of self-employed income from 6 April 2026: £24,000 in 2026/27, no expenses. */
export const TRADING = [
  taxRecord({ id: IDS.trading, name: "Design work", amount: 2000, frequency: "monthly" }),
];

/** Web's `RENT`: £1,500 a month of rent and £900 a month of mortgage interest, unlinked. */
const RENT = [
  taxRecord({
    id: IDS.rent,
    name: "Flat rent",
    source: "rental",
    category: "rental_income",
    amount: 1500,
  }),
  taxRecord({
    id: IDS.interest,
    name: "Mortgage interest",
    source: "rental",
    type: "expense",
    category: "mortgage_interest",
    amount: 900,
  }),
];

/** An account as `GET /accounts` answers it (the fields the shares read). */
const rentalProperty = (id: string, name: string, sharePercent: number) => ({
  id,
  name,
  type: "Property",
  accountSubtype: "rental",
  ownership: "joint",
  sharePercent,
  balance: 200_000,
});

const FLAT_A = rentalProperty(IDS.flatA, "Flat A", 50);
const FLAT_B = rentalProperty(IDS.flatB, "Flat B", 25);

/**
 * Web's "shares differ": RENT unlinked (counted in full, as a record added on the phone is) beside
 * £1,000 a month linked to Flat B at 25%, with two rental properties of different shares.
 */
export const SHARES_DIFFER = {
  records: [
    ...RENT,
    taxRecord({
      id: IDS.rentB,
      name: "Flat B rent",
      source: "rental",
      category: "rental_income",
      amount: 1000,
      accountId: IDS.flatB,
    }),
  ],
  accounts: [FLAT_A, FLAT_B],
};
