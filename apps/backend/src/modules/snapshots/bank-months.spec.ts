import { describe, expect, it } from "vite-plus/test";
import { isBankMonthLocked } from "./bank-months";

const since = (firstBankMonth: string | null) => ({ connectionId: "c1", firstBankMonth });

describe("isBankMonthLocked: which months of a bank-connected account come from the bank", () => {
  // 11 December 2026, midday in London.
  const december = new Date("2026-12-11T12:00:00Z");

  it("leaves the current month open, as the account page's Update balance writes it", () => {
    expect(isBankMonthLocked("2026-12", since("2026-09"), december)).toBe(false);
  });

  it.each([
    ["2026-08", false],
    ["2026-09", true],
    ["2026-10", true],
    ["2026-11", true],
    ["2025-12", false],
  ])("with a first bank month of September 2026, %s is locked: %s", (month, locked) => {
    expect(isBankMonthLocked(month, since("2026-09"), december)).toBe(locked);
  });

  it("leaves every past month open until the bank has recorded one", () => {
    expect(isBankMonthLocked("2026-11", since(null), december)).toBe(false);
  });

  it("locks no month of an account with no bank connection, even one the bank once recorded", () => {
    const disconnected = { connectionId: null, firstBankMonth: "2026-09" };
    expect(isBankMonthLocked("2026-10", disconnected, december)).toBe(false);
  });

  it("reads the current month on the London clock, not UTC", () => {
    // 23:30 UTC on 31 March 2026 is 00:30 on 1 April in London (BST): April is current.
    const londonApril = new Date("2026-03-31T23:30:00Z");
    expect(isBankMonthLocked("2026-04", since("2026-01"), londonApril)).toBe(false);
    expect(isBankMonthLocked("2026-03", since("2026-01"), londonApril)).toBe(true);
  });
});
