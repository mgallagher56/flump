import type { BillingPlan } from "@flump/api-contract";
import { formatPlusPrice, plusPriceLine } from "./plusPlans";

// Apart from plusCopy.ts so that only the Plus page loads this text: pages with a Plus prompt do not.

/**
 * The key terms shown above the payment button for each plan. Signed wording (an independent
 * decider signed it; the owner approved the full refund): never reword, shorten or split it.
 */
export const PLUS_KEY_TERMS: Readonly<Record<BillingPlan, string>> = {
  monthly: `Flump Plus monthly. ${plusPriceLine("monthly")}, paid today and then every month. It renews until you cancel. About every six months, we email you a reminder 7 to 14 days before a payment. You can cancel online at any time in Settings, under Manage subscription. Plus then stays on until the end of the month you have paid for. You can change your mind within 14 days of your first payment and get a full refund. To ask, use Send feedback in the menu.`,
  annual: `Flump Plus annual. ${plusPriceLine("annual")}, paid today and then every year. It renews until you cancel. We email you a reminder 21 to 40 days before each renewal and another 7 to 14 days before it. You can cancel online at any time in Settings, under Manage subscription. Plus then stays on until the end of the year you have paid for. You can change your mind within 14 days of your first payment and get a full refund. Each time your plan renews, you have a new 14 days to change your mind and get a full refund of that payment. To ask, use Send feedback in the menu.`,
};

/** The key terms for the plan for two, bought new. Signed wording, as above. */
export const PLUS_FOR_TWO_KEY_TERMS: Readonly<Record<BillingPlan, string>> = {
  monthly: `Flump Plus for two, monthly. ${plusPriceLine("monthly", 2)}, paid today and then every month. It covers you and one other person, on their own Flump account. You pay for both. It renews until you cancel. About every six months, we email you a reminder 7 to 14 days before a payment. You can cancel online at any time in Settings, under Manage subscription. Plus then stays on for both of you until the end of the month you have paid for. You can change your mind within 14 days of your first payment and get a full refund. Plus then ends for both of you. To ask, use Send feedback in the menu.`,
  annual: `Flump Plus for two, annual. ${plusPriceLine("annual", 2)}, paid today and then every year. It covers you and one other person, on their own Flump account. You pay for both. It renews until you cancel. We email you a reminder 21 to 40 days before each renewal and another 7 to 14 days before it. You can cancel online at any time in Settings, under Manage subscription. Plus then stays on for both of you until the end of the year you have paid for. You can change your mind within 14 days of your first payment and get a full refund. Each time your plan renews, you have a new 14 days to change your mind and get a full refund of that payment. Plus then ends for both of you. To ask, use Send feedback in the menu.`,
};

/** The key terms for moving a Stripe plan for one to a plan for two. Signed wording, as above. */
export const PLUS_MOVE_TO_TWO_KEY_TERMS: Readonly<Record<BillingPlan, string>> = {
  monthly: `Flump Plus for two, monthly. ${plusPriceLine("monthly", 2)} in place of your plan for one. Today you pay the difference in price for the rest of the month you have already paid for. Stripe's page shows the exact amount before you confirm. Your payment date stays the same, and from then you pay ${formatPlusPrice("monthly", 2)} every month. It covers you and one other person, on their own Flump account. You pay for both. It renews until you cancel. About every six months, we email you a reminder 7 to 14 days before a payment. You can cancel online at any time in Settings, under Manage subscription. Plus then stays on for both of you until the end of the month you have paid for. You can change your mind within 14 days of moving and get a full refund of what you pay today. You then go back to your plan for one, and Plus from your plan ends for the other person. To ask, use Send feedback in the menu.`,
  annual: `Flump Plus for two, annual. ${plusPriceLine("annual", 2)} in place of your plan for one. If you pay yearly now, your payment date stays the same. If you pay monthly now, your year starts today and your next payment is a year from today. Today you pay for the plan for two up to that date, less the unused part of what you have already paid for your plan for one. Stripe's page shows the exact amount before you confirm. After that you pay ${formatPlusPrice("annual", 2)} every year. It covers you and one other person, on their own Flump account. You pay for both. It renews until you cancel. We email you a reminder 21 to 40 days before each renewal and another 7 to 14 days before it. You can cancel online at any time in Settings, under Manage subscription. Plus then stays on for both of you until the end of the year you have paid for. You can change your mind within 14 days of moving and get a full refund of what you pay today. You then go back to your plan for one, and Plus from your plan ends for the other person. Each time your plan renews, you have a new 14 days to change your mind and get a full refund of that payment. Plus then ends for both of you. To ask, use Send feedback in the menu.`,
};

/** The required tick box for moving to the plan for two. Signed wording, as above. */
export const PLUS_MOVE_TO_TWO_TICK_LABEL =
  "I have read the key terms. I want Flump Plus for two to start today and to pay now.";

/** The required tick box under the key terms. Signed wording, as above. */
export const PLUS_TICK_LABEL =
  "I have read the key terms. I want Flump Plus to start today and to pay now.";
