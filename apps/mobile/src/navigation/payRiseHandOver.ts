import type { PayRiseSaved } from "@flump/finance-engine/calculators";
import type { PayPage } from "@flump/finance-engine/pay";

/**
 * The Pay hand-over (E12 S14, ruling 6): opened from Pay, the pay rise tool starts from the saved
 * pay details the Pay screen already holds, as web's take-home page seeds "The next £1,000"
 * (`TakeHomeCalculator.tsx`, `useNextPoundScenario`). The details travel in the route's params:
 * nothing is read again, stored or sent, and nothing typed in the tool goes back. Opened from the
 * Calculators list, with no params, the tool starts from web's examples. The engine turns these
 * details into the tool's values (`payRiseSavedValues`).
 */

export const PAY_RISE_SLUG = "uk-pay-rise-take-home-calculator";

/** The route params that carry the hand-over: every value a string, as a route holds them. */
interface PayRiseHandOverParams {
  from: "pay";
  salary: string;
  region: string;
  /** The saved plans, joined with ","; "" for none. */
  loans: string;
  /** "1" for salary sacrifice. */
  sacrifice: "1" | "0";
  pension: string;
  year: string;
}

/**
 * The saved details as web's take-home page hands them to the tool: the saved salary (0 when none),
 * region and plans, the pension percentage, the page's tax year, and salary sacrifice only for an
 * employee, since it is a payroll arrangement (so the tool starts from the same take-home as Pay).
 */
export function payRiseHandOver(page: PayPage): PayRiseSaved {
  const { facts } = page;
  return {
    salary: page.savedSalary,
    taxRegion: facts.taxRegion,
    studentLoanPlans: facts.studentLoanPlans,
    isSalarySacrifice:
      facts.employmentType === "self-employed" ? false : facts.isSalarySacrifice === true,
    pensionPercent: facts.pensionPercent ?? 0,
    taxYear: page.taxYear,
  };
}

/** The tool's route with the hand-over in its params, for `router.push`. */
export function payRiseFromPayHref(page: PayPage) {
  const saved = payRiseHandOver(page);
  const params: PayRiseHandOverParams = {
    from: "pay",
    salary: String(saved.salary),
    region: saved.taxRegion ?? "",
    loans: (saved.studentLoanPlans ?? []).join(","),
    sacrifice: saved.isSalarySacrifice ? "1" : "0",
    pension: String(saved.pensionPercent),
    year: saved.taxYear,
  };
  return { pathname: "/calculators/[slug]", params: { slug: PAY_RISE_SLUG, ...params } } as const;
}

/** The hand-over's params as a route may hold them: any of them missing, or given twice. */
export type PayRiseHandOverRouteParams = Partial<
  Record<keyof PayRiseHandOverParams, string | Array<string>>
>;

const one = (value: string | ReadonlyArray<string> | undefined): string =>
  typeof value === "string" ? value : (value?.[0] ?? "");

/** A number from a param, or 0 when it is missing or not a number. */
const numberFrom = (value: string | ReadonlyArray<string> | undefined): number => {
  const n = Number(one(value));
  return Number.isFinite(n) ? n : 0;
};

/**
 * The saved details back out of the route's params, or undefined when the tool was not opened from
 * Pay (the list, or a `flump://calculators/<slug>` link): it then starts from web's examples.
 */
export function payRiseHandOverFromParams(
  params: PayRiseHandOverRouteParams,
): PayRiseSaved | undefined {
  if (one(params.from) !== "pay") {
    return undefined;
  }
  const loans = one(params.loans);
  return {
    salary: numberFrom(params.salary),
    taxRegion: one(params.region) || null,
    studentLoanPlans: loans ? loans.split(",") : [],
    isSalarySacrifice: one(params.sacrifice) === "1",
    pensionPercent: numberFrom(params.pension),
    taxYear: one(params.year),
  };
}
