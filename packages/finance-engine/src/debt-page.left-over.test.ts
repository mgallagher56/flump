// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { payExtraLeftOver } from "./debt-page.js";

describe("payExtraLeftOver", () => {
  it("is the budget's left over and that amount to the pound", () => {
    // 312.60 left over: the button sets 313; 312.40 sets 312.
    expect(payExtraLeftOver(312.6)).toEqual({ leftOver: 312.6, useTarget: 313 });
    expect(payExtraLeftOver(312.4)).toEqual({ leftOver: 312.4, useTarget: 312 });
  });

  it("never goes below £0: a shortfall and no budget both read 0", () => {
    expect(payExtraLeftOver(-50)).toEqual({ leftOver: 0, useTarget: 0 });
    expect(payExtraLeftOver(null)).toEqual({ leftOver: 0, useTarget: 0 });
    expect(payExtraLeftOver(0)).toEqual({ leftOver: 0, useTarget: 0 });
  });
});
