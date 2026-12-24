import { describe, expect, it } from "vite-plus/test";
import {
  estimateHomeEquity,
  homeEquityParts,
  isResidentialHomeAccount,
  pickHomeProperty,
} from "./home-equity.js";

/** A mortgage linked to one of the properties. */
const linkedMortgage = (over: { linkedAccountId: string; accountSubtype?: string }) => ({
  id: "m",
  type: "Mortgage",
  name: "Lloyds",
  ...over,
});

describe("estimateHomeEquity", () => {
  it("is value less mortgage for a home held solely", () => {
    // 300,000 - 200,000 = 100,000; both held solely (100%), so yours = 100,000.
    expect(estimateHomeEquity({ homeValue: 300_000, mortgageBalance: 200_000 })).toEqual({
      whole: 100_000,
      yours: 100_000,
    });
  });

  it("treats null shares as sole", () => {
    // 250,000 - 150,000 = 100,000; null shares mean 100%, so yours = 100,000.
    expect(
      estimateHomeEquity({
        homeValue: 250_000,
        homeSharePercent: null,
        mortgageBalance: 150_000,
        mortgageSharePercent: null,
      }),
    ).toEqual({ whole: 100_000, yours: 100_000 });
  });

  it("gives half the equity when the home and the mortgage are both 50% joint", () => {
    // Whole: 400,000 - 240,000 = 160,000.
    // Yours: 400,000 x 50 / 100 - 240,000 x 50 / 100 = 200,000 - 120,000 = 80,000.
    expect(
      estimateHomeEquity({
        homeValue: 400_000,
        homeSharePercent: 50,
        mortgageBalance: 240_000,
        mortgageSharePercent: 50,
      }),
    ).toEqual({ whole: 160_000, yours: 80_000 });
  });

  it("gives the equity at a share other than half", () => {
    // Whole: 350,000 - 125,000 = 225,000.
    // Yours: 350,000 x 40 / 100 - 125,000 x 40 / 100 = 140,000 - 50,000 = 90,000.
    expect(
      estimateHomeEquity({
        homeValue: 350_000,
        homeSharePercent: 40,
        mortgageBalance: 125_000,
        mortgageSharePercent: 40,
      }),
    ).toEqual({ whole: 225_000, yours: 90_000 });
  });

  it("takes each side at its own share when the shares differ", () => {
    // Sole home, 50% joint mortgage. Whole: 300,000 - 200,000 = 100,000.
    // Yours: 300,000 x 100 / 100 - 200,000 x 50 / 100 = 300,000 - 100,000 = 200,000.
    expect(
      estimateHomeEquity({
        homeValue: 300_000,
        homeSharePercent: null,
        mortgageBalance: 200_000,
        mortgageSharePercent: 50,
      }),
    ).toEqual({ whole: 100_000, yours: 200_000 });
  });

  it("is the whole value when there is no mortgage", () => {
    // Missing balance counts as 0 owed: 275,000 - 0 = 275,000.
    expect(estimateHomeEquity({ homeValue: 275_000 })).toEqual({
      whole: 275_000,
      yours: 275_000,
    });
  });

  it("returns negative equity as a negative number", () => {
    // Whole: 180,000 - 195,000 = -15,000.
    // Yours at 50% of each: 90,000 - 97,500 = -7,500.
    expect(
      estimateHomeEquity({
        homeValue: 180_000,
        homeSharePercent: 50,
        mortgageBalance: 195_000,
        mortgageSharePercent: 50,
      }),
    ).toEqual({ whole: -15_000, yours: -7500 });
  });

  it("is unknown when no value above 0 is known", () => {
    // No value means no equity figure at all, never a made-up 0 or minus the mortgage.
    expect(estimateHomeEquity({ homeValue: null, mortgageBalance: 100_000 })).toBeNull();
    expect(estimateHomeEquity({ homeValue: 0, mortgageBalance: 100_000 })).toBeNull();
    expect(estimateHomeEquity({ homeValue: undefined })).toBeNull();
  });
});

