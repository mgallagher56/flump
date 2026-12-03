import { describe, expect, it } from "vite-plus/test";
import { UK_SCOTLAND_INCOME_TAX } from "../tax-rules.js";
import { evaluateSignoff } from "./signoff.js";
import {
  runUkTaxVectors,
  selectUkTaxVectors,
  UK_TAX_VECTOR_YEARS,
  UK_TAX_VECTORS,
} from "./uk-tax.vectors.js";
import type { UkTaxVectorKind } from "./uk-tax.vectors.js";

/** The value, or a clear failure when it is missing. */
function defined<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new Error("expected a value");
  }
  return value;
}

/**
 * Signed vectors are read from `signedOffBy`; no second list of ids is kept. The hash check in
 * `evaluateSignoff` catches an edit made after signing: a version 2 signature binds the id, year,
 * region, kind, input, expected value, source, signer, status, ruling and reason; the owner's
 * version 1 signatures bind the first seven and are valid only for signedOffBy "owner". The hash is
 * unkeyed, so it cannot stop someone computing a valid signature by hand: that is caught in review,
 * by the vector diff and the tax-signoff baseline diff that must come with it. Signatures come from
 * `bun run tax:signoff apply --signer <name>`, run by the coordinator applying a recorded Fable
 * decider decision, or by the owner.
 */
const GOV_URL = /^https:\/\/www\.(gov\.(uk|scot)|legislation\.gov\.uk)\//;

