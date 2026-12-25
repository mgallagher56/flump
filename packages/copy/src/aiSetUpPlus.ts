/**
 * The words setting up with an AI app shares with the Flump Plus page, in a file of their own so
 * that page does not load the rest of the set-up's words.
 */
export const BACK_TO_FILE = "Back to your file";

export const PAYMENT_CONFIRMING = {
  confirming:
    "Your payment has gone through and we are waiting for it to be confirmed. This can take a few minutes.",
  notComing:
    "If it has not come through by tomorrow, Manage subscription shows your payment and lets you cancel.",
  checkAgain: "Check again",
} as const;
