import type { HouseholdBudgetResponse } from "@flump/api-contract";

/**
 * Shared costs and shared breathing room (E34 C5): the Household view on Budget. Never says that a
 * line or an account is not shared, never whose is missing, and never asks anyone to share (G3).
 */
export const HOUSEHOLD_BUDGET = {
  totalLabel: "Shared costs a month",
  /** Under the total: always one of the two. */
  totalNote: "From shared budget lines only.",
  totalJointNote:
    "From shared budget lines only. Each joint cost counts at the share of the person who added it.",
  /** Also true when lines are shared and none counts this month. */
  emptyTitle: "No shared costs this month",
  /** Phone. */
  emptyDescription: "Each person chooses which of their costs to share.",
  /** Web. */
  emptyDescriptionWeb: "Each person chooses which of their costs to share in Settings.",
  linesTitle: "Shared costs",
  linesDescription: "What counts this month, from the lines each person chose to share. Read only.",
  joint: "joint",
  /** Phone. Under a category's lines. */
  categoryTotal: "Total a month",
  aMonth: "a month",
  breathingTitle: "Shared breathing room",
  breathingDescription: "How long the shared savings would cover the shared essential costs.",
  moneyToDrawOn: "Money to draw on",
  monthlyEssentials: "Essential costs a month",
  breathingBasis:
    "Counts shared current, savings and investment accounts, essential lines, debt payment lines, and minimum payments on shared debts. Children's accounts are left out. No income is counted.",
  breathingJointNote: "Joint accounts and costs count at the share of the person who added them.",
  breathingEstimateNote: "Includes an estimated minimum payment on a shared debt.",
  breathingMissing: {
    essentials: "Not worked out: the shared items include no essential costs.",
    savings: "Not worked out: the shared items include no account that counts as money to draw on.",
    both: "Not worked out: the shared items include no essential costs and no account that counts as money to draw on.",
  } satisfies Record<NonNullable<HouseholdBudgetResponse["breathingRoomMissing"]>, string>,
  /** Phone. */
  loadErrorHeading: "We could not show the household budget",
  /** Web. */
  loadErrorWeb: "We could not load the household budget. Reload the page to try again.",
  /** Phone. */
  loading: "Loading the household budget",
  /** Phone. */
  sharedOnly: "Only costs each person chooses to share appear here.",
  /** Web. */
  sharedOnlyWeb: "Only costs shared in Settings appear here.",
} as const;

/** The person's own budget line switches (E34 C5): web's Settings, the phone's Household view. */
export const HOUSEHOLD_BUDGET_SHARING = {
  title: "Your budget lines",
  listLabel: "Budget lines you can share",
  hint: "The other person sees a shared line's name, category, monthly amount at your share and whether it is joint, and can add up the lines you share. Essential lines and debt payments also count towards shared breathing room. A line linked to an account shows that account's monthly amount, even if the account is not shared. Income can never be shared.",
  /** Beside the account switches, which feed shared breathing room too. */
  accountsHint:
    "Shared current, savings and investment accounts count towards shared breathing room, except children's accounts, and a shared debt adds its minimum payment.",
  notCounted: "Not counted this month",
  empty: "You have no budget lines to share yet.",
  /** Web. */
  loadError: "We could not load your budget lines. Reload the page to try again.",
} as const;