describe("pickHomeProperty", () => {
  const home = { id: "h", name: "Home (your estimate)", type: "Property" };
  const rental = { id: "r", name: "Rental flat", type: "Property" };
  const btl = { id: "b", name: "Buy-to-let flat", type: "Property" };
  const mortgage = { id: "m", name: "Mortgage", type: "Mortgage" };

  it("gives the one Property account that is not buy to let as the home", () => {
    expect(pickHomeProperty([mortgage, home, btl])).toEqual({ status: "one", account: home });
  });

  it("gives no home when every property is buy to let or there is none", () => {
    expect(pickHomeProperty([mortgage, btl])).toEqual({ status: "none" });
    expect(pickHomeProperty([])).toEqual({ status: "none" });
  });

  it("is ambiguous when two properties could each be the home", () => {
    expect(pickHomeProperty([home, rental, btl])).toEqual({
      status: "ambiguous",
      accounts: [home, rental],
    });
  });

  it("takes the one a residential mortgage is linked to as the home", () => {
    const homes = [
      { id: "h", type: "Property", name: "Home" },
      { id: "f", type: "Property", name: "Rental flat" },
    ] as const;
    expect(pickHomeProperty([...homes, linkedMortgage({ linkedAccountId: "h" })])).toEqual({
      status: "one",
      account: homes[0],
    });
    // Another mortgage with no link may be on the other property: still no way to tell.
    expect(
      pickHomeProperty([
        ...homes,
        linkedMortgage({ linkedAccountId: "h" }),
        { id: "m2", type: "Mortgage", name: "Halifax" },
      ]).status,
    ).toBe("ambiguous");
    // A buy-to-let mortgage's link names a rental, never the home.
    expect(
      pickHomeProperty([
        ...homes,
        linkedMortgage({ linkedAccountId: "f", accountSubtype: "btl_mortgage" }),
      ]).status,
    ).toBe("ambiguous");
    // Two residential mortgages on two homes: still no way to tell.
    expect(
      pickHomeProperty([
        ...homes,
        linkedMortgage({ linkedAccountId: "h" }),
        { ...linkedMortgage({ linkedAccountId: "f" }), id: "m2" },
      ]).status,
    ).toBe("ambiguous");
    // One on a home and one on a rental: the home is the one with a mortgage on it.
    expect(
      pickHomeProperty([
        ...homes,
        btl,
        linkedMortgage({ linkedAccountId: "h" }),
        { ...linkedMortgage({ linkedAccountId: "b" }), id: "m2" },
      ]),
    ).toEqual({ status: "one", account: homes[0] });
  });

  it("for one mortgage, reads only that mortgage's own link", () => {
    const second = { id: "f", name: "Flat", type: "Property" };
    const own = { ...mortgage, linkedAccountId: "h" };
    const other = { ...mortgage, id: "m2", linkedAccountId: "f" };
    const accounts = [home, second, own, other];
    expect(pickHomeProperty(accounts, { forMortgageId: "m" })).toEqual({
      status: "one",
      account: home,
    });
    expect(pickHomeProperty(accounts, { forMortgageId: "m2" })).toEqual({
      status: "one",
      account: second,
    });
    expect(pickHomeProperty([home, second, mortgage, other], { forMortgageId: "m" }).status).toBe(
      "ambiguous",
    );
  });

  /** The home, a rental and two mortgages: what the first mortgage's home reads as, by their links. */
  const forOwn = (own: string, other: string) =>
    pickHomeProperty(
      [
        home,
        btl,
        { id: "s", name: "Savings", type: "Savings" },
        { ...mortgage, linkedAccountId: own },
        { ...mortgage, id: "m2", linkedAccountId: other },
      ],
      { forMortgageId: "m" },
    ).status;

  it("with one home, leaves it out only for a mortgage on another property when the home is taken", () => {
    // Two mortgages on the one home: it is this one's home too.
    expect(forOwn("h", "h")).toBe("one");
    // This one is on the rental and the home has its own mortgage.
    expect(forOwn("b", "h")).toBe("ambiguous");
    // Both on the rental: no mortgage claims the home.
    expect(forOwn("b", "b")).toBe("one");
    // A link to something that is not a property says nothing.
    expect(forOwn("s", "h")).toBe("one");
  });
});

