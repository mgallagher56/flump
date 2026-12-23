import { STUDENT_LOAN_PENSION_ENTRY } from "@flump/copy/studentLoanPension";
import type { DocumentScene } from "@repo/ui/illustration-data";
import { findTool } from "./toolItems";
import type { ToolSlug } from "./toolItems";

/**
 * The calculators page's own order and short words (owner, 23 December 2026). Each tool's full name
 * and line stay in `toolItems.ts`, as web's, and head the tool's own page.
 */

/** The soft colour a section's leading card takes. Debt is violet, never rose. */
export type ToolTint = "teal" | "rose" | "violet" | "sky";

interface ToolEntry {
  readonly slug: ToolSlug;
  /** A shorter name for this page, where the tool's own is long. */
  readonly title?: string;
  /** One short line: what the tool shows. */
  readonly description: string;
}

interface LeadLook {
  readonly picture: DocumentScene;
  readonly tint: ToolTint;
}

type Named<T extends ToolEntry> = T & { readonly title: string };

interface Section<Lead, Row> {
  readonly key: string;
  readonly heading: string;
  /** The tool the section opens with, as a card with a picture. */
  readonly lead: Lead;
  /** The section's other tools, as rows. */
  readonly rest: ReadonlyArray<Row>;
}

export type ToolGroup = Section<Named<ToolEntry & LeadLook>, Named<ToolEntry>>;

const ALL_TOOL_GROUPS: ReadonlyArray<Section<ToolEntry & LeadLook, ToolEntry>> = [
  {
    key: "pay",
    heading: "Pay and student loans",
    lead: {
      slug: "uk-pay-rise-take-home-calculator",
      description: "After tax and National Insurance",
      picture: "feature-pay",
      tint: "teal",
    },
    rest: [
      {
        slug: "uk-student-loan-overpay-or-invest-calculator",
        title: "Student loan repayment",
        description: "Paid off or written off first",
      },
      { slug: "student-loan-or-pension-calculator", ...STUDENT_LOAN_PENSION_ENTRY },
    ],
  },
  {
    key: "family",
    heading: "Family and shared costs",
    lead: {
      slug: "childcare-cost-calculator",
      title: "What childcare costs a month",
      description: "After funded hours and Tax-Free Childcare",
      picture: "nursery-bill",
      tint: "rose",
    },
    rest: [
      {
        slug: "child-benefit-calculator",
        title: "Child Benefit",
        description: "What you get a year after any charge",
      },
      {
        slug: "split-a-bill-calculator",
        description: "What each person pays with the tip",
      },
    ],
  },
  {
    key: "debt",
    heading: "Debt and borrowing",
    lead: {
      slug: "uk-debt-snowball-vs-avalanche-calculator",
      description: "Highest rate or smallest balance first",
      picture: "feature-debt",
      tint: "violet",
    },
    rest: [
      {
        slug: "0-percent-balance-transfer-payoff-calculator",
        description: "The payment that pays it off in time",
      },
      {
        slug: "overdraft-cost-and-payoff-calculator",
        title: "Overdraft interest cost",
        description: "A year's interest on your balance",
      },
    ],
  },
  {
    key: "home",
    heading: "Home and tax",
    lead: {
      slug: "mortgage-overpayment-vs-isa-calculator",
      title: "Mortgage overpayment or an ISA",
      description: "Compared with a Stocks and Shares ISA",
      picture: "mortgage-overpayment",
      tint: "sky",
    },
    rest: [
      {
        slug: "section-24-landlord-tax-calculator",
        title: "Section 24 landlord tax",
        description: "With the credit for mortgage interest",
      },
      {
        slug: "uk-100k-tax-trap-calculator",
        description: "What a pension contribution changes",
      },
    ],
  },
];

/** The entry with its name, or none for a closed tool, which `findTool` does not know. */
function named<T extends ToolEntry>(entry: T): Array<Named<T>> {
  const tool = findTool(entry.slug);
  return tool ? [{ ...entry, title: entry.title ?? tool.title }] : [];
}

/** The sections as people see them, without any closed tool. */
export const TOOL_GROUPS: ReadonlyArray<ToolGroup> = ALL_TOOL_GROUPS.flatMap((group) =>
  named(group.lead).map((lead) => ({ ...group, lead, rest: group.rest.flatMap(named) })),
);
