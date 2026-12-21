// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { displayCurrency, formatCurrency, setDisplayCurrency } from "./index.js";
import { withDisplayCurrency } from "./server.js";

const pause = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

/** A page for someone whose currency is known only once their profile has been read. */
const page = (currency: string, ms: number) =>
  withDisplayCurrency(null, async () => {
    await pause(ms);
    setDisplayCurrency(currency);
    await pause(10);
    return formatCurrency(1234);
  });

describe("withDisplayCurrency", () => {
  it("keeps two requests answered at the same time apart, across their awaits", async () => {
    expect(await Promise.all([page("EUR", 1), page("GBP", 5), page("EUR", 8)])).toEqual([
      "€1,234",
      "£1,234",
      "€1,234",
    ]);
  });

  it("leaves nothing behind, and nothing outside a request can set it", () => {
    withDisplayCurrency("EUR", () => expect(displayCurrency()).toBe("EUR"));
    expect(displayCurrency()).toBe("GBP");
    setDisplayCurrency("EUR");
    expect(displayCurrency()).toBe("GBP");
  });
});
