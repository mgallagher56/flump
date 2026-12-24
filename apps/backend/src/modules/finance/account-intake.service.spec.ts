import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import type { Repository } from "typeorm";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { encodeCursor } from "../../contract/pagination";
import type { AccountDetail } from "../../entities/account-detail.entity";
import type { Account } from "../../entities/account.entity";
import type { BankConnection } from "../../entities/bank-connection.entity";
import { createInMemoryRepository } from "../../testing/in-memory-repository";
import { at } from "../../testing/must";
import { AccountIntakeService } from "./account-intake.service";
import type { UpdateAccountDto } from "./account-writes";

/** Builds the service over test doubles, which stand in for the TypeORM repositories. */
const intakeOver = (
  accounts: unknown,
  details: unknown,
  connections: unknown,
): AccountIntakeService =>
  new AccountIntakeService(
    accounts as Repository<Account>,
    details as Repository<AccountDetail>,
    connections as Repository<BankConnection>,
  );

const createMocks = () => {
  const auditInsert = vi.fn().mockResolvedValue(undefined);
  const accountDetailRepo = {
    find: vi.fn(),
    findOne: vi.fn(),
    delete: vi.fn().mockResolvedValue({ affected: 1 }),
    upsert: vi.fn().mockResolvedValue(undefined),
    save: vi.fn((data) => Promise.resolve(data)),
    // The history re-sign's one UPDATE: account id, row ids, new values.
    query: vi.fn().mockResolvedValue([]),
  };
  const accountRepo = {
    find: vi.fn().mockResolvedValue([]),
    findOne: vi.fn(),
    create: vi.fn((data: { balance?: number }) => ({ id: "acc-new", ...data })),
    save: vi.fn((data) => Promise.resolve(data)),
    remove: vi.fn().mockResolvedValue({ id: "acc-1" }),
    // A manager stub: the transaction hands back the same doubles, keyed by entity name.
    manager: {
      transaction: (work: (em: unknown) => Promise<unknown>) =>
        work({
          getRepository: (entity: { name: string }): unknown => {
            if (entity.name === "AccountDetail") {
              return accountDetailRepo;
            }
            if (entity.name === "Transaction") {
              return { delete: vi.fn() };
            }
            if (entity.name === "AuditEvent") {
              return { insert: auditInsert };
            }
            return accountRepo;
          },
        }),
    },
  };
  const userProfileRepo = {
    findOne: vi.fn().mockResolvedValue({ userId: "user-123", hasResetFinancialData: false }),
  };
  const bankConnectionRepo = { findOne: vi.fn().mockResolvedValue(null) };
  return { auditInsert, accountRepo, accountDetailRepo, userProfileRepo, bankConnectionRepo };
};
type Mocks = ReturnType<typeof createMocks>;

// 30 Jun 2026 23:30 UTC is 1 Jul 00:30 BST, so the UK month is already July.
const withDate = async (iso: string, run: () => Promise<void>) => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(iso));
  try {
    await run();
  } finally {
    vi.useRealTimers();
  }
};

