import type {
  BusinessCostFrequency,
  BusinessCostStatus,
  BusinessPaymentInput,
} from "@flump/finance-engine/business-costs";

export const BUSINESS_COST_FORM = {
  addTitle: "Add a cost",
  editTitle: "Edit cost",
  name: "What is it?",
  nameHint: "For example, website hosting or insurance.",
  nameMissing: "Enter what it is.",
  paidTo: "Paid to",
  paidToHint: "The company or person it goes to, if you want to note it.",
  frequency: "How often is it paid?",
  amountOptional: "Leave it empty if it is different every time.",
  chargedHint: "The figure on the bank statement.",
  status: "Status",
  date: "A date it is due",
  dateRepeats: "Any one will do. Flump works out the next one from it.",
  dateWrong: "Enter a full date, or leave it empty.",
  share: "Share for the business",
  shareHint: "Leave it empty if all of it is for the business.",
  shareWrong: "Enter a whole number from 1 to 99, or leave it empty.",
  notes: "Note",
  save: "Save",
  delete: "Delete cost",
  cancel: "Cancel",
} as const;

export const BUSINESS_PAYMENT_FORM = {
  addTitle: "Add a payment",
  editTitle: "Edit payment",
  cost: "Which cost is it for?",
  noCost: "None of these",
  name: "What was it for?",
  nameMissing: "Enter what it was for.",
  paidOn: "Date paid",
  paidOnMissing: "Enter the full date it was paid.",
  paidBy: "Who paid?",
  repaidOn: "Date the business paid it back",
  repaidHint: "Leave it empty until it has.",
  receipt: "Receipt",
  viewReceipt: "View",
  delete: "Delete payment",
} as const;

export const BUSINESS_PAID_BY: Record<BusinessPaymentInput["paidBy"], string> = {
  business: "The business",
  owner: "Me",
};

export const BUSINESS_FREQUENCY: Record<BusinessCostFrequency, string> = {
  monthly: "Every month",
  yearly: "Every year",
  once: "Once",
  "as-you-go": "Pay as you go",
};

export const BUSINESS_STATUS: Record<BusinessCostStatus, string> = {
  active: "Active",
  planned: "Planned",
  ended: "Ended",
};
