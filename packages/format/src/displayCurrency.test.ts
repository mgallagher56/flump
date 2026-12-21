import { afterEach, describe, expect, it } from "vite-plus/test";
import {
  currencySymbol,
  currencyWords,
  displayCurrency,
  exampleInCurrency,
  formatCurrency,
  moneyFormat,
  setDisplayCurrency,
} from "./index.js";

afterEach(() => setDisplayCurrency(null));

describe("the display currency", () => {
  it("is pounds until a person's is set", () => {
    expect(displayCurrency()).toBe("GBP");
    expect(formatCurrency(1234)).toBe("£1,234");
    expect(currencySymbol()).toBe("£");
    expect(currencyWords()).toBe("pounds");
  });

  it("writes every amount and word in the person's own, converting nothing", () => {
    setDisplayCurrency("EUR");
    expect(formatCurrency(1234)).toBe("€1,234");
    expect(moneyFormat(2).format(-1234.5)).toBe("-€1,234.50");
    expect(currencySymbol()).toBe("€");
    expect(currencyWords()).toBe("euros");
    expect(exampleInCurrency("~£4,000")).toBe("~€4,000");
  });

  it("goes back to pounds for nothing saved or a code that is not a currency", () => {
    setDisplayCurrency("EUR");
    setDisplayCurrency("not a code");
    expect(displayCurrency()).toBe("GBP");
    setDisplayCurrency("EUR");
    setDisplayCurrency(undefined);
    expect(displayCurrency()).toBe("GBP");
  });
});
