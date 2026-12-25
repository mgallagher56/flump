import { randomUUID } from "node:crypto";
import { BUY_TO_LET_PROPERTY_LABEL, HOME_ESTIMATE_LABEL } from "@flump/finance-engine";
import { Test } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import { EntityManager, In, IsNull } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import { encodeCursor } from "../../contract/pagination";
import { AccountDetail } from "../../entities/account-detail.entity";
import { Account } from "../../entities/account.entity";
import { BankConnection } from "../../entities/bank-connection.entity";
import { createInMemoryRepository } from "../../testing/in-memory-repository";
import { withManager } from "../../testing/with-manager";
import { AccountIntakeService } from "./account-intake.service";

type Row = NonNullable<Parameters<typeof createInMemoryRepository>[0]>[number];

const OWNER = "userA";
const HOME = randomUUID();
const MORT = randomUUID();
const SECOND = randomUUID();
const THIRD = randomUUID();
const PRECONDITION = {
  status: 412,
  response: {
    code: "precondition_failed",
    message: "This was changed somewhere else since you loaded it. Reload it and try again.",
  },
};
const badRequest = (message: string) => ({
  status: 400,
  response: { statusCode: 400, error: "Bad Request", message },
});
const notFound = (message: string) => ({
  status: 404,
  response: { statusCode: 404, error: "Not Found", message },
});
const conflict = (message: string) => ({
  status: 409,
  response: { statusCode: 409, error: "Conflict", message },
});

const intakeOver = async (accounts: object, details: object, connections: object = {}) => {
  const testing = await Test.createTestingModule({
    providers: [
      AccountIntakeService,
      { provide: getRepositoryToken(Account), useValue: accounts },
      { provide: getRepositoryToken(AccountDetail), useValue: details },
      { provide: getRepositoryToken(BankConnection), useValue: connections },
    ],
  }).compile();
  return testing.get(AccountIntakeService);
};

interface UncheckedWrites {
  createMortgageWithProperty(userId: string, body: unknown): Promise<object>;
  saveHomePair(userId: string, body: unknown): Promise<object>;
  deleteHomePair(userId: string, body: unknown): Promise<object>;
}

const unchecked = (svc: UncheckedWrites): UncheckedWrites => svc;

const account = (extra: Row = {}): Row => ({
  id: HOME,
  userId: OWNER,
  name: "Home",
  type: "Property",
  accountSubtype: "home",
  childMoney: false,
  heldBefore: false,
  balance: 400_000,
  interestRate: null,
  monthlyContribution: null,
  creditLimit: null,
  promoZeroPercentUntil: null,
  termMonths: null,
  fixedRateEndDate: null,
  ratePeriods: null,
  isCurrent: true,
  closedOn: null,
  currency: "GBP",
  studentLoanPlan: null,
  ownership: "sole",
  sharePercent: null,
  linkedAccountId: null,
  repaymentType: null,
  connectionId: null,
  externalAccountId: null,
  createdAt: "2026-01-02T03:04:05.000Z",
  updatedAt: "2026-02-03T04:05:06.000Z",
  ...extra,
});
const mortgage = (extra: Row = {}): Row =>
  account({
    id: MORT,
    name: "Nationwide",
    type: "Mortgage",
    accountSubtype: "residential_mortgage",
    balance: -280_000,
    ...extra,
  });
const listBuilder = (entities: Array<Row> = [], raw: Array<Row> = []) => {
  const qb = {
    where: vi.fn(),
    andWhere: vi.fn(),
    innerJoin: vi.fn(),
    addSelect: vi.fn(),
    orderBy: vi.fn(),
    addOrderBy: vi.fn(),
    limit: vi.fn(),
    distinctOn: vi.fn(),
    getRawAndEntities: vi.fn(async () => ({ entities, raw })),
    getMany: vi.fn(async () => entities),
  };
  for (const step of [
    qb.where,
    qb.andWhere,
    qb.innerJoin,
    qb.addSelect,
    qb.orderBy,
    qb.addOrderBy,
    qb.limit,
    qb.distinctOn,
  ]) {
    step.mockReturnValue(qb);
  }
  return qb;
};

const readRepo = (rows: Array<Row>, qb = listBuilder()) => ({
  find: vi.fn(async () => rows),
  findOne: vi.fn(async (): Promise<Row | null> => rows[0] ?? null),
  createQueryBuilder: vi.fn(() => qb),
});

