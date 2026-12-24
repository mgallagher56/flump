import type { ImportStatus } from "@flump/finance-engine/imports";

export const STATUS_TONE: Record<ImportStatus, "info" | "positive" | "neutral" | "warning"> = {
  staged: "info",
  committed: "positive",
  reverted: "neutral",
  expired: "warning",
};

export const LIST_DESCRIPTION =
  "Balances and other changes prepared for you to review, for example by an AI assistant. Nothing is saved until you review the changes and save them. Anything you do not save is cleared after 7 days.";
export const LIST_EMPTY_TITLE = "No imports yet";
export const LIST_EMPTY_BODY =
  "When an AI assistant you have connected prepares an import or proposes changes, they appear here for you to review.";
