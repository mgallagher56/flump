import type { BUDGET_FREQUENCIES } from "@flump/api-contract";

/** The budget entry form's names for each choice, shared by the form and the change review. */

export const BUDGET_FREQUENCY_OPTIONS: ReadonlyArray<{
  value: (typeof BUDGET_FREQUENCIES)[number];
  label: string;
}> = [
  { value: "monthly", label: "Monthly" },
  { value: "annual", label: "Yearly" },
  { value: "weekly", label: "Weekly" },
];

export const ENTRY_OWNERSHIP_OPTIONS: ReadonlyArray<{ value: "sole" | "joint"; label: string }> = [
  { value: "sole", label: "Sole (yours only)" },
  { value: "joint", label: "Joint" },
];

/** What a linked line reads its amount from, as the budget editor says it. */
export const LINK_KIND_LABEL: Readonly<
  Record<"take_home" | "housing" | "savings" | "debt", string>
> = {
  take_home: "Your take-home pay",
  housing: "Your housing details",
  savings: "An account's monthly saving",
  debt: "An account's monthly payment",
};