const byMonth = { year: "ASC", month: "ASC" };

describe("account reads: the queries made", () => {
  it("getAccounts reads the caller's accounts oldest first and groups their months", async () => {
    const rows = [account({ id: "a" }), account({ id: "b" }), account({ id: "c" })];
    const months = [
      { id: 1, accountId: "b", value: 1 },
      { id: 2, accountId: "a", value: 2 },
      { id: 3, accountId: "b", value: 3 },
    ];
    const accounts = readRepo(rows);
    const details = readRepo(months);

    const result = await (await intakeOver(accounts, details)).getAccounts(OWNER);

    expect(accounts.find).toHaveBeenCalledWith({
      where: { userId: OWNER },
      order: { createdAt: "ASC" },
    });
    expect(details.find).toHaveBeenCalledWith({
      where: { accountId: In(["a", "b", "c"]) },
      order: byMonth,
    });
    expect(result).toEqual([
      { ...rows[0], details: [months[1]] },
      { ...rows[1], details: [months[0], months[2]] },
      { ...rows[2], details: [] },
    ]);
  });

  it("getAccounts asks for no months when there are no accounts", async () => {
    const details = readRepo([]);
    await expect((await intakeOver(readRepo([]), details)).getAccounts(OWNER)).resolves.toEqual([]);
    expect(details.find).not.toHaveBeenCalled();
  });

  it("getAccount reads the one account by owner and its months in order", async () => {
    const accounts = readRepo([account()]);
    const details = readRepo([{ id: 7 }]);

    const result = await (await intakeOver(accounts, details)).getAccount(OWNER, HOME);

    expect(accounts.findOne).toHaveBeenCalledWith({ where: { id: HOME, userId: OWNER } });
    expect(details.find).toHaveBeenCalledWith({ where: { accountId: HOME }, order: byMonth });
    expect(result).toEqual({ ...account(), details: [{ id: 7 }] });
  });

  it.each([
    ["getAccount", (s: AccountIntakeService) => s.getAccount(OWNER, HOME)],
    ["getAccountDetails", (s: AccountIntakeService) => s.getAccountDetails(OWNER, HOME)],
    [
      "listAccountDetails",
      (s: AccountIntakeService) => s.listAccountDetails(OWNER, { limit: 5 }, HOME),
    ],
  ])("%s is a 404 for an account that is not there", async (_name, call) => {
    const details = readRepo([]);
    await expect(call(await intakeOver(readRepo([]), details))).rejects.toMatchObject(
      notFound("Account not found"),
    );
    expect(details.find).not.toHaveBeenCalled();
    expect(details.createQueryBuilder).not.toHaveBeenCalled();
  });

  it("getAccountDetails for one account reads it by owner and its months in order", async () => {
    const accounts = readRepo([account()]);
    const details = readRepo([{ id: 4 }]);

    await expect(
      (await intakeOver(accounts, details)).getAccountDetails(OWNER, HOME),
    ).resolves.toEqual([{ id: 4 }]);
    expect(accounts.findOne).toHaveBeenCalledWith({ where: { id: HOME, userId: OWNER } });
    expect(details.find).toHaveBeenCalledWith({ where: { accountId: HOME }, order: byMonth });
  });

  it("getAccountDetails for all accounts selects only their ids", async () => {
    const accounts = readRepo([{ id: "a" }, { id: "b" }]);
    const details = readRepo([{ id: 9 }]);

    await expect((await intakeOver(accounts, details)).getAccountDetails(OWNER)).resolves.toEqual([
      { id: 9 },
    ]);
    expect(accounts.find).toHaveBeenCalledWith({ where: { userId: OWNER }, select: { id: true } });
    expect(details.find).toHaveBeenCalledWith({
      where: { accountId: In(["a", "b"]) },
      order: byMonth,
    });
  });

  it("getAccountDetails is empty, with no second query, when there are no accounts", async () => {
    const details = readRepo([]);
    await expect(
      (await intakeOver(readRepo([]), details)).getAccountDetails(OWNER),
    ).resolves.toEqual([]);
    expect(details.find).not.toHaveBeenCalled();
  });
});

