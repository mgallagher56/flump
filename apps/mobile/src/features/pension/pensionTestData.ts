/**
 * Tests only: the households the Pension screen's tests read (E12 S12), as the API answers them.
 * The home owner and the pension-only household are `apps/e2e/support/personas.ts`'s, the same rows
 * as the fixture server's `owner` and `pension-only` scenarios; the others are web's
 * `PensionContainer.characterisation.test.tsx` households, so the phone is checked against the
 * figures web pins. The clock is the check-in tests' (20 November 2026, tax year 2026/27).
 */
import type { AccountListResponse, UserProfileResponse } from "@flump/api-contract";
import { renterHousehold } from "../budget/budgetTestData";
import { household } from "../check-in/checkInTestData";
import type { Household } from "../check-in/checkInTestData";
import { ownerHousehold } from "../mortgage/mortgageTestData";

type Account = AccountListResponse[number];

/** personas.ts `HOMEOWNER.profile`'s pension answers: 8% and 5%, net pay, no student loan. */
const OWNER_PENSION = {
  pensionPercent: 8,
  pensionEmployerPercent: 5,
  isSalarySacrifice: false,
  studentLoanPlans: [],
} satisfies Partial<UserProfileResponse>;

/** The home owner: one £96,000 workplace pot, £58,000 at 8% and 5%. */
export function ownerPensionHousehold(): Household {
  const h = ownerHousehold();
  return { ...h, profile: { ...h.profile, ...OWNER_PENSION } };
}

/**
 * The fixture server's `pension-only`: the renter without the credit card (and the student loan
 * account), one £9,000 pot, £32,000 at 5% and 4% (personas.ts `RENTER.profile`).
 */
export function pensionOnlyHousehold(): Household {
  const h = renterHousehold();
  return {
    ...h,
    accounts: h.accounts.filter((a) => a.type !== "Credit Card"),
    profile: { ...h.profile, pensionEmployerPercent: 4 },
  };
}

/** A household from accounts and a profile laid over the defaults. */
function withProfile(
  seeds: Parameters<typeof household>[0],
  profile: Partial<UserProfileResponse>,
  accounts: (rows: Array<Account>) => Array<Account> = (rows) => rows,
): Household {
  const h = household(seeds);
  return { ...h, accounts: accounts([...h.accounts]), profile: { ...h.profile, ...profile } };
}

/**
 * Web's TAPER: £112,000 by salary sacrifice at 4%, the employer at 6% passing its NI on, a current
 * pot paid into (£200 a month) and a past pot whose £75 no longer counts.
 */
export function taperHousehold(): Household {
  return withProfile(
    [
      {
        name: "Workplace pot",
        type: "Pension",
        balance: 150_000.4,
        monthlyContribution: 200,
        nov: 150_000.4,
      },
      { name: "Old pot", type: "Pension", balance: 40_000, monthlyContribution: 75, nov: 40_000 },
    ],
    {
      employmentType: "employed",
      annualSalary: 112_000,
      taxRegion: "ENGLAND",
      pensionPercent: 4,
      pensionEmployerPercent: 6,
      isSalarySacrifice: true,
      isSalarySacrificeEmployerNi: true,
    },
    (rows) => rows.map((a) => (a.name === "Old pot" ? { ...a, isCurrent: false } : a)),
  );
}

/** A self-employed person paying into a SIPP: £250 a month with the top-up, so £200 paid. */
export function selfEmployedHousehold(
  annualSalary: number | null = 60_000,
  monthlyContribution = 250,
): Household {
  return withProfile(
    [{ name: "SIPP", type: "Pension", balance: 30_000, monthlyContribution, nov: 30_000 }],
    { employmentType: "self-employed", annualSalary, taxRegion: "ENGLAND" },
  );
}

/** Web's NEAR: £95,000 with no region saved, 0% and 3%, in the alert band below the taper. */
export function nearTaperHousehold(): Household {
  return withProfile([{ name: "Pot", type: "Pension", balance: 1000, nov: 1000 }], {
    employmentType: "employed",
    annualSalary: 95_000,
    taxRegion: null,
    pensionPercent: 0,
    pensionEmployerPercent: 3,
    isSalarySacrifice: false,
  });
}

/** Web's UNANSWERED: a £40,000 salary with no rates or method, and no pot. */
export function unansweredHousehold(): Household {
  return withProfile([], {
    employmentType: "employed",
    annualSalary: 40_000,
    taxRegion: "ENGLAND",
  });
}

/** Web's NO_SALARY: a £5,000 pot paid £50 a month and no salary, 5% and 3% by salary sacrifice. */
export function noSalaryHousehold(): Household {
  return withProfile(
    [{ name: "Pot", type: "Pension", balance: 5000, monthlyContribution: 50, nov: 5000 }],
    { pensionPercent: 5, pensionEmployerPercent: 3, isSalarySacrifice: true },
  );
}

/** Nothing saved: no pot and no salary. */
export function emptyPensionHousehold(): Household {
  return withProfile([{ name: "Current account", type: "Current", balance: 900, nov: 900 }], {});
}
