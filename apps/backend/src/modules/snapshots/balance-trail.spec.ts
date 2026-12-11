import { describe, expect, it } from "vite-plus/test";
import { BalanceTrail } from "./balance-rule";

// BalanceTrail is syncBalancesToNewestRecord worked out in memory for a run of batched writes.
// Each expected balance below is worked by hand from the rule: the balance is the value of the
// newest recorded month; with no month left it stays as it was.
describe("BalanceTrail", () => {
  const months = [
    { year: 2020, month: 1, value: "100.00" },
    { year: 2020, month: 3, value: "300.00" },
  ];

  it("follows a value for a month newer than every recorded one", () => {
    const trail = new BalanceTrail(900, months);
    // Newest is now April 2020 (450), after March (300).
    trail.set(2020, 4, 450);
    trail.follow();
    expect(trail.balance).toBe("450.00");
    expect(trail.moved).toBe(true);
  });

  it("follows the newest month, not an older one written later", () => {
    const trail = new BalanceTrail(900, months);
    // February is older than March: the balance goes to March's 300 (it held 900, saved since).
    trail.set(2020, 2, 250);
    trail.follow();
    expect(trail.balance).toBe("300.00");
  });

  it("orders months across years: December 2019 is older than January 2020", () => {
    const trail = new BalanceTrail(0, [{ year: 2020, month: 1, value: "10.00" }]);
    trail.set(2019, 12, 99);
    trail.follow();
    expect(trail.balance).toBe("10.00");
  });

  it("follows the month left newest when the newest is removed", () => {
    const trail = new BalanceTrail(300, months);
    trail.remove(2020, 3);
    trail.follow();
    // January (100) is left.
    expect(trail.balance).toBe("100.00");
    expect(trail.hasMonths).toBe(true);
  });

  it("keeps the balance when no month is left", () => {
    const trail = new BalanceTrail(300, [{ year: 2020, month: 1, value: "100.00" }]);
    trail.remove(2020, 1);
    trail.follow();
    expect(trail.balance).toBe("300.00");
    expect(trail.hasMonths).toBe(false);
    expect(trail.moved).toBe(false);
  });

  it("moves only when the value differs, compared as numbers to the penny", () => {
    const trail = new BalanceTrail("300", months);
    // 300 and "300.00" are the same balance: nothing moves (IS DISTINCT FROM on numeric).
    trail.follow();
    expect(trail.balance).toBe("300.00");
    expect(trail.moved).toBe(false);
    trail.setBalance("300.0");
    expect(trail.moved).toBe(false);
    trail.setBalance("300.01");
    expect(trail.balance).toBe("300.01");
    expect(trail.moved).toBe(true);
  });

  it("stores a negative month as a negative balance (a loan)", () => {
    const trail = new BalanceTrail(-5000, [{ year: 2020, month: 1, value: "-5000.00" }]);
    trail.set(2020, 2, -4200);
    trail.follow();
    expect(trail.balance).toBe("-4200.00");
    expect(trail.has(2020, 2)).toBe(true);
    expect(trail.has(2020, 3)).toBe(false);
  });
});
