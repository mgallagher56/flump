import { clearOnboardingSeed, persistOnboardingSeed } from "@flump/finance-engine";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { useSeedHydration, valuesFromSeed } from "./useSeedHydration";

describe("useSeedHydration", () => {
  beforeEach(() => clearOnboardingSeed());

  it("does nothing without a seed", () => {
    const apply = vi.fn();
    const { result } = renderHook(() => useSeedHydration(apply));
    expect(apply).not.toHaveBeenCalled();
    expect(result.current.showBanner).toBe(false);
  });

  it("ignores a seed older than a day", () => {
    persistOnboardingSeed({
      annualIncome: 50_000,
      timestamp: Date.now() - 25 * 60 * 60 * 1000,
    } as never);
    const apply = vi.fn();
    const { result } = renderHook(() => useSeedHydration(apply));
    expect(apply).not.toHaveBeenCalled();
    expect(result.current.showBanner).toBe(false);
  });

  it("applies only what a fresh seed carries and shows the banner", () => {
    persistOnboardingSeed({
      annualIncome: 75_000,
      initialCashSavings: 18_000,
      timestamp: Date.now(),
    } as never);
    const apply = vi.fn();
    const { result } = renderHook(() => useSeedHydration(apply));
    expect(apply).toHaveBeenCalledWith(
      expect.objectContaining({ grossSalary: 75_000, cashSavings: 18_000 }),
    );
    expect(result.current.showBanner).toBe(true);
    expect(result.current.seedHasNumbers).toBe(true);
  });

  it("choices-only seeds show the banner but fill nothing", () => {
    persistOnboardingSeed({ inferredModules: ["accounts"], timestamp: Date.now() } as never);
    const apply = vi.fn();
    const { result } = renderHook(() => useSeedHydration(apply));
    expect(apply).not.toHaveBeenCalled();
    expect(result.current.showBanner).toBe(true);
    expect(result.current.seedHasNumbers).toBe(false);
  });
});

describe("valuesFromSeed", () => {
  it("leaves unset balances null", () => {
    const patch = valuesFromSeed({ annualIncome: 60_000, timestamp: Date.now() } as never);
    expect(patch.grossSalary).toBe(60_000);
    expect(patch.mortgageBalance).toBeNull();
    expect(patch.unsecuredDebt).toBeNull();
  });

  it("never presumes renting, or a default rent or spending, when the seed has no housing answer", () => {
    const patch = valuesFromSeed({ annualIncome: 60_000, timestamp: Date.now() } as never);
    expect(patch.housingStatus).toBeUndefined();
    expect(patch.monthlyHousingCost).toBeUndefined();
    expect(patch.monthlyOtherOutgoings).toBeUndefined();
  });

  it("carries a living with family answer and its amount", () => {
    const patch = valuesFromSeed({
      annualIncome: 60_000,
      housingStatus: "LIVING_WITH_FAMILY",
      monthlyHousingCost: 200,
      timestamp: Date.now(),
    } as never);
    expect(patch.housingStatus).toBe("living_with_family");
    expect(patch.monthlyHousingCost).toBe(200);
    expect(patch.propertyValue).toBeUndefined();
  });

  it("reads a mortgage balance as a mortgage", () => {
    const patch = valuesFromSeed({
      mortgageBalance: 150_000,
      propertyValue: 300_000,
      timestamp: Date.now(),
    } as never);
    expect(patch.housingStatus).toBe("mortgage");
    expect(patch.propertyValue).toBe(300_000);
  });
});
