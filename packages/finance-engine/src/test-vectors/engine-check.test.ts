import { describe, expect, it } from "vite-plus/test";
import { ENGINE_CHECK_KINDS, runEngineCheck } from "./engine-check.js";
import { selectUkTaxVectors, UK_TAX_VECTORS } from "./uk-tax.vectors.js";
import type { UkTaxVector } from "./uk-tax.vectors.js";

/** The value, or a clear failure when it is missing. */
function defined<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new Error("expected a value");
  }
  return value;
}

// The engine check on V8. The mobile app runs the same function on Hermes (E12 S1a).
describe("runEngineCheck", () => {
  it("checks every income tax, Gift Aid and employer NI vector and finds no failure", () => {
    const expectedCount =
      selectUkTaxVectors({ kind: "incomeTax" }).length +
      selectUkTaxVectors({ kind: "giftAid" }).length +
      selectUkTaxVectors({ kind: "employerNiSaving" }).length;
    const result = runEngineCheck();
    expect(result.failures).toEqual([]);
    expect(result.checked).toBe(expectedCount);
    // Both regions ran: a check that dropped Scotland would be short by its vectors.
    const scotland =
      selectUkTaxVectors({ kind: "incomeTax", region: "SCOTLAND" }).length +
      selectUkTaxVectors({ kind: "giftAid", region: "SCOTLAND" }).length;
    expect(scotland).toBeGreaterThan(50);
    const ewniOnly = UK_TAX_VECTORS.filter((v) => v.region !== "SCOTLAND");
    expect(runEngineCheck(ewniOnly).checked).toBe(expectedCount - scotland);
  });

  it("leaves out the kinds it has no evaluator for", () => {
    const others = UK_TAX_VECTORS.filter(
      (v) => !(ENGINE_CHECK_KINDS as ReadonlyArray<string>).includes(v.kind),
    );
    expect(others.length).toBeGreaterThan(0);
    expect(runEngineCheck(others)).toEqual({ checked: 0, failures: [] });
  });

  // One vector per kind with its expected value moved by a penny: the check must report each.
  it.each(ENGINE_CHECK_KINDS)("reports a %s vector whose expected value is a penny out", (kind) => {
    const vector = defined(selectUkTaxVectors({ kind })[0]);
    const tampered: UkTaxVector = { ...vector, expected: vector.expected + 0.01 };
    const result = runEngineCheck([tampered]);
    expect(result.checked).toBe(1);
    expect(result.failures).toEqual([
      { id: vector.id, expected: vector.expected + 0.01, actual: vector.expected },
    ]);
  });

  it("routes a Scotland income tax vector through the Scottish bands", () => {
    // 2025/26 Scotland, 50000 gross: the Scottish bands give a different figure from England's,
    // so a check that dropped the region would fail this vector.
    const scot = selectUkTaxVectors({ kind: "incomeTax", region: "SCOTLAND", taxYear: "2025/26" });
    const ewni = selectUkTaxVectors({
      kind: "incomeTax",
      region: "ENGLAND_NI_WALES",
      taxYear: "2025/26",
    });
    const pair = scot.find((s) =>
      ewni.some(
        (e) =>
          (e.input as { grossIncome: number }).grossIncome ===
            (s.input as { grossIncome: number }).grossIncome && e.expected !== s.expected,
      ),
    );
    expect(pair).toBeDefined();
    expect(runEngineCheck([pair as UkTaxVector]).failures).toEqual([]);
  });
});
