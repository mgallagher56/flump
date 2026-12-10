import type { PayRiseSaved } from "@flump/finance-engine/calculators";
import type { PayPage } from "@flump/finance-engine/pay";

/**
 * The Pay hand-over (E12 S14, ruling 6): opened from Pay, the pay rise tool starts from the saved
 * pay details the Pay screen already holds (web's take-home page seeded its "next £1,000" the same
 * way until 10 December 2026; web's calculator now starts from its examples).
 *
 * The details never travel in the route: a `flump://calculators/<slug>` link can carry anything,
 * so nothing in a URL may be labelled "your saved pay details". Pay leaves them here, in memory,
 * right before it opens the tool, and the tool takes them once as it opens. A cold link, the
 * Calculators list or a second visit finds nothing and starts from web's examples. Nothing is read
 * again, stored or sent, and nothing typed in the tool goes back. The engine turns these details
 * into the tool's values (`payRiseSavedValues`); the tool holds them inside its input limits.
 */

export const PAY_RISE_SLUG = "uk-pay-rise-take-home-calculator";

/** How long a hand-over waits for the tool to open before it is dropped, in milliseconds. */
export const PAY_RISE_HAND_OVER_MS = 10_000;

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

let pending: { saved: PayRiseSaved; at: number } | undefined;

/** The tool's route, with no hand-over in it: the same route the Calculators list opens. */
const PAY_RISE_HREF = {
  pathname: "/calculators/[slug]",
  params: { slug: PAY_RISE_SLUG },
} as const;

/** What `openPayRiseFromPay` needs of the router. */
export interface PayRiseRouter {
  push: (href: typeof PAY_RISE_HREF) => void;
}

/** Pay opens the tool: it leaves its saved details for the tool to take once, then pushes it. */
export function openPayRiseFromPay(router: PayRiseRouter, page: PayPage): void {
  pending = { saved: payRiseHandOver(page), at: Date.now() };
  router.push(PAY_RISE_HREF);
}

/**
 * The hand-over Pay left, if any, without taking it: the tool reads it as it first renders (React
 * may call that more than once) and takes it with `clearPayRiseHandOver` once it has opened. One
 * left longer ago than `PAY_RISE_HAND_OVER_MS` (the tool never opened) is dropped.
 */
export function peekPayRiseHandOver(): PayRiseSaved | undefined {
  if (pending && Date.now() - pending.at > PAY_RISE_HAND_OVER_MS) {
    pending = undefined;
  }
  return pending?.saved;
}

/** The tool has taken the hand-over: the next visit starts from web's examples. */
export function clearPayRiseHandOver(): void {
  pending = undefined;
}
