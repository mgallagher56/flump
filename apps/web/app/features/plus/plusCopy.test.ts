// @vitest-environment node
import { RECEIPT } from "@flump/copy/selfAssessment";
import { describe, expect, it } from "vite-plus/test";
import { PLUS_PROMPT_MESSAGE } from "./plusCopy";

describe("the receipts prompt", () => {
  it("reads as the phone's note, so the phone's allowance is web's", () => {
    expect(PLUS_PROMPT_MESSAGE.receipts).toBe(RECEIPT.plusNote);
  });
});
