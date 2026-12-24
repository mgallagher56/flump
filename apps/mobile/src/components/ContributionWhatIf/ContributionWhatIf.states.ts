import {
  contributionChangeYearly,
  getUkTaxYearContext,
  selectContributionChange,
  selectOwnContributionChange,
  selectPensionPageFromRows,
} from "@flump/finance-engine/pension";
import type { PensionProfile } from "@flump/finance-engine/pension";
import type { ContributionWhatIfProps } from "./ContributionWhatIf";

const noop = () => {};
/** The check-in tests' clock: 20 November 2026, in the 2026/27 tax year. */
const TODAY = new Date("2026-11-20T12:00:00Z");
const RATES = getUkTaxYearContext(TODAY);
const PROFILE_LINK = { label: "Edit pay details", onPress: noop };

/** The home owner (personas.ts HOMEOWNER): £58,000 at 8% and 5%, net pay, England. */
const OWNER: PensionProfile = {
  employmentType: "employed",
  annualSalary: 58_000,
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
  pensionPercent: 8,
  pensionEmployerPercent: 5,
  isSalarySacrifice: false,
};

/** A self-employed person on £60,000 in England. */
const OWN_FACTS = selectPensionPageFromRows({
  accounts: [],
  details: [],
  profile: { employmentType: "self-employed", annualSalary: 60_000, taxRegion: "ENGLAND" },
  today: TODAY,
}).takeHomeFacts;

/** The engine's what-if for a household at a contribution, as the screen works it out. */
const changeFor = (profile: PensionProfile, to: number, on: Date = TODAY) => {
  const page = selectPensionPageFromRows({ accounts: [], details: [], profile, today: on });
  const { annualSalary, employeePercent } = page.facts;
  return selectContributionChange(
    page.takeHomeFacts,
    contributionChangeYearly(annualSalary, to, employeePercent),
    { now: on },
  );
};

const base = { onContributionChange: noop, ratesContext: RATES, profileLink: PROFILE_LINK };

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const contributionWhatIfStates = {
  /** The home owner up to 10%: a higher-rate taxpayer's relief. */
  raised: {
    ...base,
    contribution: 10,
    inputHelper: "About £483 a month. Edited. Not saved.",
    change: changeFor(OWNER, 10),
  },
  /** Self-employed: £200 to £400 a month from their own bank account, with the top-up. */
  ownPayments: {
    ...base,
    unit: "pounds",
    contribution: 400,
    inputHelper:
      "Before the provider's top-up. That makes £500 a month with it. Edited. Not saved.",
    change: selectOwnContributionChange(OWN_FACTS, 200, 400, { now: TODAY }),
  },
  /** Down to 5.5%: take-home rises and the pension falls. */
  lowered: {
    ...base,
    contribution: 5.5,
    inputHelper: "About £266 a month. Edited. Not saved.",
    change: changeFor(OWNER, 5.5),
  },
  /** At the saved rate: "No change". */
  saved: {
    ...base,
    contribution: 8,
    inputHelper: "About £387 a month.",
    change: changeFor(OWNER, 8),
  },
  /** Facts missing: what to add, in place of a figure. */
  missing: {
    ...base,
    contribution: 3,
    change: changeFor({ employmentType: "employed", annualSalary: 40_000 }, 3),
  },
  /** A Scottish taxpayer in 2027/28, a year with no Scottish rates: the refusal line. */
  refused: {
    ...base,
    contribution: 10,
    change: changeFor({ ...OWNER, taxRegion: "SCOTLAND" }, 10, new Date("2027-06-01T12:00:00Z")),
  },
  /** A typed figure the input cannot take. */
  invalid: {
    ...base,
    contribution: 10.3,
    inputError: "Enter a percentage from 0 to 40 in steps of 0.5.",
    change: changeFor(OWNER, 8),
  },
} satisfies Record<string, ContributionWhatIfProps>;
