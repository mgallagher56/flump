// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  homeDeletePlan,
  homeFormFromPair,
  homeFormProblems,
  homeFormRequest,
  homeFormSavesProperty,
  homeFormSections,
  homePairChoices,
  homePairChoose,
  homePairFor,
  isHomeFormAccountType,
  mortgageKindFor,
  newHomeForm,
} from "./home-form.js";
import type { HomePairAccount } from "./home-form.js";

const home: HomePairAccount = {
  id: "p1",
  name: "Home",
  type: "Property",
  accountSubtype: "home",
  balance: 350_000,
  ownership: "sole",
  sharePercent: null,
  updatedAt: "2026-12-01T10:00:00.000Z",
};
const mortgage: HomePairAccount = {
  id: "m1",
  name: "Nationwide",
  type: "Mortgage",
  accountSubtype: "residential_mortgage",
  // Stored as minus the amount owed.
  balance: -200_000,
  interestRate: 4.5,
  monthlyContribution: 1100,
  termMonths: 300,
  fixedRateEndDate: "2028-03-31",
  repaymentType: "repayment",
  linkedAccountId: "p1",
  ownership: "sole",
  sharePercent: null,
  updatedAt: "2026-12-02T10:00:00.000Z",
};

describe("which rows open the combined form", () => {
  it("is a Property or a Mortgage only", () => {
    expect(isHomeFormAccountType("Property")).toBe(true);
    expect(isHomeFormAccountType("Mortgage")).toBe(true);
    expect(isHomeFormAccountType("Loan")).toBe(false);
    expect(isHomeFormAccountType(undefined)).toBe(false);
  });

  it("maps the property's kind to the mortgage's", () => {
    expect(mortgageKindFor("home")).toBe("residential_mortgage");
    expect(mortgageKindFor("rental")).toBe("btl_mortgage");
    expect(mortgageKindFor("")).toBe("");
  });
});

describe("the pair a row opens", () => {
  it("follows the link from either side", () => {
    const accounts = [home, mortgage];
    expect(homePairFor(mortgage, accounts)).toEqual({ property: home, mortgage });
    expect(homePairFor(home, accounts)).toEqual({ property: home, mortgage });
    expect(homePairChoices(mortgage, accounts).side).toBeNull();
    expect(homePairChoices(home, accounts).side).toBeNull();
  });

  it("pairs an unlinked mortgage with the one free property of its kind, and offers it", () => {
    const loose = { ...mortgage, linkedAccountId: null };
    const rental = { ...home, id: "p2", name: "Flat", accountSubtype: "rental" };
    const accounts = [home, rental, loose];
    expect(homePairChoices(loose, accounts)).toEqual({
      side: "property",
      options: [{ id: "p1", name: "Home" }],
    });
    expect(homePairFor(loose, accounts)).toEqual({ property: home, mortgage: loose });
  });

  it("leaves an unlinked mortgage alone when two properties could be it", () => {
    const loose = { ...mortgage, linkedAccountId: null };
    const other = { ...home, id: "p3", name: "Cottage", accountSubtype: null };
    const accounts = [home, other, loose];
    expect(homePairChoices(loose, accounts).options).toHaveLength(2);
    expect(homePairFor(loose, accounts)).toEqual({ property: null, mortgage: loose });
    expect(homePairChoose(loose, accounts, "p3")).toEqual({ property: other, mortgage: loose });
    expect(homePairChoose(loose, accounts, "")).toEqual({ property: null, mortgage: loose });
  });

  it("never offers a property another mortgage is on", () => {
    const loose = { ...mortgage, id: "m2", linkedAccountId: null };
    expect(homePairChoices(loose, [home, mortgage, loose]).options).toEqual([]);
  });

  it("offers a property with no mortgage the unlinked mortgages of its kind", () => {
    const loose = { ...mortgage, linkedAccountId: null };
    const btl = { ...mortgage, id: "m3", accountSubtype: "btl_mortgage", linkedAccountId: null };
    const accounts = [home, loose, btl];
    expect(homePairChoices(home, accounts)).toEqual({
      side: "mortgage",
      options: [{ id: "m1", name: "Nationwide" }],
    });
    expect(homePairFor(home, accounts)).toEqual({ property: home, mortgage: loose });
    expect(homePairFor(home, [home])).toEqual({ property: home, mortgage: null });
  });
});

