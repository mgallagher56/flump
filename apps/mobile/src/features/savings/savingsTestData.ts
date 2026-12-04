/**
 * Tests only: the savings rows of `apps/e2e/support/personas.ts` (and the fixture server's `owner`
 * and `renter` scenarios) on the households the Debt and Budget tests use, whose savings rows leave
 * out the persona's rates and monthly amounts. Home owner: easy access savings of £7,600 at 4% with
 * £200 a month and a Cash ISA of £10,000 at 4.2% with £100 a month. Renter: easy access savings of
 * £3,200 at 4% with £150 a month. The clock is the check-in tests' (20 November 2026).
 */
import { renterHousehold } from "../budget/budgetTestData";
import type { Household } from "../check-in/checkInTestData";
import { ownerHousehold } from "../mortgage/mortgageTestData";

const PERSONA_SAVINGS: Readonly<
  Record<string, { interestRate: number; monthlyContribution: number }>
> = {
  "Easy access savings": { interestRate: 4, monthlyContribution: 200 },
  "Cash ISA": { interestRate: 4.2, monthlyContribution: 100 },
};

export function savingsOwnerHousehold(): Household {
  return ownerHousehold({
    accounts: (accounts) => accounts.map((a) => ({ ...a, ...(PERSONA_SAVINGS[a.name] ?? {}) })),
  });
}

export function savingsRenterHousehold(): Household {
  const h = renterHousehold();
  return {
    ...h,
    accounts: h.accounts.map((a) =>
      a.name === "Easy access savings" ? { ...a, interestRate: 4, monthlyContribution: 150 } : a,
    ),
  };
}
