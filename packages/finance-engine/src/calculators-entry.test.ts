// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";

// Loaded whole, so the entry can be compared export by export with the tools.
const entry = await import("./calculators-entry.js");
const tools = await import("./calculator-tools.js");
const taxTools = await import("./calculator-tools-tax.js");
const payRise = await import("./calculator-tools-pay-rise.js");
const hicbc = await import("./uk-hicbc.js");

/** Every module a file reaches through value imports and re-exports (type-only ones are erased). */
function reach(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) {
    return seen;
  }
  seen.add(file);
  const source = readFileSync(file, "utf8");
  for (const m of source.matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s+"(\.[^"]+)"/gms)) {
    const target = m[1];
    if (target) {
      reach(resolve(dirname(file), target.replace(/\.js$/, ".ts")), seen);
    }
  }
  return seen;
}

describe("the calculators entry", () => {
  // E12 S14: the tools reach the debt, mortgage, Section 24 and take-home sums and the generated
  // sign-off table, so the phone bundles no vector catalogue, retirement engine or picture.
  it("reaches the tools' sums and the sign-off table but no vectors, retirement or picture", () => {
    const files = [...reach(resolve(__dirname, "calculators-entry.ts"))];
    for (const reached of [
      "/calculator-tools.ts",
      "/calculator-tools-tax.ts",
      "/calculator-tools-pay-rise.ts",
      "/debt-payoff.ts",
      "/mortgage.ts",
      "/section24.ts",
      "/uk-what-if.ts",
      "/uk-take-home.ts",
      "/tax-signoff-table.generated.ts",
    ]) {
      expect(
        files.some((f) => f.endsWith(reached)),
        reached,
      ).toBe(true);
    }
    expect(files.filter((f) => f.includes("test-vectors"))).toEqual([]);
    expect(files.some((f) => f.endsWith("/retirement.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/picture/build.ts"))).toBe(false);
  });

  // The package root leaves the tools out: re-exported there, the web build hoisted all three
  // modules into the shared engine chunk every signed-in page loads first (web weight, W1).
  it("is the only way in: the package root does not re-export the tools", () => {
    const index = readFileSync(resolve(__dirname, "index.ts"), "utf8");
    expect(index).not.toMatch(/calculator-tools/);
  });

  it("hands out the tools' own functions", () => {
    expect(entry.debtMethodsTool).toBe(tools.debtMethodsTool);
    expect(entry.taxTrapTool).toBe(taxTools.taxTrapTool);
    expect(entry.payRiseTool).toBe(payRise.payRiseTool);
    expect(entry.coupleHicbcLiableIsViewer).toBe(hicbc.coupleHicbcLiableIsViewer);
    expect(entry.DEBT_METHODS_MAX_DEBTS).toBe(6);
  });

  it("exports one function per tool, and the rules the mobile screens use", () => {
    for (const name of [
      "debtMethodsTool",
      "zeroPercentTool",
      "overdraftTool",
      "splitBillTool",
      "mortgageVsIsaTool",
      "studentLoanTool",
      "section24Tool",
      "taxTrapTool",
      "payRiseTool",
      "childBenefitTool",
      "payRiseSavedValues",
      "payRiseExampleValues",
      "holdAtLimit",
      "floorAtZero",
      "debtRowAmount",
      "debtRowRate",
      "canAddDebt",
      "canRemoveDebt",
      "newDebtRow",
      "debtMethodsPayoffDuration",
      "penceDigits",
      "deductionRowsShown",
      "getUkTaxYearContext",
    ] satisfies Array<keyof typeof entry>) {
      expect(typeof entry[name], name).toBe("function");
    }
  });
});
