import { SPLIT_BILL_ENTRY } from "@flump/copy/splitBill";
import {
  STUDENT_LOAN_PENSION_ENTRY,
  STUDENT_LOAN_PENSION_SWITCH,
} from "@flump/copy/studentLoanPension";
import type { IconName } from "../components/Icon/iconNames";
import type { IconTileTone } from "../components/IconTile/IconTile.styles";

/**
 * Web's calculator catalogue (`packages/ui/src/tools/toolCatalog.ts`, `TOOL_CATALOGUE`) as plain
 * data, since the app does not depend on the shared UI package (E12 S14): each tool's slug, its one name, the
 * line under it, its money domain and its icon, in web's order. Web's `mobileToolsParity.test.tsx`
 * pins every field to web's own, as `mobileNavParity.test.tsx` pins `navItems.ts`. The icon is the
 * app's name for the same glyph (web's `building` is the `building-2` stamp, as `TOOL_ICONS` maps).
 */

/** The money domain a tool belongs to, which picks its tile's colour. */
export type ToolDomain = "debt" | "budget" | "mortgage" | "pay" | "tax";

interface ToolItem {
  /** Web's slug: the deep link `flump://calculators/<slug>` and the website's `/tools/<slug>`. */
  readonly slug: string;
  readonly title: string;
  readonly description: string;
  readonly domain: ToolDomain;
  readonly icon: IconName;
}

/** Every tool built, open or closed. */
const ALL_TOOL_ITEMS = [
  {
    slug: "uk-debt-snowball-vs-avalanche-calculator",
    title: "Debt payoff methods compared",
    description:
      "Compare total interest and the time to pay off when paying the highest rate first (avalanche) or the smallest balance first (snowball).",
    domain: "debt",
    icon: "layers",
  },
  {
    slug: "0-percent-balance-transfer-payoff-calculator",
    title: "When a 0% balance transfer ends",
    description:
      "Estimate the monthly payment that pays off a transferred balance before the 0% deal ends.",
    domain: "debt",
    icon: "credit-card",
  },
  {
    slug: "overdraft-cost-and-payoff-calculator",
    title: "Overdraft interest cost calculator",
    description:
      "Estimate a year's interest on an arranged overdraft from the balance and rate you enter.",
    domain: "debt",
    icon: "wallet",
  },
  {
    slug: "split-a-bill-calculator",
    ...SPLIT_BILL_ENTRY,
    domain: "budget",
    icon: "receipt",
  },
  {
    slug: "childcare-cost-calculator",
    title: "Childcare cost calculator",
    description:
      "Estimate what childcare for one child costs a month after funded hours and Tax-Free Childcare.",
    domain: "budget",
    icon: "users",
  },
  {
    slug: "child-benefit-calculator",
    title: "Child Benefit calculator",
    description: "Estimate what Child Benefit pays a year and the charge on higher incomes.",
    domain: "budget",
    icon: "banknote",
  },
  {
    slug: "mortgage-overpayment-vs-isa-calculator",
    title: "Mortgage overpayment or Stocks and Shares ISA",
    description:
      "Compare the interest saved by overpaying with what the same money might earn in an ISA.",
    domain: "mortgage",
    icon: "house",
  },
  {
    slug: "uk-student-loan-overpay-or-invest-calculator",
    title: "Student loan repayment calculator",
    description:
      "Estimate whether a Plan 1, 2, 4 or 5 student loan is paid off or written off first.",
    domain: "pay",
    icon: "graduation-cap",
  },
  {
    slug: "student-loan-or-pension-calculator",
    ...STUDENT_LOAN_PENSION_ENTRY,
    domain: "pay",
    icon: "graduation-cap",
  },
  {
    slug: "uk-pay-rise-take-home-calculator",
    title: "What you keep from a pay rise",
    description:
      "Estimate how much of a pay rise you keep after Income Tax, National Insurance, student loan and the Child Benefit charge.",
    domain: "pay",
    icon: "pound-sterling",
  },
  {
    slug: "section-24-landlord-tax-calculator",
    title: "Section 24 landlord tax calculator",
    description:
      "Estimate buy-to-let tax under Section 24, including the tax credit for mortgage interest.",
    domain: "tax",
    icon: "building-2",
  },
  {
    slug: "uk-100k-tax-trap-calculator",
    title: "Pensions and income above £100,000",
    description:
      "Estimate how a pension contribution changes adjusted net income, the Personal Allowance and take-home pay.",
    domain: "tax",
    icon: "percent",
  },
] as const satisfies ReadonlyArray<ToolItem>;

export type ToolSlug = (typeof ALL_TOOL_ITEMS)[number]["slug"];

/** The tools people can open. A closed one is in no list and `findTool` does not know it. */
export const TOOL_ITEMS: ReadonlyArray<(typeof ALL_TOOL_ITEMS)[number]> = ALL_TOOL_ITEMS.filter(
  ({ slug }) => slug !== "student-loan-or-pension-calculator" || STUDENT_LOAN_PENSION_SWITCH.open,
);

/** Web's `ICON_TILE_DOMAIN_TONE` for the tool domains: debt apricot, never rose (S14). */
export const TOOL_DOMAIN_TONE = {
  debt: "apricot",
  budget: "rose",
  mortgage: "teal",
  pay: "rose",
  tax: "violet",
} as const satisfies Record<ToolDomain, IconTileTone>;

export const findTool = (slug: string): (typeof TOOL_ITEMS)[number] | undefined =>
  TOOL_ITEMS.find((tool) => tool.slug === slug);

/** The website's page for a tool, with its guide and common questions (S14 ruling 3). */
export const toolWebRoute = (slug: string) => `/tools/${slug}`;
