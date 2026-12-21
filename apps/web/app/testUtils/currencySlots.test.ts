import { describe, expect, it } from "vite-plus/test";
import { fillCurrencySlots } from "./currencySlots";

describe("fillCurrencySlots", () => {
  it("reads a template with one currency slot as the plain string it makes in pounds", () => {
    expect(fillCurrencySlots("fail(`Enter ${formatCurrency(0)} or more.`)")).toBe(
      'fail("Enter £0 or more.")',
    );
    expect(fillCurrencySlots("label={`Rate (${currencySymbol()})`}")).toBe('label="Rate (£)"');
    expect(fillCurrencySlots("aria-label={`In ${currencyWords()}`}")).toBe(
      'aria-label="In pounds"',
    );
  });

  it("fills a slot in page text", () => {
    expect(fillCurrencySlots("<p>The balance is {formatCurrency(0)}.</p>")).toBe(
      "<p>The balance is £0.</p>",
    );
  });

  it("leaves every other template alone", () => {
    const other = "`${formatCurrency(change)} a month`";
    expect(fillCurrencySlots(other)).toBe(other);
  });
});