describe("account pages: order, cursor and history", () => {
  const noRows: Array<Row> = [];
  const STAMP = "2026-11-01T09:30:00.123456";

  it("orders accounts by created time then id, after the cursor", async () => {
    const id = randomUUID();
    const rows = [account({ id }), account({ id: SECOND })];
    const qb = listBuilder(rows, [{ __keyset_0: STAMP, __keyset_1: id }, {}]);
    const cursor = encodeCursor([STAMP, THIRD]);

    const page = await (
      await intakeOver(readRepo([], qb), readRepo([]))
    ).listAccounts(OWNER, { limit: 1, cursor }, "none");

    expect(qb.where.mock.calls).toEqual([["a.userId = :userId", { userId: OWNER }]]);
    expect(qb.andWhere.mock.calls).toEqual([
      [
        `("a"."created_at", "a"."id") > ((CAST(:__keyset0 AS timestamp) AT TIME ZONE 'UTC'), CAST(:__keyset1 AS uuid))`,
        { __keyset0: STAMP, __keyset1: THIRD },
      ],
    ]);
    expect(qb.orderBy.mock.calls).toEqual([['"a"."created_at"', "ASC"]]);
    expect(qb.addOrderBy.mock.calls).toEqual([['"a"."id"', "ASC"]]);
    expect(qb.addSelect.mock.calls).toEqual([
      [`to_char("a"."created_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US')`, "__keyset_0"],
      [`"a"."id"::text`, "__keyset_1"],
    ]);
    expect(page).toEqual({
      items: [{ ...rows[0], details: [] }],
      nextCursor: encodeCursor([STAMP, id]),
    });
  });

  it("orders monthly values by year, month then row id, for one account of the caller's", async () => {
    const qb = listBuilder(
      [{ id: 3 }, { id: 4 }],
      [{ __keyset_0: "2026", __keyset_1: "9", __keyset_2: "3" }, {}],
    );

    const page = await (
      await intakeOver(readRepo([account()]), readRepo([], qb))
    ).listAccountDetails(OWNER, { limit: 1, cursor: encodeCursor([2025, 12, 1]) }, HOME);

    expect(qb.innerJoin.mock.calls).toEqual([
      [Account, "owner", '"owner"."id" = "d"."account_id"'],
    ]);
    expect(qb.where.mock.calls).toEqual([['"owner"."user_id" = :userId', { userId: OWNER }]]);
    expect(qb.andWhere.mock.calls).toEqual([
      ['"d"."account_id" = :accountId', { accountId: HOME }],
      [
        `("d"."year", "d"."month", "d"."id") > (CAST(:__keyset0 AS integer), CAST(:__keyset1 AS integer), CAST(:__keyset2 AS integer))`,
        { __keyset0: 2025, __keyset1: 12, __keyset2: 1 },
      ],
    ]);
    expect(qb.orderBy.mock.calls).toEqual([['"d"."year"', "ASC"]]);
    expect(qb.addOrderBy.mock.calls).toEqual([
      ['"d"."month"', "ASC"],
      ['"d"."id"', "ASC"],
    ]);
    expect(qb.addSelect.mock.calls).toEqual([
      [`"d"."year"::text`, "__keyset_0"],
      [`"d"."month"::text`, "__keyset_1"],
      [`"d"."id"::text`, "__keyset_2"],
    ]);
    expect(page).toEqual({ items: [{ id: 3 }], nextCursor: encodeCursor([2026, 9, 3]) });
  });

  it("reads every account's monthly values without an account filter", async () => {
    const accounts = readRepo([]);
    const qb = listBuilder();
    await (await intakeOver(accounts, readRepo([], qb))).listAccountDetails(OWNER, { limit: 5 });
    expect(accounts.findOne).not.toHaveBeenCalled();
    expect(qb.andWhere).not.toHaveBeenCalled();
  });

  it("latest asks the database for the newest month of each listed account", async () => {
    const newest = listBuilder([{ id: 8, accountId: SECOND }]);
    const accounts = readRepo([], listBuilder([account(), account({ id: SECOND })], [{}, {}]));
    const details = readRepo([], newest);

    const page = await (
      await intakeOver(accounts, details)
    ).listAccounts(OWNER, { limit: 5 }, "latest");

    expect(details.createQueryBuilder).toHaveBeenCalledWith("d");
    expect(newest.distinctOn).toHaveBeenCalledWith(["d.accountId"]);
    expect(newest.where.mock.calls).toEqual([
      ["d.accountId IN (:...accountIds)", { accountIds: [HOME, SECOND] }],
    ]);
    expect(newest.orderBy.mock.calls).toEqual([["d.accountId", "ASC"]]);
    expect(newest.addOrderBy.mock.calls).toEqual([
      ["d.year", "DESC"],
      ["d.month", "DESC"],
    ]);
    expect(page.items.map((a) => a.details)).toEqual([[], [{ id: 8, accountId: SECOND }]]);
  });

  it("all reads every month oldest first, inside the caller's transaction", async () => {
    const accounts = readRepo([], listBuilder([account()], [{}]));
    const details = readRepo([{ id: 1, accountId: HOME }]);
    const manager: EntityManager = Object.assign(Object.create(EntityManager.prototype), {
      getRepository: (entity: unknown) => (entity === AccountDetail ? details : accounts),
    });
    const outside = readRepo([]);

    const page = await (
      await intakeOver(outside, outside)
    ).listAccounts(OWNER, { limit: 5 }, "all", manager);

    expect(details.find).toHaveBeenCalledWith({
      where: { accountId: In([HOME]) },
      order: byMonth,
    });
    expect(outside.createQueryBuilder).not.toHaveBeenCalled();
    expect(outside.find).not.toHaveBeenCalled();
    expect(page.items).toEqual([{ ...account(), details: [{ id: 1, accountId: HOME }] }]);
  });

  it.each([
    ["no accounts", noRows, "all" as const],
    ["none asked for", [account()], "none" as const],
  ])("runs no history query with %s", async (_name, rows, option) => {
    const details = readRepo([]);
    const accounts = readRepo(
      [],
      listBuilder(
        rows,
        rows.map(() => ({})),
      ),
    );
    await (await intakeOver(accounts, details)).listAccounts(OWNER, { limit: 5 }, option);
    expect(details.find).not.toHaveBeenCalled();
    expect(details.createQueryBuilder).not.toHaveBeenCalled();
  });
});

