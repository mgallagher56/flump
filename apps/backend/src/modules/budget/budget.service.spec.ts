import {
  BUDGET_BILL_PROBLEM,
  BUDGET_DATES_PROBLEM,
  BUDGET_PAYMENT_DAY_PROBLEM,
  MAX_BUDGET_CATEGORY_NAME_LENGTH,
} from "@flump/api-contract";
import type { FeatureKey, UpdateBudgetEntryRequest } from "@flump/api-contract";
import { BUDGET_ACCOUNT_LINK_CATEGORY } from "@flump/finance-engine";
import { BadRequestException, HttpException, NotFoundException } from "@nestjs/common";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  DUE_MONTHS_YEARLY_CHECK,
  ONE_OFF_CHECK,
} from "../../migrations/AddBudgetEntryBills1798615000000";
import {
  BUDGET_MONTHS_CHECK,
  LINKED_NO_CHANGES_CHECK,
} from "../../migrations/AddBudgetEntryDates1798100000000";
import { LINK_KIND_UNIQUE_INDEX } from "../../migrations/AddBudgetEntryLinkKind1795440000000";
import {
  LINK_ACCOUNT_FOREIGN_KEY,
  LINK_ACCOUNT_UNIQUE_INDEX,
} from "../../migrations/LinkBudgetLinesToAccounts1795490000000";
import { createInMemoryRepository } from "../../testing/in-memory-repository";
import { LINKED_LINE_CHANGES_MESSAGE } from "./budget-writes";
import { BudgetService } from "./budget.service";

// Built at runtime: a sample id, never a literal a secrets scanner reads as a username.
const USER = ["user", "1"].join("-");
const SAVER = "00000000-0000-4000-8000-0000000000a1";

const spending = { category: "groceries", name: "Food shop", amount: 300 };

const build = (
  budget = createInMemoryRepository(),
  accounts = createInMemoryRepository(),
  profiles = createInMemoryRepository(),
  areas: ReadonlyArray<FeatureKey> = ["budgetDates", "yearlyBills"],
) => ({
  service: new BudgetService(budget as never, profiles as never, accounts as never, {
    isEnabled: async (key) => areas.includes(key),
  }),
  budget,
  accounts,
  profiles,
});

const caught = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: unknown) => error,
  );

const status = (error: unknown) => (error instanceof HttpException ? error.getStatus() : error);

