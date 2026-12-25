/**
 * The switch between a person's own money and their business (owner, 24 December 2026), for the web
 * app and the phone, so one edit here changes both.
 */
export const SPACES = {
  title: "Switch to",
  personal: "Personal",
  personalHint: "Your own money",
  /** Until the business has a name of its own. */
  business: "Business",
  businessHint: "Your business",
  apart: "Money in one never counts in the other.",
} as const;

/** What the switch is read out as: "Personal. Switch between personal and business". */
export const spaceSwitchLabel = (current: string) =>
  `${current}. Switch between personal and business`;

/**
 * The add button's entries inside the business. Kept here, not with the area's other words,
 * because the button is on every page and those words are not.
 */
export const BUSINESS_ADD = {
  cost: "Add a cost",
  payment: "Add a payment",
  moneyIn: "Add money in",
  date: "Add a date",
} as const;