describe("UK tax vector catalogue", () => {
  it("every vector cites a gov.uk or gov.scot source", () => {
    for (const v of UK_TAX_VECTORS) {
      expect(v.source, v.id).toMatch(GOV_URL);
      for (const extra of v.additionalSources ?? []) {
        expect(extra, v.id).toMatch(/^https:\/\/www\.(gov\.(uk|scot)|legislation\.gov\.uk)\//);
      }
      if (v.archiveUrl) {
        expect(v.archiveUrl, v.id).toMatch(/^https:\/\/webarchive\.nationalarchives\.gov\.uk\//);
      }
    }
  });

  it("every vector has a derivation, confidence and a valid sign-off state", () => {
    for (const v of UK_TAX_VECTORS) {
      expect(v.derivation.trim().length, v.id).toBeGreaterThan(20);
      expect(["high", "medium"], v.id).toContain(v.confidence);
      expect(evaluateSignoff(v).state, v.id).toBe(v.signedOffBy === null ? "unsigned" : "signed");
      expect(Number.isFinite(v.expected), v.id).toBe(true);
    }
  });

  it("vector ids are unique", () => {
    const ids = UK_TAX_VECTORS.map((v) => v.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("UNVERIFIED vectors carry a reason and are medium confidence; VERIFIED ones carry none", () => {
    for (const v of UK_TAX_VECTORS) {
      if (v.status === "UNVERIFIED") {
        expect(v.unverifiedReason, v.id).toMatch(/^UNVERIFIED: .{10,}/);
        expect(v.confidence, v.id).toBe("medium");
      } else {
        expect(v.status, v.id).toBe("VERIFIED");
        expect(v.unverifiedReason, v.id).toBeUndefined();
      }
    }
  });

  it("only supported tax years appear and every year is covered per kind", () => {
    for (const v of UK_TAX_VECTORS) {
      expect(UK_TAX_VECTOR_YEARS, v.id).toContain(v.taxYear);
    }
    const kinds: Array<UkTaxVectorKind> = [
      "incomeTax",
      "giftAid",
      "employeeNi",
      "class4",
      "employerNiSaving",
      "studentLoan",
      "dividends",
    ];
    for (const taxYear of UK_TAX_VECTOR_YEARS) {
      for (const kind of kinds) {
        expect(selectUkTaxVectors({ taxYear, kind }).length, `${taxYear} ${kind}`).toBeGreaterThan(
          0,
        );
      }
      const scottish = selectUkTaxVectors({ taxYear, kind: "incomeTax", region: "SCOTLAND" });
      // GUARD EXCEPTION, 2027/28 only: Scottish rates are not published, so the engine refuses
      // them and there is no vector. Same entry and expiry test as REFUSED_WITHOUT_VECTOR in
      // uk-rule-sources.test.ts: it fails once a 2027/28 Scottish table exists.
      if (taxYear === "2027/28") {
        expect(scottish, "2027/28 scotland is refused").toHaveLength(0);
        expect(UK_SCOTLAND_INCOME_TAX["2027/28"]).toBeUndefined();
        continue;
      }
      expect(scottish.length, `${taxYear} scotland`).toBeGreaterThan(0);
    }
  });

  it("contains the key EWNI figures at the correct additional-rate threshold", () => {
    const get = (id: string) => UK_TAX_VECTORS.find((v) => v.id === id)?.expected;
    for (const y of ["2025-26", "2026-27"]) {
      expect(get(`ewni.incomeTax.${y}.100000`)).toBe(27_432);
      expect(get(`ewni.incomeTax.${y}.110000`)).toBe(33_432);
      expect(get(`ewni.incomeTax.${y}.125140`)).toBe(42_516);
      expect(get(`ewni.incomeTax.${y}.150000`)).toBe(53_703);
      expect(get(`ewni.incomeTax.${y}.60000`)).toBe(11_432);
      expect(get(`ewni.giftAid.${y}.60000.net1000`)).toBe(11_182);
      expect(get(`employeeNi.${y}.60000`)).toBe(3210.6);
      expect(get(`employerNiSaving.${y}.60000.3000`)).toBe(450);
    }
    expect(get("studentLoan.2025-26.plan2.35000")).toBe(587.7);
    expect(get("studentLoan.2026-27.plan2.35000")).toBe(505.35);
    expect(get("scotland.incomeTax.2026-27.50000")).toBe(8982.05);
    // 2020/21-2022/23 additional rate starts at 150,000, not 125,140.
    expect(get("ewni.incomeTax.2021-22.150000")).toBe(52_460);
    expect(get("ewni.incomeTax.2020-21.150000")).toBe(52_500);
  });

  it("keeps approximated NI as UNVERIFIED; Plan 5 pre-2026 and taper-dependent pre-2023 vectors are VERIFIED (ITA 2007 s.35)", () => {
    const status = (id: string) => UK_TAX_VECTORS.find((v) => v.id === id)?.status;
    const get = (id: string) => UK_TAX_VECTORS.find((v) => v.id === id)?.expected;
    expect(status("ewni.incomeTax.2021-22.110000")).toBe("VERIFIED");
    expect(status("scotland.incomeTax.2025-26.110000")).toBe("VERIFIED");
    expect(status("ewni.incomeTax.2025-26.110000")).toBe("VERIFIED");
    // SI 2009/470 reg 15(2BA): no Plan 5 repayment before 6 April 2026, so 0 in each earlier year.
    for (const y of ["2023-24", "2024-25", "2025-26"]) {
      expect(status(`studentLoan.${y}.plan5.35000`), y).toBe("VERIFIED");
      expect(get(`studentLoan.${y}.plan5.35000`), y).toBe(0);
    }
    expect(status("studentLoan.2026-27.plan5.35000")).toBe("VERIFIED");
    // 2026/27: (35,000 - 25,000) x 9% = 900.
    expect(get("studentLoan.2026-27.plan5.35000")).toBe(900);
    expect(status("employeeNi.2023-24.60000")).toBe("UNVERIFIED");
  });
});

describe("runUkTaxVectors", () => {
  it("passes when the evaluator returns the expected values", () => {
    const result = runUkTaxVectors(UK_TAX_VECTORS, (v) => v.expected);
    expect(result.checked).toBe(UK_TAX_VECTORS.length);
    expect(result.failures).toEqual([]);
  });

  it("reports mismatches beyond half a penny", () => {
    const first = defined(UK_TAX_VECTORS[0]);
    const second = defined(UK_TAX_VECTORS[1]);
    const result = runUkTaxVectors([first, second], (v) =>
      v.id === first.id ? v.expected + 0.01 : v.expected + 0.004,
    );
    expect(result.failures).toEqual([
      { id: first.id, expected: first.expected, actual: first.expected + 0.01 },
    ]);
  });

  it("treats NaN as a failure", () => {
    const result = runUkTaxVectors(UK_TAX_VECTORS.slice(0, 1), () => Number.NaN);
    expect(result.failures).toHaveLength(1);
  });
});

describe("Scottish Gift Aid band-extension vectors (ITA 2007 s.414(2)(b))", () => {
  const scot = () => selectUkTaxVectors({ kind: "giftAid", region: "SCOTLAND" });

  it("are in the asserted catalogue: 16 vectors, all UNVERIFIED, citing s.414", () => {
    expect(scot()).toHaveLength(16);
    for (const v of scot()) {
      expect(v.status, v.id).toBe("UNVERIFIED");
      expect(v.unverifiedReason, v.id).toMatch(/^UNVERIFIED: .*s\.414\(2\)\(b\)/);
      expect(v.confidence, v.id).toBe("medium");
      // Ruling 2 (Gift Aid for Scottish taxpayers) is pending: an UNVERIFIED vector validates as
      // signed only with a rulingRef (evaluateSignoff), which now comes from the decider.
      expect(evaluateSignoff(v).state, v.id).toBe(v.signedOffBy === null ? "unsigned" : "signed");
      expect(v.source, v.id).toMatch(GOV_URL);
      expect(v.additionalSources, v.id).toContain(
        "https://www.legislation.gov.uk/ukpga/2007/3/section/414",
      );
      expect(v.derivation, v.id).toContain("s.414(2)(b)");
    }
  });

  it("cover 2020/21, 2025/26 and 2026/27, a basic/intermediate straddle and incomes above 125,140", () => {
    const years = new Set(scot().map((v) => v.taxYear));
    expect([...years].sort()).toEqual(["2020/21", "2025/26", "2026/27"]);
    const ids = new Set(scot().map((v) => v.id));
    // 2025/26 extended basic upper limit is 16171 taxable (gross 28741): 28000 below, 29000 above
    expect(ids.has("scotland.giftAid.2025-26.28000.net1000")).toBe(true);
    expect(ids.has("scotland.giftAid.2025-26.29000.net1000")).toBe(true);
    // 2020/21 extended basic upper limit is 13908 taxable (gross 26408): 26000 below, 27000 above
    expect(ids.has("scotland.giftAid.2020-21.26000.net1000")).toBe(true);
    expect(ids.has("scotland.giftAid.2020-21.27000.net1000")).toBe(true);
    expect(ids.has("scotland.giftAid.2025-26.130000.net1000")).toBe(true);
    expect(ids.has("scotland.giftAid.2020-21.160000.net1000")).toBe(true);
  });

  it("hold the statute-derived expected values", () => {
    const get = (id: string) => UK_TAX_VECTORS.find((v) => v.id === id)?.expected;
    expect(get("scotland.giftAid.2025-26.30000.net1000")).toBe(3470.32);
    expect(get("scotland.giftAid.2025-26.28000.net1000")).toBe(3057.73);
    expect(get("scotland.giftAid.2025-26.29000.net1000")).toBe(3260.32);
    expect(get("scotland.giftAid.2025-26.60000.net1000")).toBe(12_938.8);
    expect(get("scotland.giftAid.2025-26.70000.net4000")).toBe(16_313.8);
    expect(get("scotland.giftAid.2025-26.110000.net1000")).toBe(36_920.05);
    expect(get("scotland.giftAid.2025-26.130000.net1000")).toBe(49_716.1);
    expect(get("scotland.giftAid.2026-27.30000.net1000")).toBe(3446.33);
    expect(get("scotland.giftAid.2026-27.60000.net1000")).toBe(12_907.05);
    expect(get("scotland.giftAid.2026-27.110000.net1000")).toBe(36_888.3);
    expect(get("scotland.giftAid.2020-21.30000.net1000")).toBe(3515.07);
    expect(get("scotland.giftAid.2020-21.26000.net1000")).toBe(2679.15);
    expect(get("scotland.giftAid.2020-21.27000.net1000")).toBe(2885.07);
    expect(get("scotland.giftAid.2020-21.60000.net1000")).toBe(12_879.07);
    expect(get("scotland.giftAid.2020-21.110000.net1000")).toBe(35_172.82);
    expect(get("scotland.giftAid.2020-21.160000.net1000")).toBe(59_441.57);
  });
});