const writeSetup = async (rows: Array<Row> = []) => {
  const accounts = createInMemoryRepository(rows);
  const details = createInMemoryRepository();
  const connections = { findOne: vi.fn(async (): Promise<Row | null> => null) };
  const svc = await intakeOver(accounts, details, connections);
  return { svc, accounts, details, connections };
};

describe("createAccount with a bank connection", () => {
  const body = { name: "Bank", type: "Current", balance: 12, connectionId: THIRD };

  it("refuses a connection that is not the caller's and saves nothing", async () => {
    const { svc, accounts, connections } = await writeSetup();
    await expect(svc.createAccount(OWNER, body)).rejects.toMatchObject(
      notFound("Bank connection not found"),
    );
    expect(connections.findOne).toHaveBeenCalledWith({ where: { id: THIRD, userId: OWNER } });
    expect(accounts.save).not.toHaveBeenCalled();
  });

  it("stores the connection and leaves the history to the sync", async () => {
    const { svc, details, connections } = await writeSetup();
    connections.findOne.mockResolvedValueOnce({ id: THIRD });
    const saved = await svc.createAccount(OWNER, body);
    expect(saved.connectionId).toBe(THIRD);
    expect(details.rows).toEqual([]);
  });

  it("looks up no connection when none is sent", async () => {
    const { svc, connections, details } = await writeSetup();
    await svc.createAccount(OWNER, { name: "Cash", type: "Current", balance: 12 });
    expect(connections.findOne).not.toHaveBeenCalled();
    expect(details.rows.map((r) => r.value)).toEqual([12]);
  });
});

