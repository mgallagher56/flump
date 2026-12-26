import type { EntityManager } from "typeorm";
import { describe, expect, it } from "vite-plus/test";
import type { JsonObject, StagedChange } from "../../entities/import-batch.entity";
import { budgetEntryHandler, BudgetEntrySnapshot } from "./budget-entry-change.handler";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const validAdd = { name: "Groceries", category: "living", amount: 410.25 };

const takes = (fields: object) => budgetEntryHandler.addSchema?.safeParse(fields).success;

describe("budget entry change schemas (the app's own request schemas)", () => {
  it.each(["title", "isDefault", "isPrimaryIncome", "userId", "id"])(
    "refuses %s on an add and an edit",
    (key) => {
      const add = budgetEntryHandler.addSchema?.safeParse({ ...validAdd, [key]: uuid(1) });
      const edit = budgetEntryHandler.editSchema?.safeParse({ amount: 1, [key]: uuid(1) });
      expect(add?.error?.issues[0]?.code).toBe("unrecognized_keys");
      expect(edit?.error?.issues[0]?.code).toBe("unrecognized_keys");
    },
  );

  it("refuses a plan's change, dates in the wrong order and a one-off with no month it is due", () => {
    expect(takes({ ...validAdd, startMonth: "2027-01", endMonth: "2027-06" })).toBe(true);
    expect(takes({ ...validAdd, startMonth: "2027-06", endMonth: "2027-01" })).toBe(false);
    expect(takes({ ...validAdd, frequency: "annual", oneOff: true })).toBe(false);
    expect(takes({ ...validAdd, dueMonths: [3] })).toBe(false);
    expect(takes({ ...validAdd, frequency: "annual", dueMonths: [3] })).toBe(true);
    expect(takes({ ...validAdd, fromPlan: { planId: uuid(1), changeId: uuid(2) } })).toBe(false);
    const edit = { startMonth: "2027-06", endMonth: "2027-01" };
    expect(budgetEntryHandler.editSchema?.safeParse(edit).success).toBe(false);
  });

  it("needs a name on an add", () => {
    const parsed = budgetEntryHandler.addSchema?.safeParse({ category: "bills", amount: 1 });
    expect(parsed?.error?.issues[0]?.path).toEqual(["name"]);
  });

  it("refuses a name over 64 characters on an add and an edit", () => {
    for (const [length, ok] of [
      [64, true],
      [65, false],
    ] as const) {
      const name = "x".repeat(length);
      expect(budgetEntryHandler.addSchema?.safeParse({ ...validAdd, name }).success).toBe(ok);
      expect(budgetEntryHandler.editSchema?.safeParse({ name }).success).toBe(ok);
    }
  });

  it.each(["savings", "debt"])("takes a %s link only with its account", (linkKind) => {
    const parsed = budgetEntryHandler.editSchema?.safeParse({ linkKind });
    expect(parsed?.error?.issues[0]?.path).toEqual(["linkAccountId"]);
    const linked = { linkKind, linkAccountId: uuid(1) };
    expect(budgetEntryHandler.editSchema?.safeParse(linked).success).toBe(true);
  });

  it("accepts a take-home or housing link, and an unlink", () => {
    for (const linkKind of ["take_home", "housing", null]) {
      expect(budgetEntryHandler.editSchema?.safeParse({ linkKind }).success).toBe(true);
    }
  });
});

describe("budgetEntryHandler.editSnapshot", () => {
  const prior = {
    name: "Saver",
    amount: 0,
    ownership: "sole",
    sharePercent: null,
    linkKind: "savings",
    linkAccountId: uuid(5),
  };

  it("keeps the edited fields and the stored amount", () => {
    expect(budgetEntryHandler.editSnapshot(prior, { name: "Rainy day" })).toEqual({
      name: "Saver",
      amount: 0,
    });
  });

  it("keeps the account and share with a link change, so the undo can relink", () => {
    expect(budgetEntryHandler.editSnapshot(prior, { linkKind: null, amount: 200 })).toEqual({
      linkKind: "savings",
      amount: 0,
      linkAccountId: uuid(5),
      ownership: "sole",
      sharePercent: null,
    });
  });
});

