import { describe, expect, test } from "bun:test";
import { countTypedCurrency, isSampleFile } from "./lib/typed-currency";

describe("countTypedCurrency", () => {
  test("counts a typed pound sign, currency code or word", () => {
    expect(countTypedCurrency('const hint = "Enter £0 or more.";')).toBe(1);
    expect(countTypedCurrency('new Intl.NumberFormat("en-GB", { currency: "GBP" });')).toBe(1);
    expect(countTypedCurrency("<Label>New balance in pounds</Label>")).toBe(1);
  });

  test("leaves comments and the formatted forms alone", () => {
    const fine = [
      "// Reads as £1,234.",
      "/** In whole pounds: £5. */",
      "const hint = () => `Enter ${formatCurrency(0)} or more.`;",
      "const pounds = (value: number) => moneyFormat(0).format(value);",
    ].join("\n");
    expect(countTypedCurrency(fine)).toBe(0);
  });
});

describe("isSampleFile", () => {
  test("samples and the formatter's own home are left out, screens are not", () => {
    expect(isSampleFile("packages/format/src/currency.ts")).toBe(true);
    expect(isSampleFile("apps/mobile/src/components/GoalCard/GoalCard.states.ts")).toBe(true);
    expect(isSampleFile("apps/web/app/features/debt/components/PayoffGoal/PayoffGoal.tsx")).toBe(
      false,
    );
  });
});