describe("the form's state", () => {
  it("starts an add as a home with no mortgage and one sole ownership", () => {
    const s = newHomeForm();
    expect(s).toMatchObject({
      name: "",
      kind: "home",
      value: "",
      ownership: "sole",
      hasMortgage: false,
      mortgageName: "Mortgage",
      splitOwnership: false,
    });
  });

  it("opens a saved pair with the amount owed shown positive and the term split", () => {
    const s = homeFormFromPair({ property: home, mortgage });
    // 300 months = 25 years 0 months; -200000 stored shows as 200000 owed.
    expect(s).toMatchObject({
      name: "Home",
      kind: "home",
      value: "350000",
      hasMortgage: true,
      mortgageName: "Nationwide",
      owed: "200000",
      interestRate: "4.5",
      monthlyPayment: "1100",
      termYears: "25",
      termExtraMonths: "0",
      fixedRateEndDate: "2028-03-31",
      repaymentType: "repayment",
      splitOwnership: false,
    });
  });

  it("keeps both ownerships when the saved pair differs (decision 14 B)", () => {
    const jointHome = { ...home, ownership: "joint", sharePercent: 50 };
    const s = homeFormFromPair({ property: jointHome, mortgage });
    expect(s.splitOwnership).toBe(true);
    expect(s.ownership).toBe("joint");
    expect(s.sharePercent).toBe(50);
    expect(s.mortgageOwnership).toBe("sole");
    // Same ownership, different share: still split.
    const s2 = homeFormFromPair({
      property: jointHome,
      mortgage: { ...mortgage, ownership: "joint", sharePercent: 60 },
    });
    expect(s2.splitOwnership).toBe(true);
    expect(s2.mortgageSharePercent).toBe(60);
    // Same both: one.
    const s3 = homeFormFromPair({
      property: jointHome,
      mortgage: { ...mortgage, ownership: "joint", sharePercent: 50 },
    });
    expect(s3.splitOwnership).toBe(false);
  });

  it("takes a lone mortgage's kind for the form, and names a property it adds Home", () => {
    const btl = { ...mortgage, accountSubtype: "btl_mortgage", linkedAccountId: null };
    const s = homeFormFromPair({ property: null, mortgage: btl });
    expect(s.kind).toBe("rental");
    expect(s.name).toBe("Home");
    expect(s.value).toBe("");
  });

  it("lists the sections in order, with ownership only when shown", () => {
    expect(homeFormSections({ showsOwnership: false }).map((x) => x.id)).toEqual([
      "about",
      "worth",
      "mortgage",
    ]);
    expect(homeFormSections({ showsOwnership: true }).map((x) => x.heading)).toEqual([
      "About the property",
      "What it is worth",
      "Who it belongs to",
      "Mortgage",
    ]);
  });

  it("asks for a name only for a row it saves", () => {
    const empty = { property: null, mortgage: null };
    expect(homeFormProblems(empty, { ...newHomeForm(), name: " " })).toEqual({
      name: "Enter a name",
    });
    // A mortgage with no value saves no property, so the property needs no name.
    const lone = { ...newHomeForm(), name: "", hasMortgage: true };
    expect(homeFormSavesProperty(empty, lone)).toBe(false);
    expect(homeFormProblems(empty, lone)).toEqual({});
    expect(homeFormProblems(empty, { ...lone, mortgageName: "" })).toEqual({
      mortgageName: "Enter a name",
    });
    expect(homeFormSavesProperty(empty, { ...lone, value: "1" })).toBe(true);
  });
});