describe("BudgetEntrySnapshot", () => {
  it("reads a deleted line kept before lines had dates as one with none", () => {
    const old = {
      id: uuid(1),
      ...validAdd,
      frequency: "monthly",
      isIncome: false,
      isPrimaryIncome: false,
      isEssential: true,
      notes: null,
      ownership: "sole",
      sharePercent: null,
      linkKind: null,
      linkAccountId: null,
      isDefault: false,
      createdAt: "2026-11-01T09:00:00.000Z",
    };
    expect(BudgetEntrySnapshot.parse(old)).toEqual({
      ...old,
      startMonth: null,
      endMonth: null,
      amountChanges: [],
      dueMonths: [],
      oneOff: false,
      paymentDay: null,
    });
  });
});

describe("budgetEntryHandler.editSnapshot of ownership and share", () => {
  const joint = { name: "Rent", amount: 900, ownership: "joint", sharePercent: 30, linkKind: null };

  it("keeps both halves of the pair when either is edited", () => {
    expect(budgetEntryHandler.editSnapshot(joint, { ownership: "sole" })).toEqual({
      ownership: "joint",
      sharePercent: 30,
      amount: 900,
    });
    expect(budgetEntryHandler.editSnapshot(joint, { sharePercent: 60 })).toEqual({
      sharePercent: 30,
      ownership: "joint",
      amount: 900,
    });
  });

  it("leaves the pair out when neither is edited", () => {
    expect(budgetEntryHandler.editSnapshot(joint, { notes: "Flat 2" })).toEqual({
      notes: null,
      amount: 900,
    });
  });
});

/** An EntityManager with no methods, so any database call fails: these checks run in memory. */
const noDatabase: EntityManager = Object.create(null);

const checkEdit = (fields: unknown, prior: JsonObject) =>
  budgetEntryHandler.checkFields?.(noDatabase, "user-1", {
    action: "edit",
    targetId: uuid(1),
    fields: budgetEntryHandler.editSchema?.parse(fields) ?? {},
    expected: new Date("2026-12-01T00:00:00Z"),
    prior,
  });

