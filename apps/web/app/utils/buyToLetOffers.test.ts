// @vitest-environment node
import { MORTGAGE_SUBTYPE_OPTIONS, PROPERTY_SUBTYPE_OPTIONS } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import { kindOptionsFor, offersBuyToLet } from "./buyToLetOffers";

const values = (options: ReadonlyArray<{ value: string }>) => options.map((o) => o.value);

describe("buy to let offers follow the landlord switch", () => {
  it("is on only with the landlord switch, which nothing stored leaves off", () => {
    expect(offersBuyToLet(["accounts", "landlord"])).toBe(true);
    expect(offersBuyToLet(["accounts", "mortgage"])).toBe(false);
    expect(offersBuyToLet([])).toBe(false);
    expect(offersBuyToLet(null)).toBe(false);
  });

  it("drops the buy to let kinds while the switch is off", () => {
    expect(values(kindOptionsFor(PROPERTY_SUBTYPE_OPTIONS, false, ""))).toEqual(["home"]);
    expect(values(kindOptionsFor(MORTGAGE_SUBTYPE_OPTIONS, false, "residential_mortgage"))).toEqual(
      ["residential_mortgage"],
    );
    expect(values(kindOptionsFor(PROPERTY_SUBTYPE_OPTIONS, true, ""))).toEqual(["home", "rental"]);
  });

  it("keeps the kind a saved row holds, so a buy to let row still shows it", () => {
    expect(values(kindOptionsFor(PROPERTY_SUBTYPE_OPTIONS, false, "rental"))).toEqual([
      "home",
      "rental",
    ]);
    expect(values(kindOptionsFor(MORTGAGE_SUBTYPE_OPTIONS, false, "btl_mortgage"))).toEqual([
      "residential_mortgage",
      "btl_mortgage",
    ]);
  });
});

describe("buy to let offers by country", () => {
  it("offers none outside the UK, even with the switch saved on", () => {
    expect(offersBuyToLet(["accounts", "landlord"], "IE")).toBe(false);
    expect(offersBuyToLet(["accounts", "landlord"], "GB")).toBe(true);
  });
});
