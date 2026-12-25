// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  deleteMortgageTitle,
  homeDeletePlan,
  homeEquityOwed,
  homeFormFromPair,
  homeFormProblems,
  homeFormRequest,
  homeFormSavesProperty,
  homeFormSections,
  homePairChoices,
  homePairChoose,
  homePairFor,
  homePairToSave,
  isHomeFormAccountType,
  mortgageKindFor,
  newHomeForm,
  otherMortgagesNote,
} from "./home-form.js";
import type { HomeFormState, HomePair, HomePairAccount } from "./home-form.js";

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

  it("offers an unlinked mortgage the one free property of its kind, but opens it alone", () => {
    const loose = { ...mortgage, linkedAccountId: null };
    const rental = { ...home, id: "p2", name: "Flat", accountSubtype: "rental" };
    const accounts = [home, rental, loose];
    expect(homePairChoices(loose, accounts)).toEqual({
      side: "property",
      options: [{ id: "p1", name: "Home" }],
    });
    // Only the saved link pairs rows on an edit: linking is the person's choice.
    expect(homePairFor(loose, accounts)).toEqual({ property: null, mortgage: loose });
  });

  it("never links or deletes a row the person did not link, on an unchanged save", () => {
    const loose = { ...mortgage, linkedAccountId: null };
    for (const opened of [loose, home]) {
      const pair = homePairFor(opened, [home, loose]);
      const s = homeFormFromPair(pair);
      expect(homeFormRequest({ pair, opened: s, current: { ...s } })).toEqual({ kind: "none" });
      const plan = homeDeletePlan(pair);
      expect(plan?.propertyId === undefined || plan.mortgageIds.length === 0).toBe(true);
    }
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
    expect(homePairFor(home, accounts)).toEqual({ property: home, mortgage: null });
    expect(homePairChoose(home, accounts, "m1")).toEqual({ property: home, mortgage: loose });
    expect(homePairFor(home, [home])).toEqual({ property: home, mortgage: null });
  });

  it("opens a property with several mortgages on the first, naming the others", () => {
    const second = {
      ...mortgage,
      id: "m2",
      name: "Barclays",
      updatedAt: "2026-12-03T10:00:00.000Z",
    };
    const accounts = [home, mortgage, second];
    expect(homePairFor(home, accounts)).toEqual({
      property: home,
      mortgage,
      otherMortgages: [second],
    });
    expect(homePairFor(second, accounts)).toEqual({
      property: home,
      mortgage: second,
      otherMortgages: [mortgage],
    });
    expect(otherMortgagesNote(homePairFor(home, accounts))).toBe(
      "Barclays is also on this property. Edit it from its own row.",
    );
    const third = { ...mortgage, id: "m3", name: "HSBC" };
    expect(otherMortgagesNote(homePairFor(third, [...accounts, third]))).toBe(
      "Nationwide and Barclays are also on this property. Edit each from its own row.",
    );
    expect(otherMortgagesNote({ property: home, mortgage })).toBeNull();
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
      kind: "savePair",
      body: {
        property: {
          fields: {
            name: "Flat 2",
            accountSubtype: "home",
            balance: 240_000,
            ownership: "sole",
            sharePercent: null,
          },
        },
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
      kind: "savePair",
      body: {
        mortgage: {
          fields: {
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
        },
        property: {
          fields: {
            name: "Home",
            accountSubtype: "home",
            balance: 350_000,
            ownership: "sole",
            sharePercent: null,
          },
        },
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
    expect(request.kind).toBe("savePair");
    if (request.kind !== "savePair") {
      return;
    }
    expect(request.body.mortgage?.fields).toMatchObject({
      accountSubtype: "btl_mortgage",
      ownership: "joint",
      sharePercent: 40,
      balance: -90_000,
    });
    // 180,000.555 rounds to 180,000.56 (2 dp, the contract's rule).
    expect(request.body.property?.fields).toEqual({
      name: "Flat",
      accountSubtype: "rental",
      balance: 180_000.56,
      ownership: "joint",
      sharePercent: 40,
    });
  });

  it("adds the mortgage alone, unlinked, when no value is typed", () => {
    const s = { ...newHomeForm(), hasMortgage: true, owed: "150000" };
    expect(homeFormRequest({ pair: empty, opened: s, current: s })).toEqual({
      kind: "savePair",
      body: {
        mortgage: {
          fields: {
            name: "Mortgage",
            ownership: "sole",
            sharePercent: null,
            accountSubtype: "residential_mortgage",
            balance: -150_000,
          },
        },
      },
    });
  });
});

const fieldsOf = (request: ReturnType<typeof homeFormRequest>) =>
  request.kind === "savePair"
    ? [request.body.property?.fields.heldBefore, request.body.mortgage?.fields.heldBefore]
    : request.kind;

describe("the already owned answer", () => {
  const empty = { property: null, mortgage: null };

  it("is one answer for a new home and its mortgage, sent only when both are new", () => {
    const s = {
      ...newHomeForm({ name: "Home", hasMortgage: true }),
      value: "350000",
      owed: "200000",
    };
    expect(s).toMatchObject({ heldBefore: true, splitHeldBefore: false });
    expect(fieldsOf(homeFormRequest({ pair: empty, opened: s, current: s }))).toEqual([
      undefined,
      undefined,
    ]);
    const bought = { ...s, heldBefore: false };
    expect(fieldsOf(homeFormRequest({ pair: empty, opened: s, current: bought }))).toEqual([
      false,
      false,
    ]);
  });

  it("is one answer for a saved pair that agrees, and changes both rows", () => {
    const pair = {
      property: { ...home, heldBefore: false },
      mortgage: { ...mortgage, heldBefore: false },
    };
    const opened = homeFormFromPair(pair);
    expect(opened).toMatchObject({ heldBefore: false, splitHeldBefore: false });
    const request = homeFormRequest({ pair, opened, current: { ...opened, heldBefore: true } });
    expect(fieldsOf(request)).toEqual([true, true]);
  });

  it("is one answer for each side of a saved pair that differs, sent only for the one changed", () => {
    const pair = {
      property: { ...home, heldBefore: true },
      mortgage: { ...mortgage, heldBefore: false },
    };
    const opened = homeFormFromPair(pair);
    expect(opened).toMatchObject({
      heldBefore: true,
      splitHeldBefore: true,
      mortgageHeldBefore: false,
    });
    expect(fieldsOf(homeFormRequest({ pair, opened, current: { ...opened } }))).toBe("none");
    expect(
      fieldsOf(homeFormRequest({ pair, opened, current: { ...opened, mortgageHeldBefore: true } })),
    ).toEqual([undefined, true]);
  });

  it("a new mortgage on a home owned for years has its own answer", () => {
    const pair = { property: { ...home, heldBefore: true }, mortgage: null };
    const opened = homeFormFromPair(pair);
    const current = {
      ...opened,
      hasMortgage: true,
      mortgageName: "Nationwide",
      owed: "50000",
      mortgageHeldBefore: false,
    };
    expect(fieldsOf(homeFormRequest({ pair, opened, current }))).toEqual([undefined, false]);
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

  it("links a pair the person chose from the link select, even with no field changed", () => {
    const lone = { ...mortgage, linkedAccountId: null };
    const found = homePairChoose(lone, [home, lone], "p1");
    const s = homeFormFromPair(found);
    expect(homeFormRequest({ pair: found, opened: s, current: s })).toEqual({
      kind: "savePair",
      body: {
        property: { accountId: "p1", expectedUpdatedAt: "2026-12-01T10:00:00.000Z", fields: {} },
        mortgage: { accountId: "m1", expectedUpdatedAt: "2026-12-02T10:00:00.000Z", fields: {} },
      },
    });
  });

  it("gives every mortgage on the property the new kind", () => {
    const second = {
      ...mortgage,
      id: "m2",
      name: "Barclays",
      updatedAt: "2026-12-03T10:00:00.000Z",
    };
    const several = homePairFor(home, [home, mortgage, second]);
    const opened = homeFormFromPair(several);
    const request = homeFormRequest({
      pair: several,
      opened,
      current: { ...opened, kind: "rental" },
    });
    expect(request).toMatchObject({
      kind: "savePair",
      body: {
        property: { accountId: "p1", fields: { accountSubtype: "rental" } },
        mortgage: { accountId: "m1", fields: { accountSubtype: "btl_mortgage" } },
        otherMortgages: [
          {
            accountId: "m2",
            expectedUpdatedAt: "2026-12-03T10:00:00.000Z",
            fields: { accountSubtype: "btl_mortgage" },
          },
        ],
      },
    });
    // No kind change, no change to the other mortgages.
    const renamed = homeFormRequest({
      pair: several,
      opened,
      current: { ...opened, name: "Our house" },
    });
    expect(renamed).toEqual({
      kind: "savePair",
      body: {
        property: {
          accountId: "p1",
          expectedUpdatedAt: "2026-12-01T10:00:00.000Z",
          fields: { name: "Our house" },
        },
      },
    });
  });

  it("never removes a saved mortgage when the switch is off", () => {
    const opened = homeFormFromPair(pair);
    const request = homeFormRequest({ pair, opened, current: { ...opened, hasMortgage: false } });
    expect(request).toEqual({ kind: "none" });
  });
});

/** The pair read again behind the form, with what was typed over what it opened with. */
const reloaded = (
  from: HomePair,
  accounts: Array<HomePairAccount>,
  typed: Partial<HomeFormState> = {},
) =>
  homePairToSave({
    pair: from,
    accounts,
    current: { ...homeFormFromPair(from), ...typed },
    refused: true,
    refusedBefore: false,
    unsettled: false,
  });
const newer = {
  ...home,
  name: "Renamed",
  balance: 315_000,
  updatedAt: "2026-12-05T10:00:00.000Z",
};

/** The same, for a pair that can be saved again. */
const savable = (...input: Parameters<typeof reloaded>): HomePair => {
  const pair = reloaded(...input);
  if (!pair) {
    throw new Error("expected a pair that can be saved again");
  }
  return pair;
};

describe("a second save after a row changed somewhere else", () => {
  const pair = { property: home, mortgage };
  it("sends the versions read again, and only what was typed", () => {
    const opened = homeFormFromPair(pair);
    const current = { ...opened, value: "360000" };
    const again = savable(pair, [newer, mortgage]);
    expect(homeFormRequest({ pair: again, opened, current })).toEqual({
      kind: "savePair",
      body: {
        property: {
          accountId: "p1",
          expectedUpdatedAt: "2026-12-05T10:00:00.000Z",
          fields: { balance: 360_000 },
        },
      },
    });
  });

  it("takes in a mortgage added to the home elsewhere, so a new kind reaches it too", () => {
    const second = { ...mortgage, id: "m2", name: "Second", updatedAt: "2026-12-06T10:00:00.000Z" };
    const opened = homeFormFromPair(pair);
    const again = savable(pair, [newer, mortgage, second]);
    expect(
      homeFormRequest({ pair: again, opened, current: { ...opened, kind: "rental" } }),
    ).toMatchObject({
      body: {
        otherMortgages: [{ accountId: "m2", expectedUpdatedAt: "2026-12-06T10:00:00.000Z" }],
      },
    });
  });

  it("cannot save over a link moved or removed elsewhere", () => {
    const at = "2026-12-05T10:00:00.000Z";
    const moved = { ...mortgage, linkedAccountId: "p2", updatedAt: at };
    const unlinked = { ...mortgage, linkedAccountId: null, updatedAt: at };
    expect(reloaded(pair, [newer, moved])).toBeNull();
    expect(reloaded(pair, [newer, unlinked])).toBeNull();
  });

  it("never adds a row again: what changed may be that row, saved by an earlier try", () => {
    const alone = { property: home, mortgage: null };
    const adding = { hasMortgage: true, owed: "200000" };
    expect(reloaded(alone, [newer, mortgage], adding)).toBeNull();
    // Even with no mortgage read: the accounts may not have been read again.
    expect(reloaded(alone, [newer], adding)).toBeNull();
    const loan = { ...mortgage, linkedAccountId: null };
    expect(reloaded({ property: null, mortgage: loan }, [loan], { value: "300000" })).toBeNull();
    // A change to the saved home alone is safe, and takes the versions.
    expect(reloaded(alone, [newer, mortgage])).toEqual({
      property: newer,
      mortgage: null,
      otherMortgages: [mortgage],
    });
  });

  it("asks to be opened again when a save of the pair chosen before may be what changed them", () => {
    const alone = { property: home, mortgage: null };
    const input = {
      pair: alone,
      accounts: [newer, mortgage],
      current: homeFormFromPair(alone),
      refusedBefore: false,
    };
    expect(homePairToSave({ ...input, refused: true, unsettled: true })).toBeNull();
    expect(homePairToSave({ ...input, refused: false, unsettled: true })).toBe(alone);
  });

  it("keeps the rows after any other failure, but never adds one once a save was refused", () => {
    const alone = { property: home, mortgage: null };
    const next = (refusedBefore: boolean, typed: Partial<HomeFormState>) =>
      homePairToSave({
        pair: alone,
        accounts: [newer, mortgage],
        current: { ...homeFormFromPair(alone), ...typed },
        refused: false,
        refusedBefore,
        unsettled: false,
      });
    expect(next(false, { hasMortgage: true })).toBe(alone);
    expect(next(true, { name: "Cottage" })).toBe(alone);
    expect(next(true, { hasMortgage: true })).toBeNull();
  });

  it("never links a chosen mortgage over a change it has not shown", () => {
    const loan = { ...mortgage, linkedAccountId: null };
    expect(reloaded({ property: home, mortgage: loan }, [newer, loan])).toBeNull();
  });

  it("cannot save a row that is no longer there, and reads a form of one row", () => {
    expect(reloaded(pair, [])).toBeNull();
    expect(reloaded(pair, [newer])).toBeNull();
    expect(reloaded(pair, [mortgage])).toBeNull();
    const alone = { property: null, mortgage: { ...mortgage, linkedAccountId: null } };
    const later = { ...alone.mortgage, updatedAt: "2026-12-05T10:00:00.000Z" };
    expect(reloaded(alone, [later])).toEqual({ property: null, mortgage: later });
    expect(reloaded({ property: home, mortgage: null }, [newer])).toEqual({
      property: newer,
      mortgage: null,
    });
  });
});

describe("the equity line's amount owed", () => {
  it("counts a negative, empty or unread typed amount as no mortgage balance", () => {
    expect(homeEquityOwed("200000")).toBe(200_000);
    expect(homeEquityOwed("0")).toBe(0);
    expect(homeEquityOwed("-5000")).toBeNull();
    expect(homeEquityOwed("")).toBeNull();
    expect(homeEquityOwed("abc")).toBeNull();
  });
});

describe("delete", () => {
  it("names every mortgage on the property, and deletes them all with it", () => {
    const second = { ...mortgage, id: "m2", name: "Barclays" };
    const third = { ...mortgage, id: "m3", name: "HSBC" };
    expect(homeDeletePlan(homePairFor(home, [home, mortgage, second, third]))).toEqual({
      propertyId: "p1",
      mortgageIds: ["m1", "m2", "m3"],
      title: "Delete Home, Nationwide, Barclays and HSBC?",
      body: "All four balance histories will be deleted too. This cannot be undone. To keep them, close the accounts instead.",
      confirmLabel: "Delete all four",
    });
  });

  it("names both rows of a pair", () => {
    expect(homeDeletePlan({ property: home, mortgage })).toEqual({
      propertyId: "p1",
      mortgageIds: ["m1"],
      title: "Delete Home and Nationwide?",
      body: "Both balance histories will be deleted too. This cannot be undone. To keep them, close the accounts instead.",
      confirmLabel: "Delete both",
    });
  });

  it("names the one row of a home owned outright or a lone mortgage", () => {
    expect(homeDeletePlan({ property: home, mortgage: null })).toEqual({
      propertyId: "p1",
      mortgageIds: [],
      title: "Delete Home?",
      body: "Its balance history will be deleted too. This cannot be undone. To keep the history, close the account instead.",
      confirmLabel: "Delete Home",
    });
    expect(homeDeletePlan({ property: null, mortgage })).toMatchObject({
      mortgageIds: ["m1"],
      confirmLabel: "Delete Nationwide",
    });
  });
});

describe("the pair a row opens, among the person's other accounts", () => {
  const flat: HomePairAccount = { ...home, id: "p2", name: "Flat", accountSubtype: "rental" };
  const loose: HomePairAccount = { ...mortgage, id: "m2", name: "Halifax", linkedAccountId: null };
  const linkedLoan: HomePairAccount = { ...mortgage, id: "l1", type: "Loan" };

  it("finds the linked property by its id, wherever it is in the list", () => {
    expect(homePairFor(mortgage, [flat, linkedLoan, home, mortgage])).toEqual({
      property: home,
      mortgage,
    });
    const astray = { ...mortgage, linkedAccountId: "l1" };
    expect(homePairFor(astray, [home, linkedLoan, astray])).toEqual({
      property: null,
      mortgage: astray,
    });
  });

  it("counts only mortgages as being on a property", () => {
    expect(homePairFor(home, [home, linkedLoan])).toEqual({ property: home, mortgage: null });
    expect(homePairChoices(home, [home, linkedLoan, loose])).toEqual({
      side: "mortgage",
      options: [{ id: "m2", name: "Halifax" }],
    });
    expect(homePairChoices(loose, [home, linkedLoan, loose]).options).toEqual([
      { id: "p1", name: "Home" },
    ]);
  });

  it("offers nothing for a linked pair, and the free property again when the link is broken", () => {
    expect(homePairChoices(mortgage, [home, mortgage])).toEqual({ side: null, options: [] });
    expect(homePairChoices(home, [home, mortgage])).toEqual({ side: null, options: [] });
    const broken = { ...mortgage, linkedAccountId: "deleted" };
    expect(homePairChoices(broken, [home, broken])).toEqual({
      side: "property",
      options: [{ id: "p1", name: "Home" }],
    });
  });
});

const split = (p: Partial<HomePairAccount>, m: Partial<HomePairAccount>) =>
  homeFormFromPair({ property: { ...home, ...p }, mortgage: { ...mortgage, ...m } }).splitOwnership;

describe("the form's state from what is saved", () => {
  it("leaves every mortgage field empty when there is no mortgage", () => {
    const empty = {
      hasMortgage: false,
      owed: "",
      interestRate: "",
      monthlyPayment: "",
      repaymentType: "",
      termYears: "",
      termExtraMonths: "",
      fixedRateEndDate: "",
    };
    expect(newHomeForm()).toMatchObject(empty);
    expect(homeFormFromPair({ property: home, mortgage: null })).toMatchObject(empty);
  });

  it("opens an add with the ownership and share it was given, on both sides", () => {
    expect(newHomeForm({ ownership: "joint", sharePercent: 30 })).toMatchObject({
      ownership: "joint",
      sharePercent: 30,
      mortgageOwnership: "joint",
      mortgageSharePercent: 30,
    });
  });

  it.each([
    ["a rental", { ...home, accountSubtype: "rental" }, null, "rental"],
    ["a property with no kind and no mortgage", { ...home, accountSubtype: null }, null, ""],
    [
      "a residential mortgage alone",
      null,
      { ...mortgage, accountSubtype: "residential_mortgage" },
      "home",
    ],
    [
      "a buy-to-let mortgage alone",
      null,
      { ...mortgage, accountSubtype: "btl_mortgage" },
      "rental",
    ],
    ["a mortgage with no kind", null, { ...mortgage, accountSubtype: null }, ""],
  ] as const)("reads the kind of %s", (_name, property, saved, kind) => {
    expect(homeFormFromPair({ property, mortgage: saved }).kind).toBe(kind);
  });

  it("splits the ownership only when it differs", () => {
    const joint = { ownership: "joint", sharePercent: 60 } as const;
    expect(split({}, {})).toBe(false);
    expect(split(joint, joint)).toBe(false);
    expect(split(joint, { ...joint, sharePercent: 50 })).toBe(true);
    expect(split(joint, {})).toBe(true);
    expect(split({ sharePercent: 60 }, {})).toBe(false);
  });

  it("asks for a name of more than spaces, on each side it saves", () => {
    const s = { ...newHomeForm({ name: "Home", hasMortgage: true }), value: "350000" };
    const none = { property: null, mortgage: null };
    expect(homeFormProblems(none, s)).toEqual({});
    expect(Object.keys(homeFormProblems(none, { ...s, name: "  ", mortgageName: "  " }))).toEqual([
      "name",
      "mortgageName",
    ]);
  });

  it("saves a property for a value above 0 only, when there is a mortgage and none is saved", () => {
    const s = newHomeForm({ hasMortgage: true });
    const none = { property: null, mortgage: null };
    const saves = (value: string) => homeFormSavesProperty(none, { ...s, value });
    expect(["", "  ", "0", "-5", "abc", "0.01"].map(saves)).toEqual([
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
    expect(homeFormSavesProperty({ property: home, mortgage: null }, s)).toBe(true);
  });
});

describe("a kind change with other mortgages on the property", () => {
  const second: HomePairAccount = { ...mortgage, id: "m2", updatedAt: undefined };
  const alreadyLet: HomePairAccount = { ...second, id: "m3", accountSubtype: "btl_mortgage" };
  const pair = { property: home, mortgage, otherMortgages: [second, alreadyLet] };
  const opened = homeFormFromPair(pair);

  it("reaches only those of another kind, and none when the kind stays", () => {
    const request = homeFormRequest({ pair, opened, current: { ...opened, kind: "rental" } });
    expect(request).toMatchObject({
      kind: "savePair",
      body: {
        otherMortgages: [{ accountId: "m2", fields: { accountSubtype: "btl_mortgage" } }],
      },
    });
    const renamed = homeFormRequest({ pair, opened, current: { ...opened, name: "Our home" } });
    expect(renamed).toMatchObject({
      kind: "savePair",
      body: { property: { accountId: "p1", fields: { name: "Our home" } } },
    });
    expect(renamed.kind === "savePair" && renamed.body).not.toHaveProperty("otherMortgages");
  });
});

describe("delete, for rows with no name and for many rows", () => {
  const nameless = { ...mortgage, name: "" };

  it("still says what it deletes", () => {
    expect(homeDeletePlan({ property: { ...home, name: "" }, mortgage: nameless })?.title).toBe(
      "Delete the property and the mortgage?",
    );
    expect(homeDeletePlan({ property: null, mortgage: nameless })?.title).toBe(
      "Delete the mortgage?",
    );
    expect(deleteMortgageTitle(nameless)).toBe("Delete the mortgage?");
    expect(deleteMortgageTitle(mortgage)).toBe("Delete Nationwide?");
    expect(homeDeletePlan({ property: null, mortgage: null })).toBeNull();
  });

  it.each([
    [2, "three"],
    [3, "four"],
    [4, "five"],
    [5, "six"],
    [6, "seven"],
    [7, "eight"],
    [8, "nine"],
    [9, "10"],
  ])("counts the home and %s mortgages as %s rows", (mortgages, word) => {
    const otherMortgages = Array.from({ length: mortgages - 1 }, (_, i) => ({
      ...mortgage,
      id: `other-${i}`,
    }));
    const plan = homeDeletePlan({ property: home, mortgage, otherMortgages });
    expect(plan?.confirmLabel).toBe(`Delete all ${word}`);
    expect(plan?.mortgageIds).toHaveLength(mortgages);
  });
});