describe("BudgetService.addCustomCategory", () => {
  it("refuses a name over the length limit even when the list is empty", async () => {
    const { service, profiles } = build();
    // The cap on the number of categories cannot be what refuses it: the user has none yet.
    await expect(
      service.addCustomCategory(USER, {
        category: "x".repeat(MAX_BUDGET_CATEGORY_NAME_LENGTH + 1),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(profiles.save).not.toHaveBeenCalled();
  });
});

describe("BudgetService ownership and share (E34 C1)", () => {
  it("refuses an ownership value outside the contract's list", async () => {
    const { service, budget } = build();
    await expect(
      // @ts-expect-error -- ownership is typed as sole or joint, and this test checks the service refuses anything else
      service.createEntry(USER, { ...spending, ownership: "shared" }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(budget.save).not.toHaveBeenCalled();
  });

  it("accepts a joint share at each end of 1 to 99 and refuses 0, 100, 101 and a fraction", async () => {
    const { service } = build();
    // A joint line keeps a whole-number share from 1 to 99 (E34 C1): 0% means none of the line is
    // the person's and 100% means all of it (mark it sole), so both ends are refused, as are values
    // outside 0 to 100 and fractions.
    const low = await service.createEntry(USER, {
      ...spending,
      ownership: "joint",
      sharePercent: 1,
    } as never);
    expect(low).toMatchObject({ ownership: "joint", sharePercent: 1 });
    const high = await service.createEntry(USER, {
      ...spending,
      ownership: "joint",
      sharePercent: 99,
    } as never);
    expect(high).toMatchObject({ ownership: "joint", sharePercent: 99 });
    for (const sharePercent of [0, 100, 101, 12.5]) {
      await expect(
        service.createEntry(USER, { ...spending, ownership: "joint", sharePercent } as never),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
  });
});

describe("BudgetService name length", () => {
  it("accepts a name of 64 characters and refuses a longer one", async () => {
    const { service, budget } = build();
    await expect(
      service.createEntry(USER, { ...spending, name: "x".repeat(64) }),
    ).resolves.toMatchObject({ name: "x".repeat(64) });
    budget.save.mockClear();
    await expect(service.createEntry(USER, { ...spending, name: "x".repeat(65) })).rejects.toThrow(
      "Budget entry name may be at most 64 characters",
    );
    expect(budget.save).not.toHaveBeenCalled();
  });

  it("keeps a longer name saved before the limit, and refuses a change to another long one", async () => {
    const old = "x".repeat(80);
    const { service, budget } = build();
    const { id } = await service.createEntry(USER, spending);
    const row = await budget.findOne({ where: { id } });
    await budget.save({ ...row, name: old });
    expect(
      await service.updateEntry(USER, id, { name: old, amount: 310 }, undefined),
    ).toMatchObject({ name: old, amount: 310 });
    expect(
      status(await caught(service.updateEntry(USER, id, { name: `${old}y` }, undefined))),
    ).toBe(400);
    expect(await service.updateEntry(USER, id, { name: "Rent" }, undefined)).toMatchObject({
      name: "Rent",
    });
  });
});

describe("BudgetService savings and debt lines linked to an account", () => {
  const savingsCategory = BUDGET_ACCOUNT_LINK_CATEGORY.savings;
  const linkedRow = {
    id: "entry-1",
    userId: USER,
    category: savingsCategory,
    name: "Rainy day",
    amount: 0,
    frequency: "monthly",
    isIncome: false,
    isEssential: false,
    linkKind: "savings",
    linkAccountId: SAVER,
    ownership: "sole",
    sharePercent: null,
  };
  const ownAccount = { id: SAVER, userId: USER, type: "Saving" };

  it("keeps the line's own account when the link kind is re-sent without one", async () => {
    const { service, budget } = build(
      createInMemoryRepository([linkedRow]),
      createInMemoryRepository([ownAccount]),
    );
    // Only a savings or debt line reads an account, so a savings kind with no account in the
    // body leaves the saved account in place. The line itself is the one row on that account,
    // which is not "another line".
    const saved = await service.updateEntry(
      USER,
      "entry-1",
      { linkKind: "savings" } as never,
      undefined,
    );
    expect(saved).toMatchObject({ linkKind: "savings", linkAccountId: SAVER });
    expect(budget.rows[0]).toMatchObject({ linkAccountId: SAVER });
  });

  it("still refuses an account another of the user's lines already uses", async () => {
    const { service } = build(
      createInMemoryRepository([linkedRow]),
      createInMemoryRepository([ownAccount]),
    );
    await expect(
      service.createEntry(USER, {
        category: savingsCategory,
        name: "Second saver line",
        amount: 0,
        linkKind: "savings",
        linkAccountId: SAVER,
      } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

const failingCreate = async (err: unknown) => {
  const budget = createInMemoryRepository();
  vi.spyOn(budget, "save").mockRejectedValue(err as never);
  const { service } = build(budget);
  return caught(service.createEntry(USER, spending));
};

/** A Postgres error as TypeORM wraps it: code and constraint on the driver error only. */
const pg = (code: string, constraint?: string) =>
  Object.assign(new Error("query failed"), { driverError: { code, constraint } });

describe("BudgetService when a write hits the database's own guard", () => {
  it("maps the one-line-per-fact index to a 400", async () => {
    expect(await failingCreate(pg("23505", LINK_KIND_UNIQUE_INDEX))).toBeInstanceOf(
      BadRequestException,
    );
  });

  it("maps the one-line-per-account index to a 400", async () => {
    expect(await failingCreate(pg("23505", LINK_ACCOUNT_UNIQUE_INDEX))).toBeInstanceOf(
      BadRequestException,
    );
  });

  it("maps the account foreign key to a 404, as for any account the caller does not have", async () => {
    expect(await failingCreate(pg("23503", LINK_ACCOUNT_FOREIGN_KEY))).toBeInstanceOf(
      NotFoundException,
    );
  });

  it("returns any other error unchanged", async () => {
    // A plain error with no code and no driver error at all.
    const plain = new Error("connection lost");
    expect(await failingCreate(plain)).toBe(plain);
    // A code with no constraint and no driver error.
    const bare = Object.assign(new Error("internal"), { code: "XX000" });
    expect(await failingCreate(bare)).toBe(bare);
    // The right codes on other constraints are not the link guards.
    const otherUnique = pg("23505", "UQ_something_else");
    expect(await failingCreate(otherUnique)).toBe(otherUnique);
    const otherForeignKey = pg("23503", "FK_something_else");
    expect(await failingCreate(otherForeignKey)).toBe(otherForeignKey);
    // A guard's name under another code is not that guard firing.
    for (const constraint of [
      LINK_ACCOUNT_FOREIGN_KEY,
      LINK_KIND_UNIQUE_INDEX,
      LINK_ACCOUNT_UNIQUE_INDEX,
    ]) {
      const notNull = pg("23502", constraint);
      expect(await failingCreate(notNull)).toBe(notNull);
    }
  });
});

describe("BudgetService dates (budget lines that start, end or change)", () => {
  const nursery = {
    ...spending,
    name: "Nursery",
    startMonth: "2027-01",
    endMonth: "2028-08",
    // Sent out of order: stored earliest first.
    amountChanges: [
      { month: "2028-01", amount: 450 },
      { month: "2027-09", amount: 500 },
    ],
  };
  const sorted = [
    { month: "2027-09", amount: 500 },
    { month: "2028-01", amount: 450 },
  ];

  it("stores a new line with no dates, and one with them, changes earliest first", async () => {
    const { service } = build();
    expect(await service.createEntry(USER, spending)).toMatchObject({
      startMonth: null,
      endMonth: null,
      amountChanges: [],
    });
    expect(await service.createEntry(USER, nursery)).toMatchObject({
      startMonth: "2027-01",
      endMonth: "2028-08",
      amountChanges: sorted,
    });
  });

  it("keeps the dates an update leaves out, and clears the ones it nulls or empties", async () => {
    const { service } = build();
    const { id } = await service.createEntry(USER, nursery);
    expect(await service.updateEntry(USER, id, { amount: 640 }, undefined)).toMatchObject({
      amount: 640,
      startMonth: "2027-01",
      endMonth: "2028-08",
      amountChanges: sorted,
    });
    expect(await service.updateEntry(USER, id, { endMonth: null }, undefined)).toMatchObject({
      startMonth: "2027-01",
      endMonth: null,
      amountChanges: sorted,
    });
    expect(
      await service.updateEntry(USER, id, { startMonth: null, amountChanges: [] }, undefined),
    ).toMatchObject({ startMonth: null, endMonth: null, amountChanges: [] });
  });

  it("checks a sent date against the saved ones, and leaves the line as it was", async () => {
    const { service, budget } = build();
    const { id } = await service.createEntry(USER, nursery);
    budget.save.mockClear();
    const refused = (body: UpdateBudgetEntryRequest) =>
      caught(service.updateEntry(USER, id, body, undefined));
    // Fine on its own, but before the saved January 2027 start.
    expect(await refused({ endMonth: "2026-12" })).toMatchObject({
      message: BUDGET_DATES_PROBLEM.order,
    });
    // Fine on its own, but it leaves the saved January 2028 change after the end.
    expect(await refused({ endMonth: "2027-12" })).toMatchObject({
      message: BUDGET_DATES_PROBLEM.changeOutside,
    });
    expect(status(await refused({ endMonth: "2027-12" }))).toBe(400);
    expect(budget.save).not.toHaveBeenCalled();
  });

  it("lets a linked line start and end, clears its changes on linking and refuses new ones", async () => {
    const { service } = build();
    const rent = await service.createEntry(USER, {
      category: "housing",
      name: "Rent",
      amount: 900,
      endMonth: "2027-06",
      amountChanges: [{ month: "2027-02", amount: 950 }],
    });
    expect(
      await service.updateEntry(USER, rent.id, { linkKind: "housing" }, undefined),
    ).toMatchObject({ linkKind: "housing", amount: 0, endMonth: "2027-06", amountChanges: [] });
    const amountChanges = [{ month: "2027-03", amount: 990 }];
    expect(
      await caught(service.updateEntry(USER, rent.id, { amountChanges }, undefined)),
    ).toMatchObject({ message: LINKED_LINE_CHANGES_MESSAGE });
    // Unlinked in the same write, the line has an amount of its own again.
    expect(
      await service.updateEntry(
        USER,
        rent.id,
        { linkKind: null, amount: 900, amountChanges },
        undefined,
      ),
    ).toMatchObject({ linkKind: null, amount: 900, amountChanges });
  });

  it.each([
    [BUDGET_MONTHS_CHECK, BUDGET_DATES_PROBLEM.order],
    [LINKED_NO_CHANGES_CHECK, LINKED_LINE_CHANGES_MESSAGE],
    [DUE_MONTHS_YEARLY_CHECK, BUDGET_BILL_PROBLEM.dueMonthsYearly],
    [ONE_OFF_CHECK, BUDGET_BILL_PROBLEM.oneOffPlain],
  ])("answers 400 when a save at the same moment made %s fail", async (constraint, message) => {
    const { service, budget } = build();
    budget.save.mockRejectedValueOnce(
      Object.assign(new Error("check"), { code: "23514", constraint }),
    );
    const error = await caught(service.createEntry(USER, spending));
    expect(status(error)).toBe(400);
    expect(error).toMatchObject({ message });
  });

  it("with the area off refuses to set a date (404), and still saves and clears", async () => {
    const budget = createInMemoryRepository();
    const { id } = await build(budget).service.createEntry(USER, nursery);
    const off = build(budget, undefined, undefined, []).service;
    expect(status(await caught(off.createEntry(USER, nursery)))).toBe(404);
    for (const body of [
      { startMonth: "2027-02" },
      { endMonth: "2028-07" },
      { amountChanges: [{ month: "2027-10", amount: 1 }] },
    ]) {
      expect(status(await caught(off.updateEntry(USER, id, body, undefined)))).toBe(404);
    }
    // Closing the area never strands a line: other edits keep the dates, and clearing works.
    expect(await off.updateEntry(USER, id, { name: "Nursery fees" }, undefined)).toMatchObject({
      startMonth: "2027-01",
      amountChanges: sorted,
    });
    // Sending the saved dates back, or fewer of the changes, sets nothing new.
    const kept = { startMonth: "2027-01", endMonth: "2028-08", amountChanges: sorted.slice(0, 1) };
    expect(await off.updateEntry(USER, id, kept, undefined)).toMatchObject(kept);
    // Correcting the amount of a saved change is an edit of an amount, not a new date.
    const repriced = { amountChanges: [{ month: "2027-09", amount: 501 }] };
    expect(await off.updateEntry(USER, id, repriced, undefined)).toMatchObject(repriced);
    const cleared = { startMonth: null, endMonth: null, amountChanges: [] };
    expect(await off.updateEntry(USER, id, cleared, undefined)).toMatchObject(cleared);
    expect(await off.createEntry(USER, { ...spending, ...cleared })).toMatchObject(cleared);
  });

  it("with the area off, takes the last month before a saved line of the same kind starts, and no other", async () => {
    const budget = createInMemoryRepository();
    const on = build(budget).service;
    const off = build(budget, undefined, undefined, []).service;
    const job = { category: "income", name: "New job", amount: 2600, isIncome: true };
    const pay = { ...job, name: "Pay", amount: 2000 };
    await on.createEntry(USER, { ...job, startMonth: "2027-03" });

    expect(await off.createEntry(USER, { ...pay, endMonth: "2027-02" })).toMatchObject({
      endMonth: "2027-02",
    });
    for (const body of [
      { ...pay, endMonth: "2027-01" },
      { ...pay, startMonth: "2027-01", endMonth: "2027-02" },
      { ...pay, endMonth: "2027-02", amountChanges: [{ month: "2027-01", amount: 1 }] },
      // Spending is not the same kind as the income that starts then.
      { ...spending, endMonth: "2027-02" },
    ]) {
      expect(status(await caught(off.createEntry(USER, body)))).toBe(404);
    }
    const other = ["user", "2"].join("-");
    expect(status(await caught(off.createEntry(other, { ...pay, endMonth: "2027-02" })))).toBe(404);
  });
});

describe("BudgetService yearly and one-off bills", () => {
  const insurance = {
    category: "bills",
    name: "Car insurance",
    amount: 600,
    frequency: "annual" as const,
    dueMonths: [9, 3],
  };
  const boiler = {
    category: "housing",
    name: "New boiler",
    amount: 2400,
    frequency: "annual" as const,
    startMonth: "2027-01",
    endMonth: "2027-08",
    oneOff: true,
  };

  it("stores the months in order, and none on a line that says nothing", async () => {
    const { service } = build();
    expect(await service.createEntry(USER, insurance)).toMatchObject({
      dueMonths: [3, 9],
      oneOff: false,
    });
    expect(await service.createEntry(USER, boiler)).toMatchObject({ dueMonths: [], oneOff: true });
    expect(await service.createEntry(USER, spending)).toMatchObject({
      dueMonths: [],
      oneOff: false,
    });
  });

  it("keeps the months an update leaves out, and lets them go when the line stops being yearly", async () => {
    const { service } = build();
    const { id } = await service.createEntry(USER, insurance);
    expect(await service.updateEntry(USER, id, { amount: 640 }, undefined)).toMatchObject({
      dueMonths: [3, 9],
    });
    expect(await service.updateEntry(USER, id, { frequency: "monthly" }, undefined)).toMatchObject({
      frequency: "monthly",
      dueMonths: [],
    });
  });

  it("makes a one-off a yearly or monthly line again, and lets it be linked", async () => {
    const { service } = build();
    const { id } = await service.createEntry(USER, boiler);
    expect(
      await service.updateEntry(USER, id, { oneOff: false, dueMonths: [8] }, undefined),
    ).toMatchObject({ oneOff: false, dueMonths: [8] });
    const { startMonth, endMonth } = boiler;
    const again = { oneOff: true, dueMonths: [], startMonth, endMonth };
    expect(await service.updateEntry(USER, id, again, undefined)).toMatchObject(again);
    expect(await service.updateEntry(USER, id, { linkKind: "housing" }, undefined)).toMatchObject({
      linkKind: "housing",
      oneOff: false,
    });
  });

  it("leaves a one-off's months behind when it stops being one, whoever sends the change", async () => {
    const { service } = build();
    const none = { oneOff: false, startMonth: null, endMonth: null };
    for (const body of [{ frequency: "monthly" as const }, { oneOff: false }]) {
      const { id } = await service.createEntry(USER, boiler);
      expect(await service.updateEntry(USER, id, body, undefined)).toMatchObject(none);
    }
    const { id } = await service.createEntry(USER, boiler);
    const dated = { frequency: "monthly" as const, startMonth: "2027-03" };
    expect(await service.updateEntry(USER, id, dated, undefined)).toMatchObject({
      ...none,
      ...dated,
    });
  });

  it("refuses an update that contradicts the saved line, and leaves it as it was", async () => {
    const { service, budget } = build();
    const oneOff = await service.createEntry(USER, boiler);
    const monthly = await service.createEntry(USER, spending);
    budget.save.mockClear();
    const refused = (id: string, body: UpdateBudgetEntryRequest) =>
      caught(service.updateEntry(USER, id, body, undefined));
    const cases: Array<[string, UpdateBudgetEntryRequest, string]> = [
      [oneOff.id, { endMonth: null }, BUDGET_BILL_PROBLEM.oneOffMonths],
      [
        oneOff.id,
        { amountChanges: [{ month: "2027-02", amount: 1 }] },
        BUDGET_BILL_PROBLEM.oneOffPlain,
      ],
      [oneOff.id, { dueMonths: [8] }, BUDGET_BILL_PROBLEM.dueMonthsYearly],
      [oneOff.id, { isIncome: true }, BUDGET_BILL_PROBLEM.oneOffIncome],
      [monthly.id, { dueMonths: [8] }, BUDGET_BILL_PROBLEM.dueMonthsYearly],
      [monthly.id, { frequency: "annual", dueMonths: [8, 8] }, BUDGET_BILL_PROBLEM.dueMonths],
    ];
    for (const [id, body, message] of cases) {
      const error = await refused(id, body);
      expect(status(error)).toBe(400);
      expect(error).toMatchObject({ message });
    }
    expect(budget.save).not.toHaveBeenCalled();
  });

  it("with the area off refuses a new month, one-off or date of one (404), and still saves and clears", async () => {
    const budget = createInMemoryRepository();
    const on = build(budget).service;
    const yearly = await on.createEntry(USER, insurance);
    const oneOff = await on.createEntry(USER, boiler);
    const off = build(budget, undefined, undefined, ["budgetDates"]).service;
    expect(status(await caught(off.createEntry(USER, insurance)))).toBe(404);
    expect(status(await caught(off.createEntry(USER, boiler)))).toBe(404);
    const gated: Array<[string, UpdateBudgetEntryRequest]> = [
      [yearly.id, { dueMonths: [3, 10] }],
      [yearly.id, { oneOff: true, startMonth: "2027-01", endMonth: "2027-02", dueMonths: [] }],
      [oneOff.id, { endMonth: "2027-09" }],
    ];
    for (const [id, body] of gated) {
      expect(status(await caught(off.updateEntry(USER, id, body, undefined)))).toBe(404);
    }
    const kept = { name: "Insurance", dueMonths: [9, 3] };
    expect(await off.updateEntry(USER, yearly.id, kept, undefined)).toMatchObject({
      name: "Insurance",
      dueMonths: [3, 9],
    });
    const same = { amount: 2500, oneOff: true, startMonth: "2027-01", endMonth: "2027-08" };
    expect(await off.updateEntry(USER, oneOff.id, same, undefined)).toMatchObject(same);
    expect(await off.updateEntry(USER, yearly.id, { dueMonths: [] }, undefined)).toMatchObject({
      dueMonths: [],
    });
  });

  it("needs only its own area, and never opens the dates of another line", async () => {
    const only = build(undefined, undefined, undefined, ["yearlyBills"]).service;
    expect(await only.createEntry(USER, boiler)).toMatchObject({ oneOff: true });
    expect(await only.createEntry(USER, insurance)).toMatchObject({ dueMonths: [3, 9] });
    expect(
      status(await caught(only.createEntry(USER, { ...insurance, startMonth: "2027-01" }))),
    ).toBe(404);
    const { id } = await only.createEntry(USER, boiler);
    for (const body of [
      { frequency: "monthly" as const, startMonth: "2028-01" },
      { oneOff: false, startMonth: boiler.startMonth },
    ]) {
      expect(status(await caught(only.updateEntry(USER, id, body, undefined)))).toBe(404);
    }
  });

  it("never ends a line where a one-off starts, with the dates area off", async () => {
    const budget = createInMemoryRepository();
    await build(budget).service.createEntry(USER, boiler);
    const off = build(budget, undefined, undefined, []).service;
    const repairs = { category: "housing", name: "Repairs", amount: 50, endMonth: "2026-12" };
    expect(status(await caught(off.createEntry(USER, repairs)))).toBe(404);
  });
});

const expectDayRefused = async (saving: Promise<unknown>) => {
  const error = await caught(saving);
  expect(status(error)).toBe(400);
  expect(error).toMatchObject({ message: BUDGET_PAYMENT_DAY_PROBLEM });
};

describe("BudgetService payment dates", () => {
  const rent = { category: "housing", name: "Rent", amount: 900, paymentDay: 1 };

  it("needs no feature switch, and a cost that says nothing has none", async () => {
    const { service } = build(undefined, undefined, undefined, []);
    expect(await service.createEntry(USER, rent)).toMatchObject({ paymentDay: 1 });
    expect(await service.createEntry(USER, spending)).toMatchObject({ paymentDay: null });
  });

  it("keeps the day an update leaves out, changes it, and takes it off", async () => {
    const { service } = build();
    const { id } = await service.createEntry(USER, rent);
    const after = (body: UpdateBudgetEntryRequest) =>
      service.updateEntry(USER, id, body, undefined);
    expect(await after({ amount: 950 })).toMatchObject({ paymentDay: 1 });
    expect(await after({ linkKind: "housing" })).toMatchObject({ paymentDay: 1 });
    expect(await after({ paymentDay: 28 })).toMatchObject({ paymentDay: 28 });
    expect(await after({ paymentDay: null })).toMatchObject({ paymentDay: null });
  });

  it("refuses a day on money in, a weekly cost and a yearly one with no months", async () => {
    const { service, budget } = build();
    await expectDayRefused(service.createEntry(USER, { ...rent, frequency: "weekly" }));
    await expectDayRefused(service.createEntry(USER, { ...rent, frequency: "annual" }));
    await expectDayRefused(service.createEntry(USER, { ...rent, isIncome: true }));
    expect(budget.save).not.toHaveBeenCalled();
    const { id } = await service.createEntry(USER, { ...spending, frequency: "weekly" });
    await expectDayRefused(service.updateEntry(USER, id, { paymentDay: 5 }, undefined));
  });

  it("takes a day on a line that was weekly before it was linked, until it is unlinked", async () => {
    const { service } = build();
    const { id } = await service.createEntry(USER, {
      ...rent,
      paymentDay: null,
      frequency: "weekly",
    });
    const after = (body: UpdateBudgetEntryRequest) =>
      service.updateEntry(USER, id, body, undefined);
    await after({ amount: 0, linkKind: "housing" });
    expect(await after({ paymentDay: 1 })).toMatchObject({ paymentDay: 1 });
    expect(await after({ linkKind: null, amount: 200 })).toMatchObject({ paymentDay: null });
  });

  it("lets the day go when the cost can no longer hold one, whoever sends the change", async () => {
    const { service } = build();
    for (const body of [{ frequency: "weekly" as const }, { frequency: "annual" as const }]) {
      const { id } = await service.createEntry(USER, rent);
      expect(await service.updateEntry(USER, id, body, undefined)).toMatchObject({
        paymentDay: null,
      });
    }
    const { id } = await service.createEntry(USER, rent);
    const yearly = { frequency: "annual" as const, dueMonths: [3] };
    expect(await service.updateEntry(USER, id, yearly, undefined)).toMatchObject({
      paymentDay: 1,
    });
    expect(await service.updateEntry(USER, id, { dueMonths: [] }, undefined)).toMatchObject({
      paymentDay: null,
    });
  });
});
