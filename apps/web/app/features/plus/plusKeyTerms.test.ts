// @vitest-environment node
import { PLUS_PAGE } from "@flump/copy/plusBenefits";
import { describe, expect, it } from "vite-plus/test";
import {
  PLUS_FOR_TWO_KEY_TERMS,
  PLUS_KEY_TERMS,
  PLUS_MOVE_TO_TWO_KEY_TERMS,
  PLUS_MOVE_TO_TWO_TICK_LABEL,
  PLUS_TICK_LABEL,
} from "./plusKeyTerms";

describe("signed Plus wording", () => {
  it("holds the signed key terms and tick label word for word", () => {
    expect(PLUS_KEY_TERMS.monthly).toBe(
      "Flump Plus monthly. £4.99 a month, paid today and then every month. It renews until you cancel. About every six months, we email you a reminder 7 to 14 days before a payment. You can cancel online at any time in Settings, under Manage subscription. Plus then stays on until the end of the month you have paid for. You can change your mind within 14 days of your first payment and get a full refund. To ask, use Send feedback in the menu.",
    );
    expect(PLUS_KEY_TERMS.annual).toBe(
      "Flump Plus annual. £44.99 a year, paid today and then every year. It renews until you cancel. We email you a reminder 21 to 40 days before each renewal and another 7 to 14 days before it. You can cancel online at any time in Settings, under Manage subscription. Plus then stays on until the end of the year you have paid for. You can change your mind within 14 days of your first payment and get a full refund. Each time your plan renews, you have a new 14 days to change your mind and get a full refund of that payment. To ask, use Send feedback in the menu.",
    );
    expect(PLUS_TICK_LABEL).toBe(
      "I have read the key terms. I want Flump Plus to start today and to pay now.",
    );
  });
});

describe("signed wording for the plan for two (an independent decider, 22 December 2026)", () => {
  it("holds the key terms and tick label word for word", () => {
    expect(PLUS_FOR_TWO_KEY_TERMS).toEqual({
      monthly:
        "Flump Plus for two, monthly. £7.49 a month, paid today and then every month. It covers you and one other person, on their own Flump account. You pay for both. It renews until you cancel. About every six months, we email you a reminder 7 to 14 days before a payment. You can cancel online at any time in Settings, under Manage subscription. Plus then stays on for both of you until the end of the month you have paid for. You can change your mind within 14 days of your first payment and get a full refund. Plus then ends for both of you. To ask, use Send feedback in the menu.",
      annual:
        "Flump Plus for two, annual. £64.99 a year, paid today and then every year. It covers you and one other person, on their own Flump account. You pay for both. It renews until you cancel. We email you a reminder 21 to 40 days before each renewal and another 7 to 14 days before it. You can cancel online at any time in Settings, under Manage subscription. Plus then stays on for both of you until the end of the year you have paid for. You can change your mind within 14 days of your first payment and get a full refund. Each time your plan renews, you have a new 14 days to change your mind and get a full refund of that payment. Plus then ends for both of you. To ask, use Send feedback in the menu.",
    });
    expect(PLUS_MOVE_TO_TWO_KEY_TERMS).toEqual({
      monthly:
        "Flump Plus for two, monthly. £7.49 a month in place of your plan for one. Today you pay the difference in price for the rest of the month you have already paid for. Stripe's page shows the exact amount before you confirm. Your payment date stays the same, and from then you pay £7.49 every month. It covers you and one other person, on their own Flump account. You pay for both. It renews until you cancel. About every six months, we email you a reminder 7 to 14 days before a payment. You can cancel online at any time in Settings, under Manage subscription. Plus then stays on for both of you until the end of the month you have paid for. You can change your mind within 14 days of moving and get a full refund of what you pay today. You then go back to your plan for one, and Plus from your plan ends for the other person. To ask, use Send feedback in the menu.",
      annual:
        "Flump Plus for two, annual. £64.99 a year in place of your plan for one. If you pay yearly now, your payment date stays the same. If you pay monthly now, your year starts today and your next payment is a year from today. Today you pay for the plan for two up to that date, less the unused part of what you have already paid for your plan for one. Stripe's page shows the exact amount before you confirm. After that you pay £64.99 every year. It covers you and one other person, on their own Flump account. You pay for both. It renews until you cancel. We email you a reminder 21 to 40 days before each renewal and another 7 to 14 days before it. You can cancel online at any time in Settings, under Manage subscription. Plus then stays on for both of you until the end of the year you have paid for. You can change your mind within 14 days of moving and get a full refund of what you pay today. You then go back to your plan for one, and Plus from your plan ends for the other person. Each time your plan renews, you have a new 14 days to change your mind and get a full refund of that payment. Plus then ends for both of you. To ask, use Send feedback in the menu.",
    });
    expect(PLUS_MOVE_TO_TWO_TICK_LABEL).toBe(
      "I have read the key terms. I want Flump Plus for two to start today and to pay now.",
    );
  });

  it("state the refund in the words the Plus page opens with", () => {
    expect(PLUS_KEY_TERMS.monthly).toContain(PLUS_PAGE.refund);
    expect(PLUS_KEY_TERMS.annual).toContain(PLUS_PAGE.refund);
  });
});
