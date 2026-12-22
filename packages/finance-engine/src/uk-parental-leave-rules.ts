/**
 * UK parental leave: the kinds of leave and the weekly rates, as data. THE ONE PLACE TO EDIT when a
 * rate or the law changes (the government's parental leave and pay review was expected to report in
 * January 2027).
 *
 * - A new April rate: add a row to `STATUTORY_LEAVE_WEEKLY_RATES`. When a proposed rate becomes
 *   law, change its status to "in-force" and its source to the instrument or the GOV.UK rates page.
 * - A new kind of leave: add an id and a row to `UK_LEAVE_TYPES`, and its name and limits line to
 *   `LEAVE_TYPE_NAME` in `@flump/copy/parentalLeave`. The sums (`parental-leave-plan.ts`) read only
 *   the rows, so they do not change.
 *
 * Flump never works out whether someone qualifies: these are the most weeks and the amounts the
 * rules give. Every figure was read on its GOV.UK page in December 2026.
 */

export const UK_LEAVE_TYPE_IDS = [
  "maternity",
  "adoption",
  "sharedParental",
  "paternity",
  "maternityAllowance",
] as const;
export type UkLeaveTypeId = (typeof UK_LEAVE_TYPE_IDS)[number];

export interface UkLeaveType {
  /** The most weeks off. */
  maxWeeksOff: number;
  /** The most weeks paid, counted from the first day off. */
  maxWeeksPaid: number;
  /**
   * - "statutory": paid by the employer, taxed as wages. `earningsRelatedWeeks` first weeks at 90%
   *   of average weekly earnings with no upper limit, then the flat rate or 90% if that is lower.
   * - "allowance": Maternity Allowance, claimed from the government. The amount depends on the
   *   person's own National Insurance record, so they type it; it is not taxed.
   */
  pay: { kind: "statutory"; earningsRelatedWeeks: number } | { kind: "allowance" };
  /** The GOV.UK page the figures come from. */
  source: string;
  /** The GOV.UK page on who can get it, linked beside the estimate. */
  eligibility: string;
}

export const UK_LEAVE_TYPES: Readonly<Record<UkLeaveTypeId, UkLeaveType>> = {
  maternity: {
    maxWeeksOff: 52,
    maxWeeksPaid: 39,
    pay: { kind: "statutory", earningsRelatedWeeks: 6 },
    source: "https://www.gov.uk/maternity-pay-leave/pay",
    eligibility: "https://www.gov.uk/maternity-pay-leave/eligibility",
  },
  adoption: {
    maxWeeksOff: 52,
    maxWeeksPaid: 39,
    pay: { kind: "statutory", earningsRelatedWeeks: 6 },
    source: "https://www.gov.uk/adoption-pay-leave/pay",
    eligibility: "https://www.gov.uk/adoption-pay-leave/eligibility",
  },
  // Up to 50 weeks of leave and 37 of pay, between both parents.
  sharedParental: {
    maxWeeksOff: 50,
    maxWeeksPaid: 37,
    pay: { kind: "statutory", earningsRelatedWeeks: 0 },
    source: "https://www.gov.uk/shared-parental-leave-and-pay/what-youll-get",
    // The guide's first page: birth parents and adopters each have an eligibility page under it.
    eligibility: "https://www.gov.uk/shared-parental-leave-and-pay",
  },
  // The 2 weeks: https://www.gov.uk/paternity-pay-leave/leave
  paternity: {
    maxWeeksOff: 2,
    maxWeeksPaid: 2,
    pay: { kind: "statutory", earningsRelatedWeeks: 0 },
    source: "https://www.gov.uk/paternity-pay-leave/pay",
    eligibility: "https://www.gov.uk/paternity-pay-leave/eligibility",
  },
  // Not taxed: HMRC EIM76100 (ITEPA 2003 s.677(1) Table B).
  maternityAllowance: {
    maxWeeksOff: 52,
    maxWeeksPaid: 39,
    pay: { kind: "allowance" },
    source: "https://www.gov.uk/maternity-allowance/what-youll-get",
    eligibility: "https://www.gov.uk/maternity-allowance/eligibility",
  },
};

/** The share of average weekly earnings statutory pay is worked out from: 90%, in every type. */
export const STATUTORY_LEAVE_EARNINGS_SHARE = 0.9;

export interface StatutoryLeaveWeeklyRate {
  /** First day the rate counts from here (ISO date). */
  from: string;
  taxYear: string;
  /** The flat weekly rate, the same for every kind of statutory leave pay. */
  weekly: number;
  /** "proposed": published by the government, not yet law. */
  status: "in-force" | "proposed";
  source: string;
}

/**
 * The flat weekly rate by tax year, oldest first. In 2026 maternity pay moved on 5 April and
 * the others on 6 April (GOV.UK employer rates page, 2026 to 2027); one date is held for all, which
 * can move a day or two of maternity pay by a few pounds at most.
 *
 * Rates, weeks and the method in `parental-leave-plan.ts` signed by an independent Fable decider
 * (`fable-decider`, not the owner) on 22 December 2026.
 */
export const STATUTORY_LEAVE_WEEKLY_RATES: ReadonlyArray<StatutoryLeaveWeeklyRate> = [
  {
    from: "2025-04-06",
    taxYear: "2025/26",
    weekly: 187.18,
    status: "in-force",
    source: "https://www.gov.uk/guidance/rates-and-thresholds-for-employers-2025-to-2026",
  },
  {
    from: "2026-04-06",
    taxYear: "2026/27",
    weekly: 194.32,
    status: "in-force",
    source: "https://www.gov.uk/guidance/rates-and-thresholds-for-employers-2026-to-2027",
  },
  {
    from: "2027-04-06",
    taxYear: "2027/28",
    weekly: 201.11,
    status: "proposed",
    source:
      "https://www.gov.uk/government/publications/benefit-and-pension-rates-2027-to-2028/proposed-benefit-and-pension-rates-2027-to-2028",
  },
];