describe("createMortgageWithProperty", () => {
  const loan = { name: "Loan on house", balance: 150_000 };

  it.each([
    ["no body", undefined],
    ["no property", { mortgage: loan }],
    ["a property that is text", { mortgage: loan, property: "house" }],
    ["a property that is a number", { mortgage: loan, property: 5 }],
  ])("refuses %s and saves nothing", async (_name, body) => {
    const { svc, accounts } = await writeSetup();
    await expect(unchecked(svc).createMortgageWithProperty(OWNER, body)).rejects.toMatchObject(
      badRequest("property is required"),
    );
    expect(accounts.save).not.toHaveBeenCalled();
  });

  it.each([undefined, 0, -1])("refuses a property value of %s", async (balance) => {
    const { svc, accounts } = await writeSetup();
    await expect(
      unchecked(svc).createMortgageWithProperty(OWNER, { mortgage: loan, property: { balance } }),
    ).rejects.toMatchObject(badRequest("property.balance must be a number above 0"));
    expect(accounts.save).not.toHaveBeenCalled();
  });

  it("accepts a property value of one penny", async () => {
    const { svc } = await writeSetup();
    const saved = await svc.createMortgageWithProperty(OWNER, {
      mortgage: loan,
      property: { balance: 0.01 },
    });
    expect(saved.property.balance).toBe(0.01);
  });

  it("never takes bank ids or a link for the mortgage from the body", async () => {
    const { svc, accounts } = await writeSetup();
    await unchecked(svc).createMortgageWithProperty(OWNER, {
      mortgage: { ...loan, externalAccountId: "bank-ref", linkedAccountId: THIRD },
      property: { balance: 200_000 },
    });
    const [property, loanRow] = accounts.rows;
    expect(loanRow?.externalAccountId).toBeUndefined();
    expect(loanRow?.linkedAccountId).toBe(property?.id);
  });

  it.each([
    ["btl_mortgage", undefined, "rental", BUY_TO_LET_PROPERTY_LABEL],
    ["residential_mortgage", "", "home", HOME_ESTIMATE_LABEL],
    ["residential_mortgage", "Cottage", "home", "Cottage"],
  ])(
    "gives a %s property named %j the kind %s",
    async (subtype, name, propertyKind, expectedName) => {
      const { svc } = await writeSetup();
      const saved = await svc.createMortgageWithProperty(OWNER, {
        mortgage: { ...loan, accountSubtype: subtype },
        property: { balance: 200_000, name },
      });
      expect(saved.property).toMatchObject({
        name: expectedName,
        type: "Property",
        accountSubtype: propertyKind,
        balance: 200_000,
      });
      expect(saved.mortgage).toMatchObject({
        name: "Loan on house",
        type: "Mortgage",
        balance: -150_000,
        linkedAccountId: saved.property.id,
      });
    },
  );
});

describe("saveHomePair: the request", () => {
  const noMortgages: Array<Row> = [];
  it.each([
    ["no body", undefined, "property or mortgage is required"],
    ["neither side", { otherMortgages: [] }, "property or mortgage is required"],
    [
      "a list that is not a list",
      { property: { fields: {} }, otherMortgages: "x" },
      "otherMortgages must be a list",
    ],
    ["a side that is text", { property: "x" }, "each side needs its fields"],
    ["a side with no fields", { mortgage: {} }, "each side needs its fields"],
    ["fields that are text", { mortgage: { fields: "x" } }, "each side needs its fields"],
    ["fields that are null", { property: { fields: null } }, "each side needs its fields"],
    [
      "another mortgage that is text",
      { property: { accountId: HOME, fields: {} }, otherMortgages: ["x"] },
      "each side needs its fields",
    ],
    [
      "other mortgages with no property",
      { mortgage: { fields: {} }, otherMortgages: [{ accountId: SECOND, fields: {} }] },
      "otherMortgages needs the saved property they are on",
    ],
    [
      "other mortgages with a new property",
      { property: { fields: {} }, otherMortgages: [{ accountId: SECOND, fields: {} }] },
      "otherMortgages needs the saved property they are on",
    ],
  ])("refuses %s", async (_name, body, message) => {
    const { svc, accounts } = await writeSetup();
    await expect(unchecked(svc).saveHomePair(OWNER, body)).rejects.toMatchObject(
      badRequest(message),
    );
    expect(accounts.findOne).not.toHaveBeenCalled();
    expect(accounts.save).not.toHaveBeenCalled();
  });

  it.each([
    [
      "property",
      mortgage({ id: HOME }),
      "property.accountId must be a Property",
      { property: { accountId: HOME, fields: { balance: 1 } } },
    ],
    [
      "mortgage",
      account({ id: MORT }),
      "mortgage.accountId must be a Mortgage",
      { mortgage: { accountId: MORT, fields: { balance: 1 } } },
    ],
  ])("refuses a %s side naming the wrong type", async (_side, row, message, body) => {
    const { svc, accounts } = await writeSetup([row]);
    await expect(svc.saveHomePair(OWNER, body)).rejects.toMatchObject(badRequest(message));
    expect(accounts.save).not.toHaveBeenCalled();
  });

  it("refuses a closed account", async () => {
    const { svc, accounts } = await writeSetup([account({ closedOn: "2026-03-04" })]);
    await expect(
      svc.saveHomePair(OWNER, { property: { accountId: HOME, fields: { balance: 1 } } }),
    ).rejects.toMatchObject(conflict("This account is closed. Reopen it to change it."));
    expect(accounts.save).not.toHaveBeenCalled();
  });

  it("is a 404 for a side that is not the caller's", async () => {
    const { svc } = await writeSetup([account({ userId: "userB" })]);
    await expect(
      svc.saveHomePair(OWNER, { property: { accountId: HOME, fields: {} } }),
    ).rejects.toMatchObject(notFound("Account not found"));
  });

  it.each([
    ["is not there", noMortgages, notFound("Account not found")],
    [
      "is not a mortgage",
      [account({ id: SECOND, linkedAccountId: HOME })],
      badRequest("otherMortgages must be mortgages on this property"),
    ],
    [
      "is on another property",
      [mortgage({ id: SECOND, linkedAccountId: THIRD })],
      badRequest("otherMortgages must be mortgages on this property"),
    ],
  ])("refuses another mortgage that %s", async (_name, rows, expected) => {
    const { svc, accounts } = await writeSetup([account(), ...rows]);
    await expect(
      svc.saveHomePair(OWNER, {
        property: { accountId: HOME, fields: { balance: 1 } },
        otherMortgages: [{ accountId: SECOND, fields: {} }],
      }),
    ).rejects.toMatchObject(expected);
    expect(accounts.save).not.toHaveBeenCalled();
    expect(accounts.update).not.toHaveBeenCalled();
  });
});

