// @vitest-environment node
import { RECEIPT } from "@flump/copy/selfAssessment";
import { describe, expect, it } from "vite-plus/test";
import { PLUS_KEY_TERMS, PLUS_PROMPT_MESSAGE, PLUS_TICK_LABEL } from "./plusCopy";

describe("signed Plus wording", () => {
  it("holds the signed key terms and tick label word for word", () => {
    expect(PLUS_KEY_TERMS.monthly).toBe(
      "Flump Plus monthly. £4.99 a month, paid today and then every month. It renews until you cancel. You can cancel online at any time in Settings, under Manage subscription. Plus then stays on until the end of the month you have paid for. You can change your mind within 14 days of your first payment and get a full refund. To ask, use Send feedback in the menu.",
    );
    expect(PLUS_TICK_LABEL).toBe(
      "I have read the key terms. I want Flump Plus to start today and to pay now.",
    );
  });
});

describe("the receipts prompt", () => {
  it("reads as the phone's note, so the phone's allowance is web's", () => {
    expect(PLUS_PROMPT_MESSAGE.receipts).toBe(RECEIPT.plusNote);
  });
});
