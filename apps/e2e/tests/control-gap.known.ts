/**
 * Pairs that sit closer than control-gap.spec.ts allows, on purpose or awaiting an owner call, each
 * with its reason. Keyed as the spec reports them. Remove an entry when its pair is fixed; the spec
 * fails on an entry its page no longer shows. Adding one is a guard change (AGENTS.md section 15).
 */
export const KNOWN_CONTROL_GAPS = {
  '/app/mortgage @390 below: div "Interest rate" -> div "Loan to value"':
    "KpiStrip cards stack 10px apart on a phone (compact density gap); taste call put to the owner 10 Dec 2026",
  '/app/mortgage @390 below: div "Remaining balance" -> div "Loan to value"':
    "KpiStrip cards stack 10px apart on a phone (compact density gap); taste call put to the owner 10 Dec 2026",
  '/app/mortgage-estimates @390 below: div "Essentials without housing" -> div "Debt payments"':
    "KpiStrip cards stack 10px apart on a phone (compact density gap); taste call put to the owner 10 Dec 2026",
  '/app/mortgage-estimates @390 below: div "Take-home pay" -> div "Debt payments"':
    "KpiStrip cards stack 10px apart on a phone (compact density gap); taste call put to the owner 10 Dec 2026",
  '/app/savings @390 below: div#savings-interest "Interest over the next # months" -> div#savings-isa-used "Paid into ISAs this tax year"':
    "KpiStrip cards stack 10px apart on a phone (compact density gap); taste call put to the owner 10 Dec 2026",
  '/app/savings @390 below: div#savings-monthly "Saved each month" -> div#savings-isa-used "Paid into ISAs this tax year"':
    "KpiStrip cards stack 10px apart on a phone (compact density gap); taste call put to the owner 10 Dec 2026",
  '/app/take-home @390 below: div#take-home-pay-before-tax "Monthly pay before tax" -> div#take-home-pension-and-loan "Pension"':
    "KpiStrip cards stack 10px apart on a phone (compact density gap); taste call put to the owner 10 Dec 2026",
  '/app/take-home @390 below: div#take-home-tax-and-ni "Tax and National Insurance" -> div#take-home-pension-and-loan "Pension"':
    "KpiStrip cards stack 10px apart on a phone (compact density gap); taste call put to the owner 10 Dec 2026",
} as const satisfies Record<string, string>;
