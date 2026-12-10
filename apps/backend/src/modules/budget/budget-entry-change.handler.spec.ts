import { describe, expect, it } from "vite-plus/test";
import type { StagedChange } from "../../entities/import-batch.entity";
import { budgetEntryHandler } from "./budget-entry-change.handler";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const validAdd = { name: "Groceries", category: "living", amount: 410.25 };

describe("budget entry change schemas (the app's own request schemas, without account links)", () => {
  it.each(["linkAccountId", "title", "isDefault", "isPrimaryIncome", "userId", "id"])(
    "refuses %s on an add and an edit",
    (key) => {
      const add = budgetEntryHandler.addSchema?.safeParse({ ...validAdd, [key]: uuid(1) });
      const edit = budgetEntryHandler.editSchema?.safeParse({ amount: 1, [key]: uuid(1) });
      expect(add?.error?.issues[0]?.code).toBe("unrecognized_keys");
      expect(edit?.error?.issues[0]?.code).toBe("unrecognized_keys");
    },
  );

  it("needs a name on an add", () => {
    const parsed = budgetEntryHandler.addSchema?.safeParse({ category: "bills", amount: 1 });
    expect(parsed?.error?.issues[0]?.path).toEqual(["name"]);
  });

  it.each(["savings", "debt"])("refuses a %s link, which needs an account id", (linkKind) => {
    const parsed = budgetEntryHandler.editSchema?.safeParse({ linkKind });
    expect(parsed?.error?.issues[0]?.path).toEqual(["linkKind"]);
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

describe("budgetEntryHandler.project", () => {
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
