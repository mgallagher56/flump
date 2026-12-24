import { EXAMPLE_DETAILS } from "@flump/copy/example";
import type { ExampleId } from "@flump/copy/example";
import { formatCurrency } from "@flump/format";
import { EXAMPLE_PEOPLE, householdAccounts, householdFacts } from "./people.js";

export interface ExampleDetail {
  readonly label: string;
  readonly value: string;
}

const pounds = (amount: number) => formatCurrency(amount, "GBP");

/** One line, or none for a figure the example does not have. */
const line = (
  label: string,
  amount: number | null | undefined,
  say: (amount: string) => string = (text) => text,
): Array<ExampleDetail> => (amount ? [{ label, value: say(pounds(amount)) }] : []);

/** The figures the switch shows for an example, each read from the example itself. */
export function exampleDetails(id: ExampleId): Array<ExampleDetail> {
  const { household } = EXAMPLE_PEOPLE[id];
  const facts = householdFacts(household);
  const accounts = householdAccounts(household);
  const held = (...types: ReadonlyArray<string>) =>
    accounts.reduce((sum, a) => (types.includes(a.type) ? sum + a.balance : sum), 0);
  const { aYear, aMonth, owed } = EXAMPLE_DETAILS;
  return [
    ...line(EXAMPLE_DETAILS.salary, facts.annualSalary, aYear),
    ...line(EXAMPLE_DETAILS.takeHome, facts.monthlyTakeHome, aMonth),
    ...line(
      EXAMPLE_DETAILS.rent,
      facts.housingStatus === "renting" ? facts.monthlyHousingCost : null,
      aMonth,
    ),
    ...line(EXAMPLE_DETAILS.home, held("Property")),
    ...line(EXAMPLE_DETAILS.mortgage, held("Mortgage"), owed),
    ...line(EXAMPLE_DETAILS.savings, held("Saving")),
    ...line(EXAMPLE_DETAILS.pension, held("Pension")),
    ...line(
      held("Loan") > 0 ? EXAMPLE_DETAILS.cardAndLoan : EXAMPLE_DETAILS.card,
      held("Credit Card", "Loan"),
      owed,
    ),
  ];
}
