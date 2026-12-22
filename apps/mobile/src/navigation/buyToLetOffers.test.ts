import { kindOptionsFor, offersBuyToLet } from "./buyToLetOffers";

const OPTIONS = [
  { value: "residential" },
  { value: "btl_mortgage" },
  { value: "rental" },
  { value: "main_home" },
];

describe("offersBuyToLet", () => {
  it("is on only when the landlord switch is stored on", () => {
    expect(offersBuyToLet(undefined)).toBe(false);
    expect(offersBuyToLet([])).toBe(false);
    expect(offersBuyToLet(["accounts", "mortgage"])).toBe(false);
    expect(offersBuyToLet(["accounts", "landlord"])).toBe(true);
  });

  it("follows the UK's landlord rules: off in Ireland whatever was saved", () => {
    expect(offersBuyToLet(["accounts", "landlord"], "GB")).toBe(true);
    expect(offersBuyToLet(["accounts", "landlord"], "IE")).toBe(false);
  });
});

describe("kindOptionsFor", () => {
  it("drops the buy to let kinds while landlord is off", () => {
    expect(kindOptionsFor(OPTIONS, false, "").map((o) => o.value)).toEqual([
      "residential",
      "main_home",
    ]);
  });

  it("keeps the kind the row holds, and every kind while landlord is on", () => {
    expect(kindOptionsFor(OPTIONS, false, "rental").map((o) => o.value)).toEqual([
      "residential",
      "rental",
      "main_home",
    ]);
    expect(kindOptionsFor(OPTIONS, true, "")).toHaveLength(4);
  });
});
