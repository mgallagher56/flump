import type { EntityManager } from "typeorm";
import { describe, expect, it } from "vite-plus/test";
import type { JsonObject, StagedChange } from "../../entities/import-batch.entity";
import { budgetEntryHandler, BudgetEntrySnapshot } from "./budget-entry-change.handler";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const validAdd = { name: "Groceries", category: "living", amount: 410.25 };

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

  it.each([
    ["startMonth", "2027-01"],
    ["endMonth", "2027-01"],
    ["amountChanges", []],
    ["paymentDay", 14],
    ["fromPlan", { planId: uuid(1), changeId: uuid(2) }],
  ])("refuses %s on an add and an edit: only the person's own form sets it", (key, value) => {
    const add = budgetEntryHandler.addSchema?.safeParse({ ...validAdd, [key]: value });
    const edit = budgetEntryHandler.editSchema?.safeParse({ amount: 1, [key]: value });
    expect(add?.error?.issues[0]?.code).toBe("unrecognized_keys");
    expect(edit?.error?.issues[0]?.code).toBe("unrecognized_keys");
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
