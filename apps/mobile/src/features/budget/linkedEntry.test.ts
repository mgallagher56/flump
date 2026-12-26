import { renterHousehold } from "./budgetTestData";
import { linkedLineChanges } from "./linkedEntry";
import type { LinkedLine } from "./linkedEntry";

const [row] = renterHousehold([
  { name: "Rent", category: "housing", amount: 0, isEssential: true, linkKind: "housing" },
]).budgetEntries;
if (!row) {
  throw new Error("no row");
}
const stored = { ...row, ownership: "joint" as const, sharePercent: 50 };
const line = {
  id: "linked-housing",
  userId: "",
  category: "housing",
  name: "Rent",
  amount: 475,
  frequency: "monthly",
  isIncome: false,
  isPrimaryIncome: false,
  isEssential: true,
  notes: null,
  isDefault: false,
  ownership: "sole",
  sharePercent: null,
  linked: "housing",
  linkedRowId: stored.id,
} satisfies LinkedLine;
const payLine: LinkedLine = {
  ...line,
  id: "linked-pay",
  name: "Take-home pay",
  amount: 2085,
  linked: "take_home",
};

describe("linkedLineChanges", () => {
  it("a rent is compared with the whole rent saved, not the share the line shows", () => {
    const facts = { stored, monthlyHousingCost: 950 };
    expect(linkedLineChanges(line, facts, { amount: 950 })).toEqual({});
    expect(linkedLineChanges(line, facts, { amount: 475 })).toEqual({ housing: 475 });
  });

  it("a new share goes on the entry, and only when it changed", () => {
    const facts = { stored, monthlyHousingCost: 950 };
    expect(
      linkedLineChanges(line, facts, { ownership: { ownership: "joint", sharePercent: 50 } }),
    ).toEqual({});
    expect(
      linkedLineChanges(line, facts, {
        amount: 1000,
        ownership: { ownership: "joint", sharePercent: 40 },
      }),
    ).toEqual({
      housing: 1000,
      row: { id: stored.id, update: { ownership: "joint", sharePercent: 40 } },
    });
  });

  it("what an earlier Save sent is sent again when typed back, and nothing else", () => {
    const facts = { stored, monthlyHousingCost: 950 };
    const opened = { amount: 950, ownership: { ownership: "joint" as const, sharePercent: 50 } };
    const sent = {
      row: { id: stored.id, update: { ownership: "joint", sharePercent: 40 } },
    } as const;
    expect(linkedLineChanges(line, facts, opened, sent)).toEqual({
      row: { id: stored.id, update: { ownership: "joint", sharePercent: 50 } },
    });
    expect(linkedLineChanges(line, facts, opened, { housing: 980 })).toEqual({ housing: 950 });
  });

  it("pay typed over the line unlinks its entry, or adds one when there is none", () => {
    expect(
      linkedLineChanges(payLine, { stored, monthlyHousingCost: null }, { amount: 2100 }),
    ).toEqual({
      row: { id: stored.id, update: { amount: 2100, frequency: "monthly", linkKind: null } },
    });
    const { add, row: changed } = linkedLineChanges(
      payLine,
      { stored: null, monthlyHousingCost: null },
      { amount: 2100 },
    );
    expect(changed).toBeUndefined();
    expect(add).toMatchObject({ category: "income", amount: 2100, isIncome: true });
    expect(add).not.toHaveProperty("linkKind");
  });

  it("a payment date goes on the entry, and a rent with none saved is saved to keep it", () => {
    const monthlyHousingCost = 950;
    expect(linkedLineChanges(line, { stored, monthlyHousingCost }, { paymentDay: 1 })).toEqual({
      row: { id: stored.id, update: { paymentDay: 1 } },
    });
    expect(linkedLineChanges(line, { stored, monthlyHousingCost }, { paymentDay: null })).toEqual(
      {},
    );
    const unsaved = { stored: null, monthlyHousingCost };
    expect(linkedLineChanges(line, unsaved, { paymentDay: null })).toEqual({});
    const both = linkedLineChanges(line, unsaved, { amount: 1000, paymentDay: 1 });
    expect(both.housing).toBe(1000);
    expect(both.add).toMatchObject({ name: "Rent", linkKind: "housing", amount: 0, paymentDay: 1 });
  });

  it("pay typed back after a Save that may have been stored links the entry again", () => {
    const facts = { stored, monthlyHousingCost: null };
    const first = linkedLineChanges(payLine, facts, { amount: 2100 });
    expect(linkedLineChanges(payLine, facts, { amount: 2085 }, first)).toEqual({
      row: { id: stored.id, update: { amount: 0, linkKind: "take_home" } },
    });
  });

  it("pay left as shown, to the penny, changes nothing", () => {
    const shown = { ...payLine, amount: 2085.004 };
    expect(
      linkedLineChanges(shown, { stored: null, monthlyHousingCost: null }, { amount: 2085 }),
    ).toEqual({});
  });
});