describe("what an add sends", () => {
  const empty = { property: null, mortgage: null };

  it("adds a home owned outright as one Property row", () => {
    const s = { ...newHomeForm(), name: "Flat 2", value: "240000" };
    expect(homeFormRequest({ pair: empty, opened: s, current: s })).toEqual({
      kind: "create",
      body: {
        name: "Flat 2",
        type: "Property",
        accountSubtype: "home",
        balance: 240_000,
        ownership: "sole",
        sharePercent: null,
      },
    });
  });

  it("adds both rows, linked, when there is a mortgage and a value", () => {
    const s = {
      ...newHomeForm(),
      name: "Home",
      value: "350000",
      hasMortgage: true,
      mortgageName: "Nationwide",
      owed: "200000",
      interestRate: "4.5",
      monthlyPayment: "1100",
      termYears: "25",
      termExtraMonths: "6",
      repaymentType: "repayment",
      fixedRateEndDate: "2028-03-31",
    };
    expect(homeFormRequest({ pair: empty, opened: s, current: s })).toEqual({
      kind: "createWithProperty",
      body: {
        mortgage: {
          name: "Nationwide",
          ownership: "sole",
          sharePercent: null,
          accountSubtype: "residential_mortgage",
          // Owed 200,000 is stored as -200,000.
          balance: -200_000,
          interestRate: 4.5,
          monthlyContribution: 1100,
          // 25 years 6 months = 25 * 12 + 6 = 306 months.
          termMonths: 306,
          fixedRateEndDate: "2028-03-31",
          repaymentType: "repayment",
        },
        property: { name: "Home", balance: 350_000, ownership: "sole" },
      },
    });
  });

  it("gives a joint pair's property the same share, and a rental a buy-to-let mortgage", () => {
    const s = {
      ...newHomeForm(),
      name: "Flat",
      kind: "rental" as const,
      value: "180000.555",
      hasMortgage: true,
      owed: "90000",
      ownership: "joint" as const,
      sharePercent: 40,
    };
    const request = homeFormRequest({ pair: empty, opened: s, current: s });
    expect(request.kind).toBe("createWithProperty");
    if (request.kind !== "createWithProperty") {
      return;
    }
    expect(request.body.mortgage).toMatchObject({
      accountSubtype: "btl_mortgage",
      ownership: "joint",
      sharePercent: 40,
      balance: -90_000,
    });
    // 180,000.555 rounds to 180,000.56 (2 dp, the contract's rule).
    expect(request.body.property).toEqual({
      name: "Flat",
      balance: 180_000.56,
      ownership: "joint",
      sharePercent: 40,
    });
  });

  it("adds the mortgage alone, unlinked, when no value is typed", () => {
    const s = { ...newHomeForm(), hasMortgage: true, owed: "150000" };
    expect(homeFormRequest({ pair: empty, opened: s, current: s })).toEqual({
      kind: "create",
      body: {
        name: "Mortgage",
        type: "Mortgage",
        ownership: "sole",
        sharePercent: null,
        accountSubtype: "residential_mortgage",
        balance: -150_000,
      },
    });
  });
});