describe("saveHomePair: new rows and linking", () => {
  it.each([
    ["absent", undefined],
    ["a number", 5],
    ["blank", "   "],
  ])("refuses a new row whose name is %s", async (_name, name) => {
    const { svc, accounts } = await writeSetup();
    await expect(
      unchecked(svc).saveHomePair(OWNER, { property: { fields: { name, balance: 3 } } }),
    ).rejects.toMatchObject(badRequest("a new row needs a name"));
    expect(accounts.save).not.toHaveBeenCalled();
  });

  it.each([
    [undefined, 0],
    [250_000, 250_000],
  ])("adds a named property with balance %s as %s", async (balance, stored) => {
    const { svc, details } = await writeSetup();
    const saved = await svc.saveHomePair(OWNER, {
      property: { fields: { name: "Flat", balance } },
    });
    expect(saved).toEqual({
      property: expect.objectContaining({
        name: "Flat",
        type: "Property",
        balance: stored,
        currency: "GBP",
        userId: OWNER,
      }),
      mortgage: null,
    });
    expect(details.rows.map((r) => r.value)).toEqual([stored]);
  });

  it("returns only the mortgage when only a mortgage is sent", async () => {
    const { svc, accounts } = await writeSetup([mortgage()]);
    const saved = await svc.saveHomePair(OWNER, { mortgage: { accountId: MORT, fields: {} } });
    expect(saved).toStrictEqual({ property: null, mortgage: mortgage() });
    expect(accounts.update).not.toHaveBeenCalled();
  });

  it("does not link a mortgage already on the property", async () => {
    const linked = mortgage({ linkedAccountId: HOME });
    const { svc, accounts } = await writeSetup([account(), linked]);
    const saved = await svc.saveHomePair(OWNER, {
      property: { accountId: HOME, fields: {} },
      mortgage: { accountId: MORT, fields: {} },
    });
    expect(saved).toStrictEqual({ property: account(), mortgage: linked });
    expect(accounts.update).not.toHaveBeenCalled();
  });

  it("links the mortgage by owner and returns it as read back", async () => {
    const { svc, accounts } = await writeSetup([account(), mortgage()]);
    const saved = await svc.saveHomePair(OWNER, {
      property: { accountId: HOME, fields: {} },
      mortgage: { accountId: MORT, fields: {} },
    });
    expect(accounts.update).toHaveBeenCalledWith(
      { id: MORT, userId: OWNER },
      { linkedAccountId: HOME },
    );
    expect(saved).toStrictEqual({
      property: account(),
      mortgage: mortgage({ linkedAccountId: HOME }),
    });
  });

  it("is a 404 when the mortgage is gone by the time it is read back", async () => {
    const { svc, accounts } = await writeSetup([account(), mortgage()]);
    accounts.update.mockImplementationOnce(async () => {
      accounts.rows.splice(1, 1);
    });
    await expect(
      svc.saveHomePair(OWNER, {
        property: { accountId: HOME, fields: {} },
        mortgage: { accountId: MORT, fields: {} },
      }),
    ).rejects.toMatchObject(notFound("Account not found"));
  });

  it("returns every other mortgage in the order sent", async () => {
    const second = mortgage({ id: SECOND, name: "Barclays", linkedAccountId: HOME });
    const third = mortgage({ id: THIRD, name: "HSBC", linkedAccountId: HOME });
    const { svc } = await writeSetup([account(), second, third]);
    const saved = await svc.saveHomePair(OWNER, {
      property: { accountId: HOME, fields: {} },
      otherMortgages: [
        { accountId: THIRD, fields: {} },
        { accountId: SECOND, fields: {} },
      ],
    });
    expect(saved).toStrictEqual({
      property: account(),
      mortgage: null,
      otherMortgages: [third, second],
    });
  });
});