describe("budgetEntryHandler.checkFields in memory", () => {
  const unlinked = { ownership: "sole", sharePercent: null, linkKind: null };
  const takeHome = { ownership: "sole", sharePercent: null, linkKind: "take_home" };

  it("refuses an amount on a linked line, and accepts it on an unlinked one or with an unlink", async () => {
    expect(await checkEdit({ amount: 2100 }, takeHome)).toEqual({ field: "amount" });
    expect(await checkEdit({ amount: 2100 }, unlinked)).toBeNull();
    expect(await checkEdit({ amount: 2100, linkKind: null }, takeHome)).toBeNull();
  });

  it("refuses what would alter the later amounts of a line that has some", async () => {
    const changing = { ...unlinked, amountChanges: [{ month: "2027-04", amount: 990 }] };
    expect(await checkEdit({ amount: 2100 }, changing)).toEqual({ field: "amount" });
    expect(await checkEdit({ frequency: "weekly" }, changing)).toEqual({ field: "frequency" });
    expect(await checkEdit({ linkKind: "housing" }, changing)).toEqual({ field: "linkKind" });
    expect(await checkEdit({ name: "Flat", linkKind: null }, changing)).toBeNull();
    expect(await checkEdit({ amount: 2100 }, { ...unlinked, amountChanges: [] })).toBeNull();
  });

  it("refuses what would alter when a yearly or one-off bill is paid", async () => {
    for (const bill of [
      { dueMonths: [3], oneOff: false },
      { dueMonths: [], oneOff: true },
    ]) {
      const prior = { ...unlinked, ...bill };
      expect(await checkEdit({ frequency: "monthly" }, prior)).toEqual({ field: "frequency" });
      expect(await checkEdit({ linkKind: "housing" }, prior)).toEqual({ field: "linkKind" });
      expect(await checkEdit({ name: "Boiler", amount: 2100, linkKind: null }, prior)).toBeNull();
    }
    const once = { ...unlinked, isIncome: false, dueMonths: [], oneOff: true };
    expect(await checkEdit({ isIncome: true }, once)).toEqual({ field: "isIncome" });
    expect(await checkEdit({ isIncome: false }, once)).toBeNull();
    const plain = { ...unlinked, dueMonths: [], oneOff: false };
    expect(await checkEdit({ frequency: "monthly" }, plain)).toBeNull();
  });

  it("refuses what would clear a payment date the review does not show", async () => {
    const rent = { ...unlinked, isIncome: false, frequency: "monthly", paymentDay: 1 };
    expect(await checkEdit({ frequency: "weekly" }, rent)).toEqual({ field: "frequency" });
    expect(await checkEdit({ frequency: "annual" }, rent)).toEqual({ field: "frequency" });
    expect(await checkEdit({ isIncome: true }, rent)).toEqual({ field: "isIncome" });
    expect(await checkEdit({ name: "Flat", amount: 950 }, rent)).toBeNull();
    expect(await checkEdit({ frequency: "weekly" }, { ...rent, paymentDay: null })).toBeNull();
    const linked = { ...rent, frequency: "weekly", linkKind: "housing" };
    expect(await checkEdit({ name: "Flat" }, linked)).toBeNull();
    expect(await checkEdit({ linkKind: null, amount: 200 }, linked)).toEqual({ field: "linkKind" });
  });

  it("takes such an edit once it says what becomes of the saved dates", async () => {
    const changing = { ...unlinked, amountChanges: [{ month: "2027-03", amount: 90 }] };
    const amountChanges = [{ month: "2027-03", amount: 95 }];
    expect(await checkEdit({ amount: 80, amountChanges }, changing)).toBeNull();

    const yearly = { ...unlinked, frequency: "annual", dueMonths: [3], paymentDay: 14 };
    expect(await checkEdit({ frequency: "monthly", dueMonths: [] }, yearly)).toBeNull();
    expect(await checkEdit({ dueMonths: [] }, yearly)).toEqual({ field: "dueMonths" });
    expect(await checkEdit({ dueMonths: [], paymentDay: null }, yearly)).toBeNull();
    const once = { oneOff: true, startMonth: "2027-01", endMonth: "2027-06" };
    expect(await checkEdit(once, yearly)).toEqual({ field: "oneOff" });
    expect(await checkEdit({ ...once, dueMonths: [] }, yearly)).toBeNull();

    const saved = { ...unlinked, ...once, frequency: "annual" };
    expect(await checkEdit({ oneOff: false }, saved)).toEqual({ field: "oneOff" });
    expect(await checkEdit({ oneOff: false, startMonth: null, endMonth: null }, saved)).toBeNull();
  });

  it("checks new dates with the saved ones", async () => {
    const until = { ...unlinked, startMonth: "2027-01", endMonth: "2027-06" };
    expect(await checkEdit({ startMonth: "2027-07" }, until)).toEqual({});
    expect(await checkEdit({ startMonth: "2027-06" }, until)).toBeNull();
    expect(await checkEdit({ paymentDay: 3 }, { ...unlinked, frequency: "weekly" })).toEqual({});
  });

  it("refuses a share on a line that takes its share from its link", async () => {
    expect(await checkEdit({ ownership: "joint" }, takeHome)).toEqual({});
    expect(await checkEdit({ ownership: "joint", sharePercent: 30 }, unlinked)).toBeNull();
  });

  it("refuses a joint add at 100% without a write", async () => {
    const fields = budgetEntryHandler.addSchema?.parse({
      ...validAdd,
      ownership: "joint",
      sharePercent: 100,
    });
    const refused = await budgetEntryHandler.checkFields?.(noDatabase, "user-1", {
      action: "add",
      fields: fields ?? validAdd,
    });
    expect(refused).toEqual({});
    const fine = await budgetEntryHandler.checkFields?.(noDatabase, "user-1", {
      action: "add",
      fields: budgetEntryHandler.addSchema?.parse(validAdd) ?? validAdd,
    });
    expect(fine).toBeNull();
  });
});

const areasOfEdit = (fields: JsonObject, prior: JsonObject) =>
  budgetEntryHandler.areasSet?.({
    ref: "e",
    kind: "budget_entry",
    action: "edit",
    targetId: uuid(1),
    prior: { ownership: "sole", sharePercent: null, linkKind: null, ...prior },
    fields,
  });

describe("budgetEntryHandler.areasSet", () => {
  const amountChanges = [{ month: "2027-03", amount: 90 }];

  it("asks for the area of each date an edit sets, by what the line already is", () => {
    const plain = { frequency: "annual" };
    expect(areasOfEdit({ startMonth: "2027-03" }, plain)).toEqual(["budgetDates"]);
    expect(areasOfEdit({ amountChanges }, plain)).toEqual(["budgetDates"]);
    expect(areasOfEdit({ dueMonths: [3] }, plain)).toEqual(["yearlyBills"]);
    expect(areasOfEdit({ dueMonths: [3], endMonth: "2027-03" }, plain)).toEqual([
      "yearlyBills",
      "budgetDates",
    ]);
    const once = { ...plain, oneOff: true, startMonth: "2027-01", endMonth: "2027-06" };
    expect(areasOfEdit(once, plain)).toEqual(["yearlyBills"]);
    expect(areasOfEdit({ endMonth: "2027-12" }, once)).toEqual(["yearlyBills"]);
  });

  it("asks for none to clear a date, send a saved one back or set a payment day", () => {
    expect(areasOfEdit({ startMonth: null, endMonth: null }, { startMonth: "2027-01" })).toEqual(
      [],
    );
    expect(areasOfEdit({ amount: 45, amountChanges }, { amountChanges })).toEqual([]);
    expect(areasOfEdit({ paymentDay: 14 }, {})).toEqual([]);
  });
});