describe("isResidentialHomeAccount", () => {
  it("counts a Property account that is not buy to let as a home", () => {
    expect(isResidentialHomeAccount({ type: "Property", name: "Home (your estimate)" })).toBe(true);
    expect(isResidentialHomeAccount({ type: "property", name: "Flat" })).toBe(true);
  });

  it("leaves out buy to let property and every other type", () => {
    expect(isResidentialHomeAccount({ type: "Property", name: "Buy to let flat" })).toBe(false);
    expect(isResidentialHomeAccount({ type: "Property", name: "BTL house" })).toBe(false);
    expect(isResidentialHomeAccount({ type: "Mortgage", name: "Home" })).toBe(false);
    expect(isResidentialHomeAccount({ type: "Saving", name: "House deposit" })).toBe(false);
    expect(isResidentialHomeAccount({ type: null, name: "Home" })).toBe(false);
  });
});

describe("home equity with a saved home and a saved rental (system audit slice 4)", () => {
  const home = { type: "Property", name: "Home", accountSubtype: "home", value: 310_000 };
  const rental = { type: "Property", name: "Flat 2", accountSubtype: "rental", value: 200_000 };

  it("picks the saved home and leaves the rental out", () => {
    expect(pickHomeProperty([rental, home])).toEqual({ status: "one", account: home });
    // Before slice 4 "Flat 2" (no kind, name not buy to let) made this ambiguous.
  });

  it("a saved home wins over a property with no kind saved", () => {
    const untyped = { type: "Property", name: "Cottage", accountSubtype: null };
    expect(pickHomeProperty([untyped, home])).toEqual({ status: "one", account: home });
  });

  it("only a rental means no home", () => {
    expect(pickHomeProperty([rental])).toEqual({ status: "none" });
  });

  it("works out equity on the home only: 310,000 - 186,000 = 124,000", () => {
    // Home 310,000 at 40% joint, mortgage 186,000 at 40% joint. The rental's 200,000 is not added.
    // Whole: 310,000 - 186,000 = 124,000.
    // Yours: 310,000 x 40 / 100 - 186,000 x 40 / 100 = 124,000 - 74,400 = 49,600.
    const picked = pickHomeProperty([rental, home]);
    const homeValue = picked.status === "one" ? picked.account.value : null;
    expect(
      estimateHomeEquity({
        homeValue,
        homeSharePercent: 40,
        mortgageBalance: 186_000,
        mortgageSharePercent: 40,
      }),
    ).toEqual({ whole: 124_000, yours: 49_600 });
  });

  it("allows the home and the mortgage to hold different shares (decision 14 B)", () => {
    // Home 310,000 at 50%, mortgage 186,000 at 40%.
    // Yours: 310,000 x 50 / 100 - 186,000 x 40 / 100 = 155,000 - 74,400 = 80,600.
    expect(
      estimateHomeEquity({
        homeValue: 310_000,
        homeSharePercent: 50,
        mortgageBalance: 186_000,
        mortgageSharePercent: 40,
      }),
    ).toEqual({ whole: 124_000, yours: 80_600 });
  });
});

describe("homeEquityParts", () => {
  it("splits a home into what is owed and the equity", () => {
    // 240,000 - 148,200 = 91,800; 148,200 / 240,000 = 0.6175.
    expect(homeEquityParts({ homeValue: 240_000, mortgageBalance: -148_200 })).toEqual({
      home: 240_000,
      owed: 148_200,
      equity: 91_800,
      owedFraction: 0.6175,
    });
  });

  it("takes the home and the mortgage each at the user's own share", () => {
    // 310,000 x 50% = 155,000; 186,000 x 40% = 74,400; 155,000 - 74,400 = 80,600.
    expect(
      homeEquityParts({
        homeValue: 310_000,
        homeSharePercent: 50,
        mortgageBalance: 186_000,
        mortgageSharePercent: 40,
      }),
    ).toEqual({ home: 155_000, owed: 74_400, equity: 80_600, owedFraction: 0.48 });
  });

  it("draws no equity when the home is worth just what is owed", () => {
    expect(homeEquityParts({ homeValue: 100, mortgageBalance: 100 })?.owedFraction).toBe(1);
  });

  it.each([
    ["no home value", { homeValue: null, mortgageBalance: 100 }],
    ["more owed than the home is worth", { homeValue: 100, mortgageBalance: 101 }],
    ["nothing owed", { homeValue: 100, mortgageBalance: 0 }],
  ])("is null with %s", (_name, input) => {
    expect(homeEquityParts(input)).toBeNull();
  });
});