const claiming = async (affected: number, count: number) => {
  const setup = await writeSetup([account()]);
  const update = {
    update: () => update,
    set: () => update,
    where: vi.fn((_sql: string, _params: Row) => update),
    execute: async () => ({ affected }),
  };
  const counting = { where: () => counting, getCount: async () => count };
  const createQueryBuilder = vi.fn((alias?: string) => (alias ? counting : update));
  Object.assign(setup.accounts, { createQueryBuilder });
  const save = (expectedUpdatedAt?: string) =>
    setup.svc.saveHomePair(OWNER, {
      property: { accountId: HOME, expectedUpdatedAt, fields: {} },
    });
  return { ...setup, update, save, createQueryBuilder };
};

describe("saveHomePair: a saved row sent with no change", () => {
  const VERSION = "2026-11-01T09:30:00.123Z";
  it("claims the current version on the caller's own row", async () => {
    const { save, update } = await claiming(1, 0);
    await expect(save(VERSION)).resolves.toStrictEqual({ property: account(), mortgage: null });
    expect(update.where).toHaveBeenCalledWith(expect.any(String), {
      id: HOME,
      user_id: OWNER,
      expectedVersion: VERSION,
    });
  });

  it("claims nothing when no version is sent", async () => {
    const { save, createQueryBuilder } = await claiming(0, 0);
    await expect(save()).resolves.toStrictEqual({ property: account(), mortgage: null });
    expect(createQueryBuilder).not.toHaveBeenCalled();
  });

  it.each([
    ["stale", 1, VERSION, PRECONDITION],
    ["missing", 0, VERSION, notFound("Account not found")],
    ["not a date", 1, "yesterday", PRECONDITION],
  ])("refuses a version that is %s", async (_name, count, version, expected) => {
    const { save, accounts } = await claiming(0, count);
    await expect(save(version)).rejects.toMatchObject(expected);
    expect(accounts.save).not.toHaveBeenCalled();
  });

  it("refuses a date that cannot be read even when the row has changes", async () => {
    const { svc, accounts } = await writeSetup([account()]);
    await expect(
      svc.saveHomePair(OWNER, {
        property: { accountId: HOME, expectedUpdatedAt: "soon", fields: { balance: 1 } },
      }),
    ).rejects.toMatchObject(PRECONDITION);
    expect(accounts.save).not.toHaveBeenCalled();
  });

  it("is a 404 when the row is gone after the first check", async () => {
    const { svc, accounts } = await writeSetup([account()]);
    accounts.findOne.mockResolvedValueOnce(account()).mockResolvedValueOnce(null);
    await expect(
      svc.saveHomePair(OWNER, { property: { accountId: HOME, fields: {} } }),
    ).rejects.toMatchObject(notFound("Account not found"));
  });
});

const deleteSetup = async (rows: Array<Row>) => {
  const accounts = createInMemoryRepository(rows);
  const details = createInMemoryRepository();
  const transactions = { delete: vi.fn() };
  const audit = { insert: vi.fn(async (_event: Row) => undefined) };
  withManager(accounts, {
    AccountDetail: details,
    Transaction: transactions,
    AuditEvent: audit,
  });
  const svc = await intakeOver(accounts, details);
  return { svc, accounts, audit };
};
const pair = () => [
  account(),
  mortgage({ linkedAccountId: HOME }),
  mortgage({ id: SECOND, linkedAccountId: HOME }),
];