describe("AccountIntakeService (Deep Module)", () => {
  let service: AccountIntakeService;
  let mockAccountRepo: Mocks["accountRepo"];
  let mockAccountDetailRepo: Mocks["accountDetailRepo"];
  let mockBankConnectionRepo: Mocks["bankConnectionRepo"];
  let mockAuditInsert: Mocks["auditInsert"];

  beforeEach(() => {
    ({
      auditInsert: mockAuditInsert,
      accountRepo: mockAccountRepo,
      accountDetailRepo: mockAccountDetailRepo,
      bankConnectionRepo: mockBankConnectionRepo,
    } = createMocks());

    service = intakeOver(mockAccountRepo, mockAccountDetailRepo, mockBankConnectionRepo);
  });

  describe("stored-balance sign rule (BE-05, audit H6)", () => {
    it("creates a liability negative whatever sign it is sent with, and keeps an asset's sign", async () => {
      const cases: Array<[string, number, number]> = [
        ["Credit Card", 500, -500],
        ["Credit Card", -500, -500],
        ["Mortgage", 200_000, -200_000],
        ["Loan", 1200, -1200],
        ["Student Loan", 42_000, -42_000],
        ["Current", -150, -150],
        ["Saving", 3000, 3000],
      ];
      for (const [type, sent, stored] of cases) {
        mockAccountRepo.create.mockClear();
        await service.createAccount("userA", { name: "A", type, balance: sent });
        expect(mockAccountRepo.create.mock.calls[0]?.[0].balance, type).toBe(stored);
      }
    });

    it("re-signs the balance and positive history when an update makes the account a liability", async () => {
      mockAccountRepo.findOne.mockResolvedValueOnce({
        id: "a1",
        userId: "userA",
        type: "Saving",
        balance: 800,
      });
      const history = [
        { id: 1, accountId: "a1", value: 700 },
        { id: 2, accountId: "a1", value: -5 },
      ];
      mockAccountDetailRepo.find.mockResolvedValueOnce(history);
      await service.updateAccount("userA", "a1", { type: "Credit Card" });
      expect(mockAccountRepo.save.mock.calls[0]?.[0]).toMatchObject({
        type: "Credit Card",
        balance: -800,
      });
      expect(mockAccountDetailRepo.query.mock.calls[0]?.[1]).toEqual(["a1", [1], [-700]]);
      // A history re-sign is not a balance edit: no current-month row is written.
      expect(mockAccountDetailRepo.upsert).not.toHaveBeenCalled();
    });

    it("re-signs the balance and negative history positive when a debt becomes an asset (CH-4)", async () => {
      // A card owing 500 (stored -500) with a past month of -480 changed to Saving: today reads
      // +500 and the past month +480, so History shows no false 1,000 rise.
      mockAccountRepo.findOne.mockResolvedValueOnce({
        id: "a1",
        userId: "userA",
        type: "Credit Card",
        balance: -500,
      });
      const history = [{ id: 1, accountId: "a1", value: -480 }];
      mockAccountDetailRepo.find.mockResolvedValueOnce(history);
      await service.updateAccount("userA", "a1", { type: "Saving" });
      expect(mockAccountRepo.save.mock.calls[0]?.[0]).toMatchObject({
        type: "Saving",
        balance: 500,
      });
      expect(mockAccountDetailRepo.query.mock.calls[0]?.[1]).toEqual(["a1", [1], [480]]);
      expect(mockAccountDetailRepo.upsert).not.toHaveBeenCalled();
    });

    it("keeps a loan overdrawn when it becomes a current account", async () => {
      // Loan at -500 changed to Current Account with no balance sent: an overdrawn current
      // account still owes 500, so today stays -500 and no history row is rewritten.
      mockAccountRepo.findOne.mockResolvedValueOnce({
        id: "a1",
        userId: "userA",
        type: "Loan",
        balance: -500,
      });
      mockAccountDetailRepo.find.mockResolvedValueOnce([{ id: 1, accountId: "a1", value: -320 }]);
      await service.updateAccount("userA", "a1", { type: "Current" });
      expect(mockAccountRepo.save.mock.calls[0]?.[0]).toMatchObject({
        type: "Current",
        balance: -500,
      });
      expect(mockAccountDetailRepo.query).not.toHaveBeenCalled();
    });

    it("re-signs a loan positive when it becomes a saving (a saving cannot be overdrawn)", async () => {
      // Loan at -500, past month -320, changed to Saving: today reads +500, the month +320.
      mockAccountRepo.findOne.mockResolvedValueOnce({
        id: "a1",
        userId: "userA",
        type: "Loan",
        balance: -500,
      });
      mockAccountDetailRepo.find.mockResolvedValueOnce([{ id: 1, accountId: "a1", value: -320 }]);
      await service.updateAccount("userA", "a1", { type: "Saving" });
      expect(mockAccountRepo.save.mock.calls[0]?.[0]).toMatchObject({
        type: "Saving",
        balance: 500,
      });
      expect(mockAccountDetailRepo.query.mock.calls[0]?.[1]).toEqual(["a1", [1], [320]]);
    });

    it("keeps a card balance negative when it becomes a current account (overdrawn)", async () => {
      // Credit Card owing 400 (stored -400) changed to Current: an overdrawn current account,
      // so today stays -400 and no history row is rewritten.
      mockAccountRepo.findOne.mockResolvedValueOnce({
        id: "a1",
        userId: "userA",
        type: "Credit Card",
        balance: -400,
      });
      mockAccountDetailRepo.find.mockResolvedValueOnce([{ id: 1, accountId: "a1", value: -380 }]);
      await service.updateAccount("userA", "a1", { type: "Current" });
      expect(mockAccountRepo.save.mock.calls[0]?.[0]).toMatchObject({
        type: "Current",
        balance: -400,
      });
      expect(mockAccountDetailRepo.query).not.toHaveBeenCalled();
    });
  });

  it("returns [] and never saves for a user with no accounts", async () => {
    mockAccountRepo.find.mockResolvedValueOnce([]);

    const accounts = await service.getAccounts("user-123");

    expect(accounts).toEqual([]);
    expect(mockAccountRepo.save).not.toHaveBeenCalled();
  });

  it("concurrent getAccounts calls insert nothing", async () => {
    const accountRepo = createInMemoryRepository();
    const detailRepo = createInMemoryRepository();
    const profileRepo = createInMemoryRepository();
    const concurrent = intakeOver(accountRepo, detailRepo, mockBankConnectionRepo);

    await Promise.all([
      concurrent.getAccounts("user-123"),
      concurrent.getAccounts("user-123"),
      concurrent.getAccounts("user-123"),
    ]);

    expect(accountRepo.rows).toHaveLength(0);
    expect(accountRepo.save).not.toHaveBeenCalled();
    expect(profileRepo.save).not.toHaveBeenCalled();
  });

  it("retrieves account details scoped to user's accounts", async () => {
    mockAccountRepo.find.mockResolvedValueOnce([{ id: "acc-1" }, { id: "acc-2" }]);
    mockAccountDetailRepo.find.mockResolvedValueOnce([
      { accountId: "acc-1", month: 1, year: 2026, value: 1000 },
      { accountId: "acc-2", month: 1, year: 2026, value: 5000 },
    ]);

    const details = await service.getAccountDetails("user-123");

    expect(details.length).toBe(2);
    expect(mockAccountDetailRepo.find).toHaveBeenCalled();
  });

  it("getAccounts runs two queries: accounts, then their history (audit M24)", async () => {
    mockAccountRepo.find.mockResolvedValue([
      { id: "acc-1", userId: "user-123", name: "Cash", type: "Current", balance: 900 },
    ]);
    mockAccountDetailRepo.find.mockResolvedValue([
      { accountId: "acc-1", year: 2026, month: 1, value: 800 },
      { accountId: "acc-1", year: 2026, month: 2, value: 900 },
    ]);

    const accounts = await service.getAccounts("user-123");

    expect(mockAccountRepo.find).toHaveBeenCalledTimes(1);
    expect(mockAccountDetailRepo.find).toHaveBeenCalledTimes(1);
    expect(accounts[0]?.details).toHaveLength(2);
  });

  it("deletes account and cascades delete to associated account details", async () => {
    mockAccountRepo.findOne.mockResolvedValueOnce({ id: "acc-1", userId: "user-123" });

    const result = await service.deleteAccount("user-123", "acc-1");

    expect(result.success).toBe(true);
    expect(mockAccountDetailRepo.delete).toHaveBeenCalledWith({ accountId: "acc-1" });
    expect(mockAccountRepo.remove).toHaveBeenCalled();
    expect(mockAuditInsert).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "user-123", action: "account.deleted" }),
    );
  });
  describe("student loan plan", () => {
    const loan = { name: "SL", type: "Student Loan", balance: 40_000, currency: "GBP" };

    it("persists a valid plan", async () => {
      await service.createAccount("userA", { ...loan, studentLoanPlan: "PLAN_2" });
      expect(mockAccountRepo.create.mock.calls[0]?.[0]).toMatchObject({
        studentLoanPlan: "PLAN_2",
      });
    });

    it("rejects an unknown plan with a 400 on create and update", async () => {
      await expect(
        // @ts-expect-error -- the plan type lists only the real student loan plans, and this test checks an unknown one is refused
        service.createAccount("userA", { ...loan, studentLoanPlan: "PLAN_9" }),
      ).rejects.toThrow(/studentLoanPlan/);
      mockAccountRepo.findOne.mockResolvedValueOnce({ id: "a1", userId: "userA" });
      await expect(
        // @ts-expect-error -- the plan type lists only the real student loan plans, and this test checks an unknown one is refused
        service.updateAccount("userA", "a1", { studentLoanPlan: "nope" }),
      ).rejects.toThrow(/studentLoanPlan/);
    });

    it("ignores a plan on create for a non-Student-Loan type (stores null)", async () => {
      await service.createAccount("userA", {
        name: "Cash",
        type: "Current",
        balance: 10,
        currency: "GBP",
        studentLoanPlan: "PLAN_2",
      });
      expect(mockAccountRepo.create.mock.calls[0]?.[0]).toMatchObject({ studentLoanPlan: null });
    });

    it("clears the plan when an update changes the type away from Student Loan", async () => {
      const existing = {
        id: "a1",
        userId: "userA",
        type: "Student Loan",
        studentLoanPlan: "PLAN_2",
      };
      mockAccountRepo.findOne.mockResolvedValueOnce(existing);
      await service.updateAccount("userA", "a1", { type: "Loan" });
      expect(mockAccountRepo.save.mock.calls[0]?.[0]).toMatchObject({
        type: "Loan",
        studentLoanPlan: null,
      });
    });

    it("keeps the plan on an update that does not change the type", async () => {
      const existing = {
        id: "a1",
        userId: "userA",
        type: "Student Loan",
        studentLoanPlan: "PLAN_2",
      };
      mockAccountRepo.findOne.mockResolvedValueOnce(existing);
      await service.updateAccount("userA", "a1", { name: "Renamed" });
      expect(mockAccountRepo.save.mock.calls[0]?.[0]).toMatchObject({ studentLoanPlan: "PLAN_2" });
    });
  });

  describe("mortgage term fields", () => {
    const mortgage = { name: "Home", type: "Mortgage", balance: 200_000, currency: "GBP" };

    it("createAccount persists a valid termMonths and fixedRateEndDate", async () => {
      await service.createAccount("userA", {
        ...mortgage,
        termMonths: 300,
        fixedRateEndDate: "2028-02-29",
      });

      expect(mockAccountRepo.create.mock.calls[0]?.[0]).toMatchObject({
        termMonths: 300,
        fixedRateEndDate: "2028-02-29",
      });
    });

    it("accepts the 1 and 600 bounds and explicit nulls, and allows them on any type", async () => {
      await service.createAccount("userA", { ...mortgage, termMonths: 1 });
      await service.createAccount("userA", { ...mortgage, termMonths: 600 });
      await service.createAccount("userA", {
        name: "Cash",
        type: "Saving",
        balance: 1,
        termMonths: null,
        fixedRateEndDate: null,
      });

      expect(mockAccountRepo.create.mock.calls[2]?.[0]).toMatchObject({
        termMonths: null,
        fixedRateEndDate: null,
      });
    });

    it("omits the fields when not supplied so an update leaves them untouched", async () => {
      mockAccountRepo.findOne.mockResolvedValueOnce({ id: "a1", userId: "userA", termMonths: 240 });
      await service.updateAccount("userA", "a1", { balance: 5 });
      expect(mockAccountRepo.save.mock.calls.at(-1)?.[0]).toMatchObject({ termMonths: 240 });
    });

    // The web app's quick balance update (E38 S2) sends a PATCH with the balance alone. Every
    // other saved field must stay exactly as it was: losing one would be a data fault.
    it("a balance-only update leaves every other field of a joint mortgage as saved", async () => {
      const saved = {
        id: "a1",
        userId: "userA",
        name: "Residential mortgage",
        type: "Mortgage",
        accountSubtype: null,
        balance: -186_550,
        currency: "GBP",
        interestRate: 4.5,
        monthlyContribution: 1250,
        termMonths: 240,
        fixedRateEndDate: "2028-02-29",
        repaymentType: "repayment",
        linkedAccountId: "p1",
        // A stored row holds the fields its type does not take as null.
        creditLimit: null,
        promoZeroPercentUntil: null,
        childMoney: false,
        ownership: "joint",
        sharePercent: 50,
      };
      mockAccountRepo.findOne.mockResolvedValueOnce({ ...saved });
      await service.updateAccount("userA", "a1", { balance: 186_000 });
      // Sent as £186,000 owed; a mortgage is stored negative, so -186,000. Nothing else moves.
      expect(mockAccountRepo.save.mock.calls.at(-1)?.[0]).toEqual({ ...saved, balance: -186_000 });
    });

    it("a balance-only update leaves a credit card's limit and 0% date as saved", async () => {
      const saved = {
        id: "a1",
        userId: "userA",
        name: "Card",
        type: "Credit Card",
        accountSubtype: null,
        balance: -640,
        currency: "GBP",
        interestRate: 22.9,
        monthlyContribution: 50,
        creditLimit: 3000,
        promoZeroPercentUntil: "2027-06-30",
        // A stored row holds the fields its type does not take as null.
        termMonths: null,
        fixedRateEndDate: null,
        ratePeriods: null,
        repaymentType: null,
        linkedAccountId: null,
        childMoney: false,
        ownership: "sole",
        sharePercent: null,
      };
      mockAccountRepo.findOne.mockResolvedValueOnce({ ...saved });
      await service.updateAccount("userA", "a1", { balance: 500 });
      // £500 owed is stored as -500.
      expect(mockAccountRepo.save.mock.calls.at(-1)?.[0]).toEqual({ ...saved, balance: -500 });
    });

    it("updateAccount can clear both fields with null", async () => {
      mockAccountRepo.findOne.mockResolvedValueOnce({
        id: "a1",
        userId: "userA",
        termMonths: 240,
        fixedRateEndDate: "2030-01-01",
      });
      await service.updateAccount("userA", "a1", { termMonths: null, fixedRateEndDate: null });
      expect(mockAccountRepo.save.mock.calls.at(-1)?.[0]).toMatchObject({
        termMonths: null,
        fixedRateEndDate: null,
      });
    });

    it.each([
      ...[0, -1, 601, 12.5, "300", Number.NaN].map((value) => ["termMonths", value]),
      ["heldBefore", "no"],
    ])("rejects %s %s", async (field, value) => {
      await expect(
        service.createAccount("userA", { ...mortgage, [String(field)]: value }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(mockAccountRepo.save).not.toHaveBeenCalled();
    });

    it.each(["2028-13-01", "2028-02-30", "01/02/2028", "2028-02-01T00:00:00Z", 20_280_201, ""])(
      "rejects fixedRateEndDate %s",
      async (fixedRateEndDate) => {
        await expect(
          service.createAccount("userA", { ...mortgage, fixedRateEndDate } as never),
        ).rejects.toBeInstanceOf(BadRequestException);
        mockAccountRepo.findOne.mockResolvedValueOnce({ id: "a1", userId: "userA" });
        await expect(
          service.updateAccount("userA", "a1", { fixedRateEndDate } as never),
        ).rejects.toBeInstanceOf(BadRequestException);
        expect(mockAccountRepo.save).not.toHaveBeenCalled();
      },
    );
  });

  const lastCreated = () => mockAccountRepo.create.mock.calls.at(-1)?.[0];
  const afterUpdate = (row: object, change: UpdateAccountDto) => {
    mockAccountRepo.findOne.mockResolvedValueOnce({ id: "a1", userId: "userA", ...row });
    return service.updateAccount("userA", "a1", change);
  };

  describe("a child's money (22 Dec 2026)", () => {
    const saver = { name: "For Sam", type: "Saving" as const, balance: 100, currency: "GBP" };
    const junior = { ...saver, accountSubtype: "junior_isa" as const };

    it("saves the mark on a savings or investment account, off unless sent", async () => {
      await service.createAccount("userA", { ...saver, childMoney: true });
      expect(lastCreated()).toMatchObject({ childMoney: true });
      await service.createAccount("userA", {
        ...saver,
        type: "Investment",
        childMoney: true,
      });
      expect(lastCreated()).toMatchObject({ childMoney: true });
      await service.createAccount("userA", saver);
      expect(lastCreated()).toMatchObject({ childMoney: false });
    });

    it("marks a Junior ISA itself, and refuses one that is not a child's", async () => {
      await service.createAccount("userA", junior);
      expect(lastCreated()).toMatchObject({ accountSubtype: "junior_isa", childMoney: true });
      await expect(
        service.createAccount("userA", { ...junior, childMoney: false }),
      ).rejects.toBeInstanceOf(BadRequestException);
      mockAccountRepo.findOne.mockResolvedValueOnce({
        id: "a1",
        userId: "userA",
        ...junior,
        childMoney: true,
      });
      await expect(
        service.updateAccount("userA", "a1", { childMoney: false }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it.each(["Current", "Pension", "Property", "Credit Card"] as const)(
      "refuses the mark on a %s account",
      async (type) => {
        await expect(
          service.createAccount("userA", { ...saver, type, childMoney: true }),
        ).rejects.toBeInstanceOf(BadRequestException);
      },
    );

    it("refuses a mark that is not true or false", async () => {
      await expect(
        // @ts-expect-error: a body from outside the app can carry any value.
        service.createAccount("userA", { ...saver, childMoney: "true" }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("sets and takes off the mark, and keeps it through other changes", async () => {
      expect(await afterUpdate(saver, { childMoney: true })).toMatchObject({ childMoney: true });
      const marked = { ...saver, childMoney: true };
      expect(await afterUpdate(marked, { childMoney: false })).toMatchObject({ childMoney: false });
      expect(await afterUpdate(marked, { balance: 5 })).toMatchObject({
        childMoney: true,
        balance: 5,
      });
      expect(await afterUpdate(marked, { type: "Investment" })).toMatchObject({ childMoney: true });
    });

    it("comes with a change to Junior ISA and goes with a type that cannot hold it", async () => {
      expect(await afterUpdate(saver, { accountSubtype: "junior_isa" })).toMatchObject({
        childMoney: true,
      });
      expect(await afterUpdate({ ...saver, childMoney: true }, { type: "Current" })).toMatchObject({
        childMoney: false,
      });
    });
  });

  describe("whether the account was held before it was added", () => {
    const saver = { name: "Bonus", type: "Saving", balance: 5000 };

    it("is yes unless the person says the money is new, and can be changed later", async () => {
      await service.createAccount("userA", saver);
      expect(mockAccountRepo.create.mock.calls.at(-1)?.[0]).toMatchObject({ heldBefore: true });
      await service.createAccount("userA", { ...saver, heldBefore: false });
      expect(mockAccountRepo.create.mock.calls.at(-1)?.[0]).toMatchObject({ heldBefore: false });

      const saved = { ...saver, id: "a1", userId: "userA", currency: "GBP", heldBefore: true };
      mockAccountRepo.findOne.mockResolvedValueOnce({ ...saved });
      await service.updateAccount("userA", "a1", { heldBefore: false });
      expect(mockAccountRepo.save.mock.calls.at(-1)?.[0]).toMatchObject({ heldBefore: false });
      mockAccountRepo.findOne.mockResolvedValueOnce({ ...saved });
      await service.updateAccount("userA", "a1", { name: "Renamed" });
      expect(mockAccountRepo.save.mock.calls.at(-1)?.[0]).toMatchObject({ heldBefore: true });
    });

    it("gives a mortgage's property the mortgage's answer", async () => {
      await service.createMortgageWithProperty("userA", {
        mortgage: { name: "Mortgage", balance: 180_000, heldBefore: false },
        property: { balance: 250_000 },
      });
      expect(mockAccountRepo.create.mock.calls.slice(-2).map(([a]) => a)).toMatchObject([
        { type: "Property", heldBefore: false },
        { type: "Mortgage", heldBefore: false },
      ]);
    });
  });

  describe("account writes ignore client-supplied ids and ownership", () => {
    const valid = { name: "Savings", type: "Saving", balance: 100, currency: "GBP" };

    it("createAccount saves with the caller's userId and no id override", async () => {
      const body = { ...valid, id: "other-id", userId: "userB" } as never;

      await service.createAccount("userA", body);

      const created = at(mockAccountRepo.create.mock.calls, 0)[0];
      expect(created).toEqual({
        ...valid,
        childMoney: false,
        heldBefore: true,
        ownership: "sole",
        sharePercent: null,
        userId: "userA",
      });
      expect(created).not.toHaveProperty("id");
      const saved = at(mockAccountRepo.save.mock.calls, 0)[0];
      expect(saved.userId).toBe("userA");
      expect(saved.id).toBe("acc-new");
    });

    it.each(["checking", "current", "", null, 42])(
      "rejects account type %j on create and update, even without the contract",
      async (type) => {
        await expect(
          // @ts-expect-error -- type must be a string, and this test also feeds null and a number to check that every unknown kind is refused
          service.createAccount("userA", { ...valid, type }),
        ).rejects.toBeInstanceOf(BadRequestException);
        mockAccountRepo.findOne.mockResolvedValueOnce({
          id: "a1",
          userId: "userA",
          type: "Saving",
        });
        await expect(
          // @ts-expect-error -- type must be a string, and this test also feeds null and a number to check that every unknown kind is refused
          service.updateAccount("userA", "a1", { type }),
        ).rejects.toBeInstanceOf(BadRequestException);
        expect(mockAccountRepo.save).not.toHaveBeenCalled();
      },
    );

    it("createAccount returns every account key, null where unset", async () => {
      const result = await service.createAccount("userA", valid);
      expect(result).toMatchObject({
        interestRate: null,
        monthlyContribution: null,
        termMonths: null,
        fixedRateEndDate: null,
        studentLoanPlan: null,
        ownership: "sole",
        sharePercent: null,
        connectionId: null,
        externalAccountId: null,
        isCurrent: true,
      });
    });

    it("createAccount defaults the currency to GBP when the body omits it", async () => {
      await service.createAccount("userA", { name: "Cash", type: "Saving", balance: 5 });

      expect(mockAccountRepo.create.mock.calls[0]?.[0]).toMatchObject({ currency: "GBP" });
    });

    it("updateAccount treats null or empty currency as unset and keeps the stored one", async () => {
      for (const currency of [null, ""]) {
        mockAccountRepo.findOne.mockResolvedValueOnce({
          id: "a1",
          userId: "userA",
          currency: "USD",
        });
        await service.updateAccount("userA", "a1", { balance: 9, currency });
        const saved = at(mockAccountRepo.save.mock.calls, -1)[0];
        expect(saved).toMatchObject({ balance: 9, currency: "USD" });
      }
    });

    it("updateAccount looks the account up by id and caller, so another user gets 404", async () => {
      mockAccountRepo.findOne.mockResolvedValueOnce(null);

      await expect(service.updateAccount("userB", "a1", { balance: 1 })).rejects.toThrow(
        NotFoundException,
      );
      expect(mockAccountRepo.findOne).toHaveBeenCalledWith({
        where: { id: "a1", userId: "userB" },
        lock: { mode: "for_no_key_update" },
      });
      expect(mockAccountRepo.save).not.toHaveBeenCalled();
    });

    it("createAccount rejects a connectionId owned by another user", async () => {
      mockBankConnectionRepo.findOne.mockResolvedValue(null);

      await expect(
        service.createAccount("userA", { ...valid, connectionId: "conn-of-userB" }),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(mockBankConnectionRepo.findOne).toHaveBeenCalledWith({
        where: { id: "conn-of-userB", userId: "userA" },
      });
      expect(mockAccountRepo.save).not.toHaveBeenCalled();
    });

    it("createAccount accepts a connectionId owned by the caller", async () => {
      mockBankConnectionRepo.findOne.mockResolvedValue({ id: "conn-1", userId: "userA" });

      await service.createAccount("userA", { ...valid, connectionId: "conn-1" });

      expect(mockAccountRepo.save.mock.calls[0]?.[0].connectionId).toBe("conn-1");
    });

    it("updateAccount leaves id, userId and connectionId unchanged but applies balance", async () => {
      const existing = {
        id: "own-id",
        userId: "userA",
        connectionId: "conn-1",
        name: "Savings",
        balance: 100,
      };
      mockAccountRepo.findOne.mockResolvedValue(existing);

      const result = await service.updateAccount("userA", "own-id", {
        userId: "userB",
        id: "x",
        connectionId: "conn-of-userB",
        balance: 5,
      } as never);

      expect(mockAccountRepo.findOne).toHaveBeenCalledWith({
        where: { id: "own-id", userId: "userA" },
      });
      expect(result.id).toBe("own-id");
      expect(result.userId).toBe("userA");
      expect(result.connectionId).toBe("conn-1");
      expect(result.balance).toBe(5);
    });
  });

  describe("balance history (E23 D22, D23)", () => {
    const A = "6f1c6a4e-5b0e-4a63-9d0a-3f2f2a9d1c11";
    const B = "6f1c6a4e-5b0e-4a63-9d0a-3f2f2a9d1c22";
    const FOREIGN = "6f1c6a4e-5b0e-4a63-9d0a-3f2f2a9d1c33";

    const build = () => {
      const accounts = createInMemoryRepository([
        { id: A, userId: "userA", name: "Current", balance: 100 },
        { id: B, userId: "userA", name: "Saver", balance: 200 },
        { id: FOREIGN, userId: "userB", name: "Theirs", balance: 999 },
      ]);
      const details = createInMemoryRepository();
      const svc = intakeOver(accounts, details, mockBankConnectionRepo);
      return { svc, accounts, details };
    };

    it("updateAccount upserts the current month's history row when the balance changes", async () => {
      await withDate("2026-03-15T12:00:00Z", async () => {
        const { svc, details } = build();
        await svc.updateAccount("userA", A, { balance: 150 });
        await svc.updateAccount("userA", A, { balance: 175 });
        expect(details.rows).toEqual([
          expect.objectContaining({ accountId: A, year: 2026, month: 3, value: 175 }),
        ]);
      });
    });

    it("updateAccount writes no history when the balance is not part of the update", async () => {
      const { svc, details } = build();
      await svc.updateAccount("userA", A, { name: "Renamed" });
      expect(details.rows).toHaveLength(0);
    });

    it("uses the UK calendar month, not the UTC one", async () => {
      await withDate("2026-06-30T23:30:00Z", async () => {
        const { svc, details } = build();
        await svc.updateAccount("userA", A, { balance: 1 });
        expect(details.rows[0]).toMatchObject({ year: 2026, month: 7 });
      });
    });

    it.each([
      ["string", "5"],
      ["null", null],
      ["NaN", Number.NaN],
      ["Infinity", Number.POSITIVE_INFINITY],
      ["huge", 1e10],
    ])("updateAccount rejects a %s balance with 400 and writes nothing", async (_l, balance) => {
      const { svc, accounts, details } = build();
      await expect(svc.updateAccount("userA", A, { balance } as never)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(accounts.save).not.toHaveBeenCalled();
      expect(details.rows).toHaveLength(0);
    });

    it("refuses to run non-transactionally in production", async () => {
      const prev = process.env.NODE_ENV;
      process.env.NODE_ENV = "production";
      try {
        const { svc } = build();
        await expect(svc.updateAccount("userA", A, { balance: 1 })).rejects.toThrow(/manager/);
      } finally {
        process.env.NODE_ENV = prev;
      }
    });
  });

  const legacyJointIsa = () => {
    const accounts = createInMemoryRepository([
      {
        id: "a1",
        userId: "userA",
        name: "Cash ISA",
        type: "Saving",
        balance: 5000,
        ownership: "joint",
        sharePercent: 50,
      },
    ]);
    const svc = intakeOver(accounts, createInMemoryRepository(), mockBankConnectionRepo);
    return { accounts, svc };
  };

  const jointSaver = () => {
    const accounts = createInMemoryRepository([
      {
        id: "a1",
        userId: "userA",
        name: "Saver",
        type: "Saving",
        balance: 5000,
        ownership: "joint",
        sharePercent: 60,
      },
    ]);
    const svc = intakeOver(accounts, createInMemoryRepository(), mockBankConnectionRepo);
    return { accounts, svc };
  };

  describe("E34 Slice 2: joint ownership and sharePercent", () => {
    it("creates a joint mortgage with default 50% share when sharePercent is omitted", async () => {
      const saved = await service.createAccount("userA", {
        name: "Joint Mortgage",
        type: "Mortgage",
        balance: -280_000,
        ownership: "joint",
      });
      expect(saved.ownership).toBe("joint");
      expect(saved.sharePercent).toBe(50);
    });

    it("creates a joint savings account with custom sharePercent", async () => {
      const saved = await service.createAccount("userA", {
        name: "House Deposit",
        type: "Saving",
        balance: 20_000,
        ownership: "joint",
        sharePercent: 60,
      });
      expect(saved.ownership).toBe("joint");
      expect(saved.sharePercent).toBe(60);
    });

    it.each([
      { name: "Workplace Pension", type: "Pension" },
      { name: "Cash ISA", type: "Saving" },
      { name: "Stocks & Shares ISA", type: "Investment" },
      { name: "Moneybox LISA", type: "Saving" },
    ])("rejects ownership='joint' on individual-only account %j", async ({ name, type }) => {
      await expect(
        service.createAccount("userA", {
          name,
          type,
          balance: 10_000,
          ownership: "joint",
          sharePercent: 50,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(mockAccountRepo.save).not.toHaveBeenCalled();
    });

    it.each([0, -5, 100, 101, 50.5, "50"])(
      "rejects invalid sharePercent %j",
      async (sharePercent) => {
        await expect(
          service.createAccount("userA", {
            name: "Joint Savings",
            type: "Saving",
            balance: 5000,
            ownership: "joint",
            sharePercent: sharePercent as never,
          }),
        ).rejects.toBeInstanceOf(BadRequestException);
      },
    );

    it("clears sharePercent when ownership is updated from joint to sole", async () => {
      const accounts = createInMemoryRepository([
        {
          id: "a1",
          userId: "userA",
          name: "Joint Saver",
          type: "Saving",
          balance: 5000,
          ownership: "joint",
          sharePercent: 60,
        },
      ]);
      const svc = intakeOver(accounts, createInMemoryRepository(), mockBankConnectionRepo);
      const updated = await svc.updateAccount("userA", "a1", { ownership: "sole" });
      expect(updated.ownership).toBe("sole");
      expect(updated.sharePercent).toBeNull();
    });

    it.each([
      { name: "Renamed saver" },
      { balance: 6000 },
      { type: "Current" },
      { name: "Lisa joint saver" },
      { interestRate: 4.1 },
    ])("a PATCH that omits ownership keeps it and the share as saved: %j", async (body) => {
      const { svc } = jointSaver();
      const updated = await svc.updateAccount("userA", "a1", body);
      expect(updated.ownership).toBe("joint");
      expect(updated.sharePercent).toBe(60);
    });

    it.each([
      { name: "Cash ISA" },
      { type: "Pension" },
      { name: "Moneybox LISA", sharePercent: 50 },
    ])(
      "refuses, with a 400 and no write, a change that makes a joint account an ISA or pension without saying sole: %j",
      async (body) => {
        const { accounts, svc } = jointSaver();
        await expect(svc.updateAccount("userA", "a1", body)).rejects.toBeInstanceOf(
          BadRequestException,
        );
        const stored = await accounts.findOne({ where: { id: "a1", userId: "userA" } });
        expect(stored).toMatchObject({ name: "Saver", type: "Saving", ownership: "joint" });
      },
    );

    it.each([{ balance: 6000 }, { interestRate: 4.1 }, { name: "Cash ISA" }])(
      "accepts an unrelated edit to a stored legacy joint ISA: %j",
      async (body) => {
        const { svc } = legacyJointIsa();
        const updated = await svc.updateAccount("userA", "a1", body);
        // Stored as the engine already counts it: an ISA is the holder's alone.
        expect(updated.ownership).toBe("sole");
        expect(updated.sharePercent).toBeNull();
      },
    );

    it.each([{ name: "Lifetime ISA" }, { type: "Investment" }, { ownership: "joint" as const }])(
      "refuses a rename, type change or joint ownership on a stored legacy joint ISA: %j",
      async (body) => {
        const { accounts, svc } = legacyJointIsa();
        await expect(svc.updateAccount("userA", "a1", body)).rejects.toBeInstanceOf(
          BadRequestException,
        );
        const stored = await accounts.findOne({ where: { id: "a1", userId: "userA" } });
        expect(stored).toMatchObject({ name: "Cash ISA", type: "Saving", ownership: "joint" });
      },
    );

    it("makes a joint account an ISA when the PATCH also says sole", async () => {
      const { svc } = jointSaver();
      const updated = await svc.updateAccount("userA", "a1", {
        name: "Cash ISA",
        ownership: "sole",
      });
      expect(updated.ownership).toBe("sole");
      expect(updated.sharePercent).toBeNull();
    });
  });

  const overOne = (row: Record<string, unknown>) =>
    intakeOver(
      createInMemoryRepository([{ id: "a1", userId: "userA", balance: 0, ...row }]),
      createInMemoryRepository(),
      mockBankConnectionRepo,
    );

  describe("subtype, credit limit and 0% date (UX Batch D)", () => {
    it("saves a subtype on the type it belongs to, and saves none when none is sent", async () => {
      const chosen = await service.createAccount("userA", {
        name: "Oak Street",
        type: "Mortgage",
        balance: -150_000,
        accountSubtype: "btl_mortgage",
      });
      expect(chosen.accountSubtype).toBe("btl_mortgage");
      // Never inferred: "Cash ISA" in the name does not become a cash_isa subtype.
      const unset = await service.createAccount("userA", {
        name: "Cash ISA",
        type: "Saving",
        balance: 1000,
      });
      expect(unset.accountSubtype).toBeNull();
    });

    it.each([
      { type: "Current", accountSubtype: "easy_access" },
      { type: "Saving", accountSubtype: "btl_mortgage" },
      { type: "Investment", accountSubtype: "cash_isa" },
      { type: "Mortgage", accountSubtype: "stocks_and_shares_isa" },
      { type: "Credit Card", accountSubtype: "residential_mortgage" },
    ])("refuses subtype $accountSubtype on a $type account with 400", async (body) => {
      await expect(
        service.createAccount("userA", { name: "X", balance: 0, ...body }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(mockAccountRepo.save).not.toHaveBeenCalled();
    });

    it("refuses an unknown subtype with 400", async () => {
      await expect(
        service.createAccount("userA", {
          name: "X",
          type: "Saving",
          balance: 0,
          accountSubtype: "holiday_pot",
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("saves a credit limit and 0% date on a Credit Card, even at a £0 balance", async () => {
      const saved = await service.createAccount("userA", {
        name: "Card",
        type: "Credit Card",
        balance: 0,
        creditLimit: 5000,
        promoZeroPercentUntil: "2027-06-30",
      });
      expect(saved.creditLimit).toBe(5000);
      expect(saved.promoZeroPercentUntil).toBe("2027-06-30");
    });

    it("refuses the Overdraft type with a 400 naming the ten types, on create and edit", async () => {
      // Saved Overdraft accounts became current accounts (OverdraftToCurrent1796930000000).
      const message =
        "type must be one of Current, Saving, Mortgage, Loan, Credit Card, Owed, Investment, Pension, Property, Student Loan";
      await expect(
        service.createAccount("userA", { name: "OD", type: "Overdraft", balance: -300 }),
      ).rejects.toThrow(new BadRequestException(message));
      expect(mockAccountRepo.save).not.toHaveBeenCalled();
      mockAccountRepo.findOne.mockResolvedValueOnce({
        id: "a1",
        userId: "userA",
        type: "Current",
        balance: -300,
      });
      await expect(service.updateAccount("userA", "a1", { type: "Overdraft" })).rejects.toThrow(
        new BadRequestException(message),
      );
    });

    it("saves an arranged overdraft limit and rate on a current account, overdrawn", async () => {
      const saved = await service.createAccount("userA", {
        name: "Bank",
        type: "Current",
        balance: -120.5,
        creditLimit: 500,
        interestRate: 39.9,
      });
      // A current account keeps its sign: -120.50 stays -120.50.
      expect(saved.balance).toBe(-120.5);
      expect(saved.creditLimit).toBe(500);
      expect(saved.interestRate).toBe(39.9);
    });

    it.each([
      { type: "Loan", creditLimit: 5000 },
      { type: "Saving", promoZeroPercentUntil: "2027-06-30" },
      { type: "Mortgage", creditLimit: 0 },
      { type: "Current", promoZeroPercentUntil: "2027-06-30" },
      { type: "Saving", creditLimit: 500 },
    ])("refuses a credit field on a $type account with 400", async (body) => {
      await expect(
        service.createAccount("userA", { name: "X", balance: 0, ...body }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(mockAccountRepo.save).not.toHaveBeenCalled();
    });

    it.each([
      { creditLimit: 9_999_999_999.999 },
      { creditLimit: -1 },
      { promoZeroPercentUntil: "0000-01-01" },
      { promoZeroPercentUntil: "2027-02-30" },
    ])("refuses an out-of-range credit field %o with 400", async (body) => {
      await expect(
        service.createAccount("userA", { name: "Card", type: "Credit Card", balance: 0, ...body }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(mockAccountRepo.save).not.toHaveBeenCalled();
    });

    it("rounds a credit limit to pence", async () => {
      const saved = await service.createAccount("userA", {
        name: "Card",
        type: "Credit Card",
        balance: 0,
        creditLimit: 1234.567,
      });
      expect(saved.creditLimit).toBe(1234.57);
    });

    it("accepts null (not set) for every new field on any type", async () => {
      const saved = await service.createAccount("userA", {
        name: "Loan",
        type: "Loan",
        balance: -2000,
        accountSubtype: null,
        creditLimit: null,
        promoZeroPercentUntil: null,
      });
      expect(saved.accountSubtype).toBeNull();
      expect(saved.creditLimit).toBeNull();
      expect(saved.promoZeroPercentUntil).toBeNull();
    });

    it("checks an update against the saved type when the type is not sent", async () => {
      const svc = overOne({ name: "Loan", type: "Loan", balance: -2000 });
      await expect(svc.updateAccount("userA", "a1", { creditLimit: 1000 })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      const card = overOne({ name: "Card", type: "Credit Card", balance: -100 });
      const updated = await card.updateAccount("userA", "a1", { creditLimit: 1000 });
      expect(updated.creditLimit).toBe(1000);
    });

    it("clears a saved subtype, limit and 0% date the new type does not take", async () => {
      const svc = overOne({
        name: "Card",
        type: "Credit Card",
        balance: -100,
        creditLimit: 3000,
        promoZeroPercentUntil: "2027-01-31",
      });
      const loan = await svc.updateAccount("userA", "a1", { type: "Loan" });
      expect(loan.creditLimit).toBeNull();
      expect(loan.promoZeroPercentUntil).toBeNull();

      const btl = overOne({
        name: "Oak Street",
        type: "Mortgage",
        balance: -150_000,
        accountSubtype: "btl_mortgage",
      });
      const property = await btl.updateAccount("userA", "a1", { type: "Loan" });
      expect(property.accountSubtype).toBeNull();
    });

    it("keeps a converted Overdraft's 0% date through an edit that leaves the type", async () => {
      // A Current account converted from an Overdraft (OverdraftToCurrent1796930000000) keeps its
      // 0% date: a name-only edit, or a balance edit, leaves the limit and the date stored.
      const converted = {
        name: "Bank overdraft",
        type: "Current",
        balance: -300,
        creditLimit: 1000,
        promoZeroPercentUntil: "2027-01-31",
      };
      const renamed = await overOne(converted).updateAccount("userA", "a1", { name: "Bank" });
      expect(renamed.creditLimit).toBe(1000);
      expect(renamed.promoZeroPercentUntil).toBe("2027-01-31");
      const rebalanced = await overOne(converted).updateAccount("userA", "a1", { balance: -250 });
      expect(rebalanced.promoZeroPercentUntil).toBe("2027-01-31");

      // The user clearing it themselves clears it; a new date is still refused on a Current.
      const cleared = await overOne(converted).updateAccount("userA", "a1", {
        promoZeroPercentUntil: null,
      });
      expect(cleared.promoZeroPercentUntil).toBeNull();
      await expect(
        overOne(converted).updateAccount("userA", "a1", { promoZeroPercentUntil: "2028-01-31" }),
      ).rejects.toBeInstanceOf(BadRequestException);

      // Changing the type clears it, as for any type that does not take one.
      const saving = await overOne(converted).updateAccount("userA", "a1", { type: "Saving" });
      expect(saving.promoZeroPercentUntil).toBeNull();
    });

    it("judges joint on the subtype left after a type change clears a stale one", async () => {
      const svc = overOne({
        name: "Family pot",
        type: "Saving",
        balance: 5000,
        accountSubtype: "easy_access",
        ownership: "joint",
        sharePercent: 50,
      });
      // easy_access does not apply to Investment, so it is cleared and the name decides: an ISA.
      await expect(
        svc.updateAccount("userA", "a1", { type: "Investment", name: "Family ISA" }),
      ).rejects.toBeInstanceOf(BadRequestException);
      const sole = await svc.updateAccount("userA", "a1", {
        type: "Investment",
        name: "Family ISA",
        ownership: "sole",
      });
      expect(sole.accountSubtype).toBeNull();
      expect(sole.ownership).toBe("sole");
    });

    it("refuses joint on an ISA subtype, whatever the name says", async () => {
      await expect(
        service.createAccount("userA", {
          name: "Rainy day pot",
          type: "Saving",
          balance: 1000,
          accountSubtype: "cash_isa",
          ownership: "joint",
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      const joint = await service.createAccount("userA", {
        name: "Old ISA transfer pot",
        type: "Saving",
        balance: 1000,
        accountSubtype: "easy_access",
        ownership: "joint",
      });
      expect(joint.ownership).toBe("joint");
    });
  });
});

describe("system audit slice 4: a mortgage linked to its property", () => {
  const connections = { findOne: vi.fn().mockResolvedValue(null) };
  const HOME = "6f1c6a4e-5b0e-4a63-9d0a-00000000a001";
  const MORT = "6f1c6a4e-5b0e-4a63-9d0a-00000000a002";
  const THEIRS = "6f1c6a4e-5b0e-4a63-9d0a-00000000a003";
  const home = (extra: Record<string, unknown> = {}) => ({
    id: HOME,
    userId: "userA",
    name: "Home",
    type: "Property",
    accountSubtype: "home",
    balance: 400_000,
    ownership: "sole",
    sharePercent: null,
    ...extra,
  });
  const mortgage = (extra: Record<string, unknown> = {}) => ({
    id: MORT,
    userId: "userA",
    name: "Mortgage",
    type: "Mortgage",
    accountSubtype: "residential_mortgage",
    balance: -280_000,
    ownership: "sole",
    sharePercent: null,
    ...extra,
  });
  const setup = (rows: Array<Record<string, unknown>>) => {
    const accounts = createInMemoryRepository(rows);
    const details = createInMemoryRepository();
    const svc = intakeOver(accounts, details, connections);
    const row = async (id: string) =>
      (await accounts.findOne({ where: { id } })) as unknown as Account;
    return { svc, row, accounts, details };
  };

  it("leaves the property's share alone when the mortgage's share changes (decision 14 B)", async () => {
    // Before slice 4 the home took the mortgage's 60% (propertyFollowsMortgage).
    const { svc, row } = setup([home(), mortgage({ linkedAccountId: HOME })]);
    await svc.updateAccount("userA", MORT, { ownership: "joint", sharePercent: 60 });
    expect((await row(MORT)).sharePercent).toBe(60);
    expect((await row(HOME)).ownership).toBe("sole");
    expect((await row(HOME)).sharePercent).toBeNull();
  });

  it("leaves the mortgage's share alone when the property's share changes", async () => {
    const { svc, row } = setup([
      home({ ownership: "joint", sharePercent: 40 }),
      mortgage({ linkedAccountId: HOME, ownership: "joint", sharePercent: 40 }),
    ]);
    await svc.updateAccount("userA", HOME, { sharePercent: 50 });
    expect((await row(HOME)).sharePercent).toBe(50);
    expect((await row(MORT)).sharePercent).toBe(40);
  });

  it("links a mortgage to one of the caller's properties, and stores the repayment type", async () => {
    const { svc, row } = setup([home(), mortgage()]);
    const saved = await svc.updateAccount("userA", MORT, {
      linkedAccountId: HOME,
      repaymentType: "interest-only",
    });
    expect(saved).toMatchObject({ linkedAccountId: HOME, repaymentType: "interest-only" });
    expect((await row(MORT)).linkedAccountId).toBe(HOME);
  });

  it("refuses a link to another user's property, to a non-property and to itself", async () => {
    const { svc, row } = setup([home(), home({ id: THEIRS, userId: "userB" }), mortgage()]);
    for (const target of [THEIRS, MORT]) {
      await expect(
        svc.updateAccount("userA", MORT, { linkedAccountId: target }),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
    expect((await row(MORT)).linkedAccountId ?? null).toBeNull();
  });

  it("refuses a link or repayment type on any account but a mortgage", async () => {
    const { svc } = setup([home()]);
    await expect(
      svc.createAccount("userA", {
        name: "Saver",
        type: "Saving",
        balance: 1,
        linkedAccountId: HOME,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      svc.updateAccount("userA", HOME, { repaymentType: "repayment" }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("clears the link and repayment type when a mortgage becomes another type", async () => {
    const { svc, row } = setup([
      home(),
      mortgage({ linkedAccountId: HOME, repaymentType: "repayment" }),
    ]);
    await svc.updateAccount("userA", MORT, { type: "Loan" });
    expect((await row(MORT)).linkedAccountId).toBeNull();
    expect((await row(MORT)).repaymentType).toBeNull();
  });

  describe("rate periods (owner, 20 Dec 2026: mortgage rate start and end dates)", () => {
    const later = { startDate: "2026-10-01", endDate: "2028-09-30", ratePct: 4.49 };
    const earlier = { startDate: "2024-05-01", endDate: "2026-09-30", ratePct: 2.19 };

    it("stores a mortgage's periods earliest first, returns them, and leaves them on other edits", async () => {
      const { svc, row } = setup([mortgage()]);
      const saved = await svc.updateAccount("userA", MORT, { ratePeriods: [later, earlier] });
      expect(saved.ratePeriods).toEqual([earlier, later]);
      expect((await row(MORT)).ratePeriods).toEqual([earlier, later]);
      await svc.updateAccount("userA", MORT, { interestRate: 5 });
      expect((await row(MORT)).ratePeriods).toEqual([earlier, later]);
    });

    it("clears them with an empty list or null, stored as null", async () => {
      for (const clear of [[], null]) {
        const { svc, row } = setup([mortgage({ ratePeriods: [earlier] })]);
        await svc.updateAccount("userA", MORT, { ratePeriods: clear });
        expect((await row(MORT)).ratePeriods).toBeNull();
      }
    });

    it("refuses periods that share a day, run backwards or hold an impossible date", async () => {
      const { svc, row } = setup([mortgage()]);
      for (const ratePeriods of [
        [earlier, { ...later, startDate: "2026-09-30" }],
        [{ ...earlier, startDate: "2026-10-01" }],
        [{ ...earlier, endDate: "2026-02-30" }],
        [{ ...earlier, ratePct: 101 }],
      ]) {
        await expect(svc.updateAccount("userA", MORT, { ratePeriods })).rejects.toBeInstanceOf(
          BadRequestException,
        );
      }
      expect((await row(MORT)).ratePeriods ?? null).toBeNull();
    });

    it("refuses periods on any account but a mortgage, and clears them when a mortgage is retyped", async () => {
      const { svc, row } = setup([home(), mortgage({ ratePeriods: [earlier] })]);
      await expect(
        svc.updateAccount("userA", HOME, { ratePeriods: [earlier] }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await svc.updateAccount("userA", MORT, { type: "Loan" });
      expect((await row(MORT)).ratePeriods).toBeNull();
    });
  });

  it("unlinks the mortgage when its property becomes another type", async () => {
    const { svc, row } = setup([home(), mortgage({ linkedAccountId: HOME })]);
    await svc.updateAccount("userA", HOME, { type: "Investment" });
    expect((await row(MORT)).linkedAccountId).toBeNull();
  });

  it("creates the mortgage and its property together, linked, the property at the mortgage's share", async () => {
    const { svc, details } = setup([]);
    const { mortgage: m, property: p } = await svc.createMortgageWithProperty("userA", {
      mortgage: {
        name: "Mortgage",
        accountSubtype: "residential_mortgage",
        balance: 186_000,
        ownership: "joint",
        sharePercent: 40,
        repaymentType: "repayment",
      },
      property: { balance: 310_000 },
    });
    expect(m).toMatchObject({
      type: "Mortgage",
      balance: -186_000,
      linkedAccountId: p.id,
      repaymentType: "repayment",
      ownership: "joint",
      sharePercent: 40,
    });
    expect(p).toMatchObject({
      type: "Property",
      accountSubtype: "home",
      name: "Home (your estimate)",
      balance: 310_000,
      ownership: "joint",
      sharePercent: 40,
    });
    // Each new account has its first history row (decision 8 A).
    expect(details.rows.map((r) => r.value).sort()).toEqual([-186_000, 310_000].sort());
  });

  it("gives a buy-to-let mortgage's property the rental kind, and lets the property hold its own share", async () => {
    const { svc } = setup([]);
    const { property: p } = await svc.createMortgageWithProperty("userA", {
      mortgage: {
        name: "BTL mortgage",
        accountSubtype: "btl_mortgage",
        balance: 150_000,
        ownership: "joint",
        sharePercent: 50,
      },
      property: { balance: 235_000, ownership: "sole" },
    });
    expect(p).toMatchObject({
      accountSubtype: "rental",
      name: "Buy-to-let property",
      ownership: "sole",
      sharePercent: null,
    });
  });

  it("refuses a property value of 0 or less, and writes nothing", async () => {
    const { svc, accounts } = setup([]);
    for (const balance of [0, -1]) {
      await expect(
        svc.createMortgageWithProperty("userA", {
          mortgage: { name: "Mortgage", balance: 1 },
          property: { balance },
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(accounts.rows).toHaveLength(0);
  });
});

/** A seeded row, loose as the in-memory repository holds it. */
type SeedRow = NonNullable<Parameters<typeof createInMemoryRepository>[0]>[number];
const byNumber = (a: unknown, b: unknown): number => Number(a) - Number(b);

describe("the combined home form: POST /accounts/home-pair (two rows, one form)", () => {
  const connections = { findOne: vi.fn().mockResolvedValue(null) };
  const HOME = "6f1c6a4e-5b0e-4a63-9d0a-00000000b001";
  const MORT = "6f1c6a4e-5b0e-4a63-9d0a-00000000b002";
  const THEIRS = "6f1c6a4e-5b0e-4a63-9d0a-00000000b003";
  const home = (extra: SeedRow = {}) => ({
    id: HOME,
    userId: "userA",
    name: "Home",
    type: "Property",
    accountSubtype: "home",
    balance: 400_000,
    ownership: "sole",
    sharePercent: null,
    ...extra,
  });
  const mortgage = (extra: SeedRow = {}) => ({
    id: MORT,
    userId: "userA",
    name: "Nationwide",
    type: "Mortgage",
    accountSubtype: "residential_mortgage",
    balance: -280_000,
    ownership: "sole",
    sharePercent: null,
    ...extra,
  });
  const setup = (rows: Array<SeedRow>) => {
    const accounts = createInMemoryRepository(rows);
    const details = createInMemoryRepository();
    const svc = intakeOver(accounts, details, connections);
    const row = async (id: string): Promise<SeedRow> =>
      (await accounts.findOne({ where: { id } })) ?? {};
    return { svc, row, accounts, details };
  };

  it("updates both rows of a linked pair, the mortgage stored as minus the amount owed", async () => {
    const { svc, row, details } = setup([home(), mortgage({ linkedAccountId: HOME })]);
    const { property, mortgage: m } = await svc.saveHomePair("userA", {
      property: { accountId: HOME, fields: { balance: 410_000 } },
      mortgage: { accountId: MORT, fields: { balance: 275_500, interestRate: 4.1 } },
    });
    expect(property).toMatchObject({ id: HOME, balance: 410_000 });
    // Owed 275,500 is stored as -275,500.
    expect(m).toMatchObject({
      id: MORT,
      balance: -275_500,
      interestRate: 4.1,
      linkedAccountId: HOME,
    });
    expect((await row(HOME)).balance).toBe(410_000);
    expect((await row(MORT)).balance).toBe(-275_500);
    // Each changed balance records this month's history row, as a single edit does.
    expect(details.rows.map((r) => r.value).sort(byNumber)).toEqual([-275_500, 410_000]);
  });

  it("adds a mortgage to a saved home and links it, at the home's ownership when sent", async () => {
    const { svc, row, accounts } = setup([home({ ownership: "joint", sharePercent: 50 })]);
    const { mortgage: m } = await svc.saveHomePair("userA", {
      property: { accountId: HOME, fields: {} },
      mortgage: {
        fields: {
          name: "Mortgage",
          accountSubtype: "residential_mortgage",
          balance: 120_000,
          ownership: "joint",
          sharePercent: 50,
        },
      },
    });
    expect(m).toMatchObject({
      type: "Mortgage",
      balance: -120_000,
      linkedAccountId: HOME,
      sharePercent: 50,
    });
    expect(accounts.rows).toHaveLength(2);
    // The home is untouched (decision 14 B: nothing copies one side's share to the other).
    expect((await row(HOME)).sharePercent).toBe(50);
  });

  it("adds a property to a lone mortgage and links them", async () => {
    const { svc, row } = setup([mortgage()]);
    const { property } = await svc.saveHomePair("userA", {
      property: { fields: { name: "Home", accountSubtype: "home", balance: 300_000 } },
      mortgage: { accountId: MORT, fields: {} },
    });
    expect(property).toMatchObject({ type: "Property", balance: 300_000 });
    expect((await row(MORT)).linkedAccountId).toBe(property?.id);
  });

  it("links an unlinked pair with no field changed, and keeps each side's share", async () => {
    const { svc, row } = setup([
      home({ ownership: "joint", sharePercent: 40 }),
      mortgage({ ownership: "joint", sharePercent: 60 }),
    ]);
    await svc.saveHomePair("userA", {
      property: { accountId: HOME, fields: {} },
      mortgage: { accountId: MORT, fields: {} },
    });
    expect((await row(MORT)).linkedAccountId).toBe(HOME);
    expect((await row(HOME)).sharePercent).toBe(40);
    expect((await row(MORT)).sharePercent).toBe(60);
  });

  it("takes neither a type nor a link from a side's fields", async () => {
    const { svc, row } = setup([home(), mortgage()]);
    // Sent past the contract, which refuses both: the service still ignores them.
    const smuggled: UpdateAccountDto = { type: "Loan", linkedAccountId: THEIRS, name: "Barclays" };
    await svc.saveHomePair("userA", {
      mortgage: {
        accountId: MORT,
        fields: smuggled,
      },
    });
    expect(await row(MORT)).toMatchObject({ type: "Mortgage", name: "Barclays" });
    expect((await row(MORT)).linkedAccountId ?? null).toBeNull();
  });

  it("refuses another user's row, or a row of the wrong type, and writes nothing on either side", async () => {
    const { svc, row } = setup([
      home(),
      mortgage({ linkedAccountId: HOME }),
      mortgage({ id: THEIRS, userId: "userB" }),
    ]);
    await expect(
      svc.saveHomePair("userA", {
        property: { accountId: HOME, fields: { balance: 1 } },
        mortgage: { accountId: THEIRS, fields: { balance: 2 } },
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      svc.saveHomePair("userA", {
        property: { accountId: MORT, fields: { balance: 1 } },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect((await row(HOME)).balance).toBe(400_000);
    expect((await row(MORT)).balance).toBe(-280_000);
  });

  it("refuses an empty request and a new row with no name", async () => {
    const { svc, accounts } = setup([]);
    await expect(svc.saveHomePair("userA", {})).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      svc.saveHomePair("userA", { property: { fields: { balance: 1 } } }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(accounts.rows).toHaveLength(0);
  });

  const SECOND = "6f1c6a4e-5b0e-4a63-9d0a-00000000b004";

  it("gives the property's other mortgages the new kind in the same save", async () => {
    const { svc, row } = setup([
      home(),
      mortgage({ linkedAccountId: HOME }),
      mortgage({ id: SECOND, name: "Barclays", linkedAccountId: HOME }),
    ]);
    const saved = await svc.saveHomePair("userA", {
      property: { accountId: HOME, fields: { accountSubtype: "rental" } },
      mortgage: { accountId: MORT, fields: { accountSubtype: "btl_mortgage" } },
      otherMortgages: [{ accountId: SECOND, fields: { accountSubtype: "btl_mortgage" } }],
    });
    expect(saved.otherMortgages).toEqual([
      expect.objectContaining({ id: SECOND, accountSubtype: "btl_mortgage" }),
    ]);
    expect((await row(HOME)).accountSubtype).toBe("rental");
    expect((await row(MORT)).accountSubtype).toBe("btl_mortgage");
    expect((await row(SECOND)).accountSubtype).toBe("btl_mortgage");
    expect((await row(SECOND)).linkedAccountId).toBe(HOME);
  });

  it("refuses another mortgage that is not on the property, and writes nothing", async () => {
    const { svc, row } = setup([
      home(),
      mortgage({ linkedAccountId: HOME }),
      mortgage({ id: SECOND, name: "Barclays", linkedAccountId: null }),
      mortgage({ id: THEIRS, userId: "userB", linkedAccountId: HOME }),
    ]);
    for (const id of [SECOND, THEIRS, HOME]) {
      await expect(
        svc.saveHomePair("userA", {
          property: { accountId: HOME, fields: { accountSubtype: "rental" } },
          otherMortgages: [{ accountId: id, fields: { accountSubtype: "btl_mortgage" } }],
        }),
      ).rejects.toBeDefined();
    }
    await expect(
      svc.saveHomePair("userA", {
        mortgage: { accountId: MORT, fields: { accountSubtype: "btl_mortgage" } },
        otherMortgages: [{ accountId: SECOND, fields: { accountSubtype: "btl_mortgage" } }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect((await row(HOME)).accountSubtype).toBe("home");
    expect((await row(SECOND)).accountSubtype).toBe("residential_mortgage");
  });
});

describe("the combined home form: POST /accounts/home-pair/delete", () => {
  const HOME = "6f1c6a4e-5b0e-4a63-9d0a-00000000c001";
  const MORT = "6f1c6a4e-5b0e-4a63-9d0a-00000000c002";
  const SECOND = "6f1c6a4e-5b0e-4a63-9d0a-00000000c003";
  const rows = (): Array<SeedRow> => [
    { id: HOME, userId: "userA", name: "Home", type: "Property", balance: 400_000 },
    {
      id: MORT,
      userId: "userA",
      name: "Nationwide",
      type: "Mortgage",
      balance: -1,
      linkedAccountId: HOME,
    },
    {
      id: SECOND,
      userId: "userA",
      name: "Barclays",
      type: "Mortgage",
      balance: -2,
      linkedAccountId: HOME,
    },
  ];
  const setup = () => {
    const accounts = createInMemoryRepository(rows());
    const details = createInMemoryRepository();
    const audit = { insert: vi.fn() };
    const transactions = { delete: vi.fn() };
    type Repo = typeof accounts | typeof audit | typeof transactions;
    const em = {
      getRepository: (entity: { name: string }): Repo =>
        entity.name === "AccountDetail"
          ? details
          : entity.name === "Transaction"
            ? transactions
            : entity.name === "AuditEvent"
              ? audit
              : accounts,
    };
    Object.assign(accounts, {
      manager: { transaction: <T>(work: (m: typeof em) => Promise<T>): Promise<T> => work(em) },
    });
    const svc = intakeOver(accounts, details, { findOne: vi.fn() });
    return { svc, accounts };
  };

  it("deletes the property with every mortgage named, in one go", async () => {
    const { svc, accounts } = setup();
    await svc.deleteHomePair("userA", { propertyId: HOME, mortgageIds: [MORT, SECOND] });
    expect(accounts.rows).toHaveLength(0);
  });

  it("refuses to delete a property while a mortgage on it goes unnamed, and deletes nothing", async () => {
    const { svc, accounts } = setup();
    await expect(
      svc.deleteHomePair("userA", { propertyId: HOME, mortgageIds: [MORT] }),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(svc.deleteHomePair("userA", { propertyId: HOME })).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(accounts.rows).toHaveLength(3);
  });

  it("refuses a named mortgage that is not on the property sent, and deletes nothing", async () => {
    const { svc, accounts } = setup();
    const ELSEWHERE = "6f1c6a4e-5b0e-4a63-9d0a-00000000c004";
    const UNLINKED = "6f1c6a4e-5b0e-4a63-9d0a-00000000c005";
    accounts.rows.push(
      {
        id: ELSEWHERE,
        userId: "userA",
        name: "Flat loan",
        type: "Mortgage",
        balance: -3,
        linkedAccountId: "6f1c6a4e-5b0e-4a63-9d0a-00000000c009",
      },
      { id: UNLINKED, userId: "userA", name: "Loose", type: "Mortgage", balance: -4 },
    );
    for (const stray of [ELSEWHERE, UNLINKED]) {
      await expect(
        svc.deleteHomePair("userA", { propertyId: HOME, mortgageIds: [MORT, SECOND, stray] }),
      ).rejects.toBeInstanceOf(ConflictException);
    }
    expect(accounts.rows).toHaveLength(5);
  });

  it("deletes a mortgage alone, leaving the property and the other mortgage", async () => {
    const { svc, accounts } = setup();
    await svc.deleteHomePair("userA", { mortgageIds: [SECOND] });
    expect(accounts.rows.map((r) => r.id)).toEqual([HOME, MORT]);
  });
});

describe("system audit slice 4: a new account records its first history row (decision 8 A)", () => {
  it("writes this month's row with the new balance, signed like the balance", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-20T12:00:00Z"));
    try {
      const accounts = createInMemoryRepository();
      const details = createInMemoryRepository();
      const svc = intakeOver(accounts, details, { findOne: vi.fn() });
      const saver = await svc.createAccount("userA", { name: "B", type: "Saving", balance: 5000 });
      const card = await svc.createAccount("userA", {
        name: "Card",
        type: "Credit Card",
        balance: 300,
      });
      expect(details.rows.map((r) => [r.accountId, r.year, r.month, r.value, r.source])).toEqual([
        [saver.id, 2026, 10, 5000, "backfill"],
        [card.id, 2026, 10, -300, "backfill"],
      ]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("account reads: one account's history, lists and pages", () => {
  const A1 = "6f1c6a4e-5b0e-4a63-9d0a-00000000d0a1";
  const A2 = "6f1c6a4e-5b0e-4a63-9d0a-00000000d0a2";
  const B1 = "6f1c6a4e-5b0e-4a63-9d0a-00000000d0b1";
  const setup = () => {
    const accounts = createInMemoryRepository([
      { id: A1, userId: "userA", name: "Current", type: "Current", balance: 100 },
      { id: A2, userId: "userA", name: "Saver", type: "Saving", balance: 200 },
      { id: B1, userId: "userB", name: "Theirs", type: "Saving", balance: 999 },
    ]);
    const details = createInMemoryRepository([
      { id: 1, accountId: A1, year: 2026, month: 9, value: 90 },
      { id: 2, accountId: A1, year: 2026, month: 10, value: 100 },
      { id: 3, accountId: A2, year: 2026, month: 10, value: 200 },
      { id: 4, accountId: B1, year: 2026, month: 10, value: 999 },
    ]);
    const svc = intakeOver(accounts, details, { findOne: vi.fn() });
    return { svc, accounts, details };
  };

  it("getAccountDetails for one account returns that account's months only", async () => {
    const { svc } = setup();
    const rows = await svc.getAccountDetails("userA", A1);
    expect(rows.map((r) => r.id).sort()).toEqual([1, 2]);
  });

  it("getAccountDetails is a 404 for another user's account and reads none of its months", async () => {
    const { svc, details } = setup();
    await expect(svc.getAccountDetails("userA", B1)).rejects.toBeInstanceOf(NotFoundException);
    expect(details.find).not.toHaveBeenCalled();
  });

  it("getAccounts gives an account with no history an empty list", async () => {
    const accounts = createInMemoryRepository([
      { id: A1, userId: "userA", name: "New", type: "Saving", balance: 5 },
    ]);
    const svc = intakeOver(accounts, createInMemoryRepository(), { findOne: vi.fn() });
    const [only] = await svc.getAccounts("userA");
    expect(only?.details).toEqual([]);
  });

  it("listAccounts returns every month of history when no details option is given", async () => {
    const { svc } = setup();
    const page = await svc.listAccounts("userA", { limit: 10 });
    expect(page.items.map((a) => a.id).sort()).toEqual([A1, A2]);
    const a1 = page.items.find((a) => a.id === A1);
    expect(a1?.details.map((d) => d.month).sort((x, y) => x - y)).toEqual([9, 10]);
  });

  it("listAccounts accepts a next-page cursor of the account keys (created time, then id)", async () => {
    const { svc } = setup();
    // Accounts page oldest first by created_at, then id: a microsecond UTC timestamp and a uuid.
    const cursor = encodeCursor(["2026-11-01T09:30:00.123456", A2]);
    await expect(svc.listAccounts("userA", { limit: 10, cursor }, "none")).resolves.toMatchObject({
      nextCursor: null,
    });
  });

  it("listAccountDetails accepts a next-page cursor of the month keys (year, month, id)", async () => {
    const { svc } = setup();
    // Monthly values page by year, month, then the row id: three whole numbers.
    const cursor = encodeCursor([2026, 10, 3]);
    await expect(svc.listAccountDetails("userA", { limit: 10, cursor })).resolves.toMatchObject({
      nextCursor: null,
    });
    const wrong = encodeCursor(["2026", 10, 3]);
    await expect(
      svc.listAccountDetails("userA", { limit: 10, cursor: wrong }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

const card = (extra: Record<string, unknown>) => ({
  name: "Card",
  type: "Credit Card",
  balance: 0,
  ...extra,
});

const setup = (rows: Array<Record<string, unknown>> = []) => {
  const accounts = createInMemoryRepository(rows);
  const details = createInMemoryRepository();
  const svc = intakeOver(accounts, details, { findOne: vi.fn() });
  const row = (id: string) => accounts.rows.find((r) => r.id === id);
  return { svc, accounts, details, row };
};

describe("account writes: bounds, links and conditional updates", () => {
  const HOME = "6f1c6a4e-5b0e-4a63-9d0a-00000000e001";
  const MORT = "6f1c6a4e-5b0e-4a63-9d0a-00000000e002";
  const SAVER = "6f1c6a4e-5b0e-4a63-9d0a-00000000e003";
  const OTHER_HOME = "6f1c6a4e-5b0e-4a63-9d0a-00000000e004";
  const MORT_2 = "6f1c6a4e-5b0e-4a63-9d0a-00000000e005";
  const THEIR_MORT = "6f1c6a4e-5b0e-4a63-9d0a-00000000e006";

  it("accepts a credit limit of £0 and of the largest value the column holds", async () => {
    const { svc } = setup();
    // numeric(12,2) holds up to 9,999,999,999.99; a £0 limit is a real limit, not "unset".
    expect((await svc.createAccount("userA", card({ creditLimit: 0 }))).creditLimit).toBe(0);
    const top = await svc.createAccount("userA", card({ creditLimit: 9_999_999_999.99 }));
    expect(top.creditLimit).toBe(9_999_999_999.99);
  });

  it("refuses a credit limit that is not a finite number", async () => {
    const { svc, accounts } = setup();
    for (const creditLimit of [Number.NaN, Number.POSITIVE_INFINITY]) {
      await expect(svc.createAccount("userA", card({ creditLimit }))).rejects.toBeInstanceOf(
        BadRequestException,
      );
    }
    expect(accounts.rows).toHaveLength(0);
  });

  it("refuses a balance of 10 billion or more either way, and accepts one just below", async () => {
    const { svc, accounts } = setup();
    for (const balance of [1e10, -1e10, Number.POSITIVE_INFINITY, Number.NaN]) {
      await expect(
        svc.createAccount("userA", { name: "Saver", type: "Saving", balance }),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(accounts.rows).toHaveLength(0);
    // 9,999,999,999.99 is under 10,000,000,000, so it fits numeric(12,2).
    const saved = await svc.createAccount("userA", {
      name: "Saver",
      type: "Saving",
      balance: 9_999_999_999.99,
    });
    expect(saved.balance).toBe(9_999_999_999.99);
  });

  it("leaves the balance out of a new account's fields when none is sent", async () => {
    const { svc, accounts } = setup();
    await svc.createAccount("userA", { name: "Saver", type: "Saving" } as never);
    expect(accounts.create).toHaveBeenCalledWith(
      expect.not.objectContaining({ balance: expect.anything() }),
    );
  });

  it("accepts a date in year 1, the first year a real date can have", async () => {
    const { svc } = setup();
    const saved = await svc.createAccount("userA", card({ promoZeroPercentUntil: "0001-01-01" }));
    expect(saved.promoZeroPercentUntil).toBe("0001-01-01");
  });

  it("accepts a null link and a null repayment type on an account that is not a mortgage", async () => {
    const { svc } = setup();
    const saved = await svc.createAccount("userA", {
      name: "Saver",
      type: "Saving",
      balance: 10,
      linkedAccountId: null,
      repaymentType: null,
    });
    expect(saved).toMatchObject({ linkedAccountId: null, repaymentType: null });
  });

  it("refuses a link id with anything around the uuid before looking it up", async () => {
    const { svc, accounts } = setup([
      { id: HOME, userId: "userA", name: "Home", type: "Property", balance: 1 },
    ]);
    for (const linkedAccountId of [`${HOME}0`, `0${HOME}`]) {
      await expect(
        svc.createAccount("userA", {
          name: "Mortgage",
          type: "Mortgage",
          balance: -1,
          linkedAccountId,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(accounts.findOne).not.toHaveBeenCalled();
  });

  it("refuses a link to one of the caller's own accounts that is not a property", async () => {
    const { svc, row } = setup([
      { id: SAVER, userId: "userA", name: "Saver", type: "Saving", balance: 1 },
      { id: MORT, userId: "userA", name: "Mortgage", type: "Mortgage", balance: -1 },
    ]);
    await expect(
      svc.updateAccount("userA", MORT, { linkedAccountId: SAVER }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(row(MORT)?.linkedAccountId ?? null).toBeNull();
  });

  it("unlinks only the caller's mortgages on the property that stopped being one", async () => {
    const { svc, row } = setup([
      { id: HOME, userId: "userA", name: "Home", type: "Property", balance: 1 },
      { id: OTHER_HOME, userId: "userA", name: "Flat", type: "Property", balance: 1 },
      { id: MORT, userId: "userA", type: "Mortgage", balance: -1, linkedAccountId: HOME },
      { id: MORT_2, userId: "userA", type: "Mortgage", balance: -1, linkedAccountId: OTHER_HOME },
      { id: THEIR_MORT, userId: "userB", type: "Mortgage", balance: -1, linkedAccountId: HOME },
    ]);
    await svc.updateAccount("userA", HOME, { type: "Investment" });
    expect(row(MORT)?.linkedAccountId).toBeNull();
    expect(row(MORT_2)?.linkedAccountId).toBe(OTHER_HOME);
    expect(row(THEIR_MORT)?.linkedAccountId).toBe(HOME);
  });

  it("a conditional update claims the version on the caller's own row only", async () => {
    const { svc, accounts } = setup([
      { id: SAVER, userId: "userA", name: "Saver", type: "Saving", balance: 1 },
    ]);
    const claimParams: Array<Record<string, unknown>> = [];
    const chain = {
      update: () => chain,
      set: () => chain,
      where: (_sql: string, params: Record<string, unknown>) => {
        claimParams.push(params);
        return chain;
      },
      execute: async () => ({ affected: 1 }),
    };
    accounts.createQueryBuilder.mockImplementation(() => chain as never);
    await svc.updateAccount("userA", SAVER, { balance: 2 }, new Date("2026-11-01T00:00:00Z"));
    // The tenancy filter: the version claim names both the row and its owner.
    expect(claimParams[0]).toMatchObject({ id: SAVER, user_id: "userA" });
  });

  it("refuses an ISA subtype on a joint account unless the change says sole", async () => {
    const { svc } = setup([
      {
        id: SAVER,
        userId: "userA",
        name: "Family pot",
        type: "Saving",
        accountSubtype: "easy_access",
        balance: 1,
        ownership: "joint",
        sharePercent: 50,
      },
    ]);
    await expect(
      svc.updateAccount("userA", SAVER, { accountSubtype: "cash_isa" }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("lets an unrelated edit through on a stored joint ISA that resends its own subtype, as sole", async () => {
    const { svc, row } = setup([
      {
        id: SAVER,
        userId: "userA",
        name: "Old pot",
        type: "Saving",
        accountSubtype: "cash_isa",
        balance: 1,
        ownership: "joint",
        sharePercent: 50,
      },
    ]);
    // The subtype is unchanged, so only the balance changes: no joint question is asked.
    await svc.updateAccount("userA", SAVER, { accountSubtype: "cash_isa", balance: 1200 });
    expect(row(SAVER)).toMatchObject({ balance: 1200, ownership: "sole", sharePercent: null });
  });

  it("gives an account made joint by an update the default 50% share", async () => {
    const { svc, row } = setup([
      { id: SAVER, userId: "userA", name: "Saver", type: "Saving", balance: 1, ownership: "sole" },
    ]);
    await svc.updateAccount("userA", SAVER, { ownership: "joint" });
    expect(row(SAVER)).toMatchObject({ ownership: "joint", sharePercent: 50 });
  });

  it("refuses a mortgage-with-property request that has no property", async () => {
    const { svc, accounts } = setup();
    await expect(
      // @ts-expect-error -- the request type requires a property, and this test checks a request without one is refused
      svc.createMortgageWithProperty("userA", { mortgage: { name: "Mortgage", balance: 1 } }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(accounts.rows).toHaveLength(0);
  });
});