describe("budgetEntryHandler.project", () => {
  it("says a line that happens once is once, not yearly", () => {
    const change = {
      ref: "r1",
      kind: "budget_entry",
      action: "delete",
      targetId: "e1",
      baseEtag: "x",
      prior: { name: "Boiler", amount: 2400, frequency: "annual", oneOff: true },
    } satisfies StagedChange;
    const often = budgetEntryHandler
      .project(change, null)
      .fields.find((f) => f.name === "frequency");
    expect(often?.before).toBe("once");
  });

  const live = {
    category: "bills",
    name: "Energy",
    amount: 120,
    frequency: "monthly",
    isIncome: false,
    isEssential: true,
    notes: null,
    ownership: "sole",
    sharePercent: null,
    linkKind: null,
    linkAccountId: uuid(9),
  };

  it("shows an add's fields with their formats", () => {
    const change: StagedChange = {
      ref: "a",
      kind: "budget_entry",
      action: "add",
      fields: { ...validAdd, ownership: "joint", sharePercent: 40, isEssential: false },
    };
    const out = budgetEntryHandler.project(change, null);
    expect(out.title).toBe("Groceries");
    expect(out.fields).toEqual([
      { name: "name", before: null, after: "Groceries", format: "text" },
      { name: "category", before: null, after: "living", format: "text" },
      { name: "amount", before: null, after: 410.25, format: "money" },
      { name: "isEssential", before: null, after: false, format: "text" },
      { name: "ownership", before: null, after: "joint", format: "text" },
      { name: "sharePercent", before: null, after: 40, format: "number" },
    ]);
  });

  const shown = (fields: JsonObject, current: JsonObject) =>
    budgetEntryHandler
      .project(
        {
          ref: "e",
          kind: "budget_entry",
          action: "edit",
          targetId: uuid(1),
          fields,
        },
        { ...live, ...current },
        { currency: "EUR" },
      )
      .fields.map((f) => [f.name, f.before, f.after]);

  it("shows dates in words, and a one-off's as when to set aside from and when it is due", () => {
    expect(
      shown(
        {
          startMonth: "2027-01",
          endMonth: null,
          amountChanges: [
            { month: "2027-09", amount: 130 },
            { month: "2027-03", amount: 125.5 },
          ],
          paymentDay: 14,
        },
        { endMonth: "2028-12", amountChanges: [], paymentDay: 1 },
      ),
    ).toEqual([
      ["startMonth", null, "January 2027"],
      ["endMonth", "December 2028", null],
      ["amountChanges", null, "€125.50 from March 2027; €130.00 from September 2027"],
      ["paymentDay", "1st", "14th"],
    ]);
    expect(
      shown(
        {
          frequency: "annual",
          oneOff: true,
          dueMonths: [],
          startMonth: "2027-01",
          endMonth: "2027-06",
        },
        { frequency: "annual", dueMonths: [3, 9] },
      ),
    ).toEqual([
      ["frequency", "annual", "once"],
      ["oneOff", null, true],
      ["dueMonths", "March, September", null],
      ["setAsideFrom", null, "January 2027"],
      ["dueMonth", null, "June 2027"],
    ]);
  });

  it("never shows the account id, even on a delete", () => {
    const change: StagedChange = {
      ref: "d",
      kind: "budget_entry",
      action: "delete",
      targetId: uuid(1),
    };
    const out = budgetEntryHandler.project(change, live);
    expect(out.title).toBe("Energy");
    expect(out.fields.map((f) => f.name)).toEqual([
      "name",
      "category",
      "amount",
      "frequency",
      "isIncome",
      "isEssential",
      "ownership",
      "sharePercent",
      "linkKind",
      "notes",
    ]);
    expect(JSON.stringify(out)).not.toContain(uuid(9));
  });
});
