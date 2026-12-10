import type { EntityManager } from "typeorm";
import { describe, expect, it } from "vite-plus/test";
import type { StagedChange } from "../../entities/import-batch.entity";
import { must } from "../../testing/must";
import { taxRecordHandler } from "./tax-record-change.handler";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const validAdd = {
  type: "expense",
  source: "self-employed",
  category: "office_costs",
  name: "Laptop stand",
  amount: 45.99,
  date: "2026-06-01",
};

describe("tax record change schemas (the app's own request schemas, without receipt or link)", () => {
  it.each(["receiptData", "receiptFilename", "receiptMimeType", "accountId", "userId", "id"])(
    "refuses %s on an add and an edit",
    (key) => {
      const add = taxRecordHandler.addSchema?.safeParse({ ...validAdd, [key]: uuid(1) });
      const edit = taxRecordHandler.editSchema?.safeParse({ amount: 1, [key]: uuid(1) });
      expect(add?.error?.issues[0]?.code).toBe("unrecognized_keys");
      expect(edit?.error?.issues[0]?.code).toBe("unrecognized_keys");
    },
  );

  it("keeps the form's category and brought-forward rules", () => {
    expect(taxRecordHandler.addSchema?.safeParse(validAdd).success).toBe(true);
    const wrongCategory = taxRecordHandler.addSchema?.safeParse({
      ...validAdd,
      category: "rental_income",
    });
    expect(wrongCategory?.error?.issues[0]?.path).toEqual(["category"]);
    const salary = taxRecordHandler.addSchema?.safeParse({
      ...validAdd,
      source: "paye",
      category: "paye_salary",
    });
    expect(salary?.success).toBe(false);
    const monthlyBroughtForward = taxRecordHandler.editSchema?.safeParse({
      category: "finance_costs_brought_forward",
      frequency: "monthly",
    });
    expect(monthlyBroughtForward?.error?.issues[0]?.path).toEqual(["frequency"]);
  });

  it("refuses a snapshot with a receipt or an extra key", () => {
    const snapshot = {
      id: uuid(1),
      type: "income",
      source: "savings",
      category: "savings_interest",
      name: "Interest",
      amount: 82.4,
      frequency: "one-off",
      date: "2026-05-10",
      endDate: null,
      notes: null,
      accountId: uuid(2),
      invoiceIds: [uuid(3)],
      createdAt: "2026-05-10T09:00:00.000Z",
    };
    expect(taxRecordHandler.snapshotSchema.safeParse(snapshot).success).toBe(true);
    expect(
      taxRecordHandler.snapshotSchema.safeParse({ ...snapshot, receiptData: "x" }).success,
    ).toBe(false);
  });
});

/** An EntityManager with no methods, so any database call fails: these checks run in memory. */
const noDatabase: EntityManager = Object.create(null);

describe("taxRecordHandler.checkFields in memory", () => {
  const prior = {
    type: "expense",
    source: "rental",
    category: "finance_costs_brought_forward",
    name: "Interest brought forward",
    amount: 900,
    frequency: "annual",
    date: "2026-05-10",
    endDate: "2027-04-05",
    notes: null,
  };
  const checkEdit = (fields: unknown) =>
    taxRecordHandler.checkFields?.(noDatabase, "user-1", {
      action: "edit",
      targetId: uuid(1),
      fields: taxRecordHandler.editSchema?.parse(fields) ?? {},
      expected: new Date("2026-12-01T00:00:00Z"),
      prior,
    });

  it("checks an add's fields with the form's rules and no write", async () => {
    const add = must(taxRecordHandler.addSchema).parse(validAdd);
    expect(
      await taxRecordHandler.checkFields?.(noDatabase, "user-1", { action: "add", fields: add }),
    ).toBeNull();
  });

  it("refuses an edit the merged record breaks", async () => {
    // Interest brought forward is one yearly figure: monthly breaks it only on the merged record.
    expect(await checkEdit({ frequency: "monthly" })).toEqual({});
    expect(await checkEdit({ amount: 950 })).toBeNull();
  });
});

describe("taxRecordHandler.editSnapshot", () => {
  const prior = {
    name: "Rent",
    amount: 950,
    frequency: "annual",
    date: "2026-05-10",
    endDate: "2027-04-05",
  };

  it("keeps the edited fields' prior values", () => {
    expect(taxRecordHandler.editSnapshot(prior, { amount: 1000 })).toEqual({ amount: 950 });
  });

  it("keeps the end date the domain derives when the date or frequency changes", () => {
    expect(taxRecordHandler.editSnapshot(prior, { date: "2027-05-10" })).toEqual({
      date: "2026-05-10",
      endDate: "2027-04-05",
    });
    expect(taxRecordHandler.editSnapshot(prior, { frequency: "one-off" })).toEqual({
      frequency: "annual",
      endDate: "2027-04-05",
    });
  });
});

describe("taxRecordHandler.project", () => {
  const live = {
    type: "income",
    source: "self-employed",
    category: "self_employed_income",
    name: "Live name",
    amount: 1200,
    frequency: "one-off",
    date: "2026-05-10",
    endDate: null,
    notes: null,
  };

  it("shows an add's fields in the form's order with their formats", () => {
    const change: StagedChange = { ref: "a", kind: "tax_record", action: "add", fields: validAdd };
    const out = taxRecordHandler.project(change, null);
    expect(out.title).toBe("Laptop stand");
    expect(out.fields).toEqual([
      { name: "name", before: null, after: "Laptop stand", format: "text" },
      { name: "amount", before: null, after: 45.99, format: "money" },
      { name: "date", before: null, after: "2026-06-01", format: "date" },
      { name: "source", before: null, after: "self-employed", format: "text" },
      { name: "type", before: null, after: "expense", format: "text" },
      { name: "category", before: null, after: "office_costs", format: "text" },
    ]);
  });

  it("titles an edit from the live record and shows only the changed fields", () => {
    const change: StagedChange = {
      ref: "e",
      kind: "tax_record",
      action: "edit",
      targetId: uuid(1),
      fields: { amount: 1350.5 },
      prior: { ...live, name: "Staged name" },
    };
    const out = taxRecordHandler.project(change, live);
    expect(out.title).toBe("Live name");
    expect(out.fields).toEqual([{ name: "amount", before: 1200, after: 1350.5, format: "money" }]);
  });

  it("shows every field going on a delete", () => {
    const change: StagedChange = {
      ref: "d",
      kind: "tax_record",
      action: "delete",
      targetId: uuid(1),
    };
    const out = taxRecordHandler.project(change, live);
    expect(out.title).toBe("Live name");
    expect(out.fields.map((f) => [f.name, f.before, f.after])).toEqual([
      ["name", "Live name", null],
      ["amount", 1200, null],
      ["frequency", "one-off", null],
      ["date", "2026-05-10", null],
      ["endDate", null, null],
      ["source", "self-employed", null],
      ["type", "income", null],
      ["category", "self_employed_income", null],
      ["notes", null, null],
    ]);
  });
});