describe("deleteHomePair", () => {
  it.each([
    ["no body", undefined],
    ["an empty body", {}],
    ["a blank property id", { propertyId: "" }],
    ["a property id that is not text", { propertyId: 5 }],
    ["only blank mortgage ids", { mortgageIds: ["", ""] }],
  ])("refuses %s", async (_name, body) => {
    const { svc, accounts } = await deleteSetup(pair());
    await expect(unchecked(svc).deleteHomePair(OWNER, body)).rejects.toMatchObject(
      badRequest("propertyId or mortgageIds is required"),
    );
    expect(accounts.remove).not.toHaveBeenCalled();
  });

  it.each([
    ["not a list", "x"],
    ["a list holding a number", [MORT, 5]],
  ])("refuses mortgage ids that are %s", async (_name, mortgageIds) => {
    const { svc, accounts } = await deleteSetup(pair());
    await expect(unchecked(svc).deleteHomePair(OWNER, { mortgageIds })).rejects.toMatchObject(
      badRequest("mortgageIds must be a list of ids"),
    );
    expect(accounts.remove).not.toHaveBeenCalled();
  });

  it("checks the property first, then deletes mortgages before it, once each", async () => {
    const { svc, accounts, audit } = await deleteSetup([
      ...pair(),
      mortgage({ id: THIRD, linkedAccountId: HOME }),
    ]);

    await expect(
      svc.deleteHomePair(OWNER, {
        propertyId: HOME,
        mortgageIds: [SECOND, "", MORT, SECOND, THIRD],
      }),
    ).resolves.toStrictEqual({ success: true });

    const locked = accounts.findOne.mock.calls.slice(0, 4).map(([o]) => o?.where);
    expect(locked).toEqual([HOME, SECOND, MORT, THIRD].map((id) => ({ id, userId: OWNER })));
    expect(accounts.find).toHaveBeenCalledWith({
      where: { linkedAccountId: HOME, userId: OWNER, closedOn: IsNull() },
    });
    expect(accounts.remove.mock.calls.map(([r]) => r.id)).toEqual([THIRD, MORT, SECOND, HOME]);
    expect(audit.insert.mock.calls.map(([e]) => [e.targetId, e.action, e.userId])).toEqual(
      [THIRD, MORT, SECOND, HOME].map((id) => [id, "account.deleted", OWNER]),
    );
  });

  it("deletes a property when a closed mortgage on it is not named", async () => {
    const { svc, accounts } = await deleteSetup([
      account(),
      mortgage({ linkedAccountId: HOME, closedOn: "2026-04-05" }),
    ]);
    await svc.deleteHomePair(OWNER, { propertyId: HOME });
    expect(accounts.rows.map((r) => r.id)).toEqual([MORT]);
  });

  it("is a 404 for an id that is not the caller's", async () => {
    const { svc, accounts } = await deleteSetup([mortgage({ userId: "userB" })]);
    await expect(svc.deleteHomePair(OWNER, { mortgageIds: [MORT] })).rejects.toMatchObject(
      notFound("Account not found"),
    );
    expect(accounts.remove).not.toHaveBeenCalled();
  });

  it.each([
    ["Property", mortgage({ id: THIRD }), { propertyId: THIRD }],
    ["Mortgage", account({ id: THIRD }), { mortgageIds: [THIRD] }],
  ])("refuses an id that is not a %s", async (type, row, body) => {
    const { svc, accounts } = await deleteSetup([row]);
    await expect(svc.deleteHomePair(OWNER, body)).rejects.toMatchObject(
      badRequest(`${THIRD} is not a ${type}`),
    );
    expect(accounts.remove).not.toHaveBeenCalled();
  });

  it("refuses a mortgage that is not on the property", async () => {
    const { svc, accounts } = await deleteSetup([account(), mortgage()]);
    await expect(
      svc.deleteHomePair(OWNER, { propertyId: HOME, mortgageIds: [MORT] }),
    ).rejects.toMatchObject(
      conflict("A mortgage named is not on this property. Reload and try again."),
    );
    expect(accounts.remove).not.toHaveBeenCalled();
  });

  it("refuses to leave an open mortgage on the property unnamed", async () => {
    const { svc, accounts } = await deleteSetup(pair());
    await expect(
      svc.deleteHomePair(OWNER, { propertyId: HOME, mortgageIds: [MORT] }),
    ).rejects.toMatchObject(
      conflict("A mortgage on this property was not named. Reload and try again."),
    );
    expect(accounts.remove).not.toHaveBeenCalled();
  });
});
