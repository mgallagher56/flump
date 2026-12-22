import { describe, expect, it } from "vite-plus/test";
import { plansForTwoFrom, plusLookupKey, plusProduct } from "./plus-products";

describe("Flump Plus products", () => {
  it("reads each product Flump sells, and nothing else", () => {
    expect(plusProduct("flump_plus_monthly")).toEqual({ plan: "monthly", people: 1 });
    expect(plusProduct("flump_plus_annual")).toEqual({ plan: "annual", people: 1 });
    expect(plusProduct("flump_plus_two_monthly")).toEqual({ plan: "monthly", people: 2 });
    expect(plusProduct("flump_plus_two_annual")).toEqual({ plan: "annual", people: 2 });
    for (const other of ["flump_plus_two", "flump_plus_lifetime", "", null, undefined]) {
      expect(plusProduct(other)).toBeNull();
    }
  });

  it("names each product by the key it is read from", () => {
    for (const plan of ["monthly", "annual"] as const) {
      for (const people of [1, 2] as const) {
        expect(plusProduct(plusLookupKey(plan, people))).toEqual({ plan, people });
      }
    }
  });

  it("moves a year for one only to a year for two, and a month to either", () => {
    expect(plansForTwoFrom("annual")).toEqual(["annual"]);
    expect(plansForTwoFrom("monthly")).toEqual(["monthly", "annual"]);
  });
});