describe("what an edit sends", () => {
  const pair = { property: home, mortgage };

  it("sends nothing when nothing changed", () => {
    const s = homeFormFromPair(pair);
    expect(homeFormRequest({ pair, opened: s, current: { ...s } })).toEqual({ kind: "none" });
  });

  it("sends only the changed side, with its version", () => {
    const opened = homeFormFromPair(pair);
    const current = { ...opened, owed: "198500" };
    expect(homeFormRequest({ pair, opened, current })).toEqual({
      kind: "savePair",
      body: {
        mortgage: {
          accountId: "m1",
          expectedUpdatedAt: "2026-12-02T10:00:00.000Z",
          fields: { balance: -198_500 },
        },
      },
    });
  });

  it("changes both rows' kind and ownership together", () => {
    const opened = homeFormFromPair(pair);
    const current = {
      ...opened,
      kind: "rental" as const,
      value: "360000",
      ownership: "joint" as const,
      sharePercent: 50,
    };
    expect(homeFormRequest({ pair, opened, current })).toEqual({
      kind: "savePair",
      body: {
        property: {
          accountId: "p1",
          expectedUpdatedAt: "2026-12-01T10:00:00.000Z",
          fields: {
            accountSubtype: "rental",
            balance: 360_000,
            ownership: "joint",
            sharePercent: 50,
          },
        },
        mortgage: {
          accountId: "m1",
          expectedUpdatedAt: "2026-12-02T10:00:00.000Z",
          fields: { accountSubtype: "btl_mortgage", ownership: "joint", sharePercent: 50 },
        },
      },
    });
  });

  it("changes only the property's share when the saved pair differs", () => {
    const jointHome = { ...home, ownership: "joint", sharePercent: 50 };
    const split = { property: jointHome, mortgage };
    const opened = homeFormFromPair(split);
    const current = { ...opened, sharePercent: 60 };
    expect(homeFormRequest({ pair: split, opened, current })).toEqual({
      kind: "savePair",
      body: {
        property: {
          accountId: "p1",
          expectedUpdatedAt: "2026-12-01T10:00:00.000Z",
          fields: { sharePercent: 60 },
        },
      },
    });
  });

  it("adds a linked mortgage to a saved home", () => {
    const only = { property: home, mortgage: null };
    const opened = homeFormFromPair(only);
    const current = { ...opened, hasMortgage: true, owed: "100000" };
    expect(homeFormRequest({ pair: only, opened, current })).toEqual({
      kind: "savePair",
      body: {
        property: { accountId: "p1", expectedUpdatedAt: "2026-12-01T10:00:00.000Z", fields: {} },
        mortgage: {
          fields: {
            name: "Mortgage",
            ownership: "sole",
            sharePercent: null,
            accountSubtype: "residential_mortgage",
            balance: -100_000,
          },
        },
      },
    });
  });

  it("adds the property to a lone mortgage when a value is typed, else edits the mortgage alone", () => {
    const lone = { ...mortgage, linkedAccountId: null };
    const only = { property: null, mortgage: lone };
    const opened = homeFormFromPair(only);
    const withValue = homeFormRequest({
      pair: only,
      opened,
      current: { ...opened, value: "300000" },
    });
    expect(withValue).toEqual({
      kind: "savePair",
      body: {
        property: {
          fields: {
            name: "Home",
            ownership: "sole",
            sharePercent: null,
            accountSubtype: "home",
            balance: 300_000,
          },
        },
        mortgage: { accountId: "m1", expectedUpdatedAt: "2026-12-02T10:00:00.000Z", fields: {} },
      },
    });
    expect(homeFormRequest({ pair: only, opened, current: { ...opened, value: "0" } })).toEqual({
      kind: "none",
    });
  });

  it("links a pair found by the pairing rule, even with no field changed", () => {
    const lone = { ...mortgage, linkedAccountId: null };
    const found = { property: home, mortgage: lone };
    const s = homeFormFromPair(found);
    expect(homeFormRequest({ pair: found, opened: s, current: s })).toEqual({
      kind: "savePair",
      body: {
        property: { accountId: "p1", expectedUpdatedAt: "2026-12-01T10:00:00.000Z", fields: {} },
        mortgage: { accountId: "m1", expectedUpdatedAt: "2026-12-02T10:00:00.000Z", fields: {} },
      },
    });
  });

  it("never removes a saved mortgage when the switch is off", () => {
    const opened = homeFormFromPair(pair);
    const request = homeFormRequest({ pair, opened, current: { ...opened, hasMortgage: false } });
    expect(request).toEqual({ kind: "none" });
  });
});

describe("delete", () => {
  it("names both rows of a pair", () => {
    expect(homeDeletePlan({ property: home, mortgage })).toEqual({
      propertyId: "p1",
      mortgageId: "m1",
      title: "Delete Home and Nationwide?",
      body: "Both balance histories will be deleted too. This cannot be undone.",
      confirmLabel: "Delete both",
    });
  });

  it("names the one row of a home owned outright or a lone mortgage", () => {
    expect(homeDeletePlan({ property: home, mortgage: null })).toEqual({
      propertyId: "p1",
      title: "Delete Home?",
      body: "Its balance history will be deleted too. This cannot be undone.",
      confirmLabel: "Delete Home",
    });
    expect(homeDeletePlan({ property: null, mortgage })).toMatchObject({
      mortgageId: "m1",
      confirmLabel: "Delete Nationwide",
    });
  });
});
