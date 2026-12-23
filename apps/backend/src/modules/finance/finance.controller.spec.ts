import type { CreateAccountRequest, SaveHomePairRequest } from "@flump/api-contract";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { describe, expect, it, vi } from "vite-plus/test";
import { Account } from "../../entities/account.entity";
import { ALL_AREAS_ON, FakeFeatureStates } from "../../testing/feature-states";
import { financeServiceWithIntake } from "../../testing/finance-service";
import { createInMemoryRepository, fakeListQueryBuilder } from "../../testing/in-memory-repository";
import { withManager } from "../../testing/with-manager";
import { FinanceController } from "./finance.controller";
import type { FinanceService } from "./finance.service";

const createScopedController = () => {
  const accountRepo = createInMemoryRepository([
    { id: "acc-A", userId: "userA", name: "Savings", type: "Saving", balance: "100" },
  ]);
  const transactionRepo = createInMemoryRepository([
    { id: "tx-A", userId: "userA", accountId: "acc-A", amount: -5, description: "Coffee" },
  ]);
  const accountDetailRepo = createInMemoryRepository([
    { id: "det-A", accountId: "acc-A", year: 2026, month: 1, value: "100" },
  ]);
  const bankConnRepo = createInMemoryRepository([
    { id: "conn-A", userId: "userA", institutionId: "monzo", status: "connected" },
  ]);
  const profileRepo = createInMemoryRepository([{ userId: "userB", hasResetFinancialData: true }]);
  withManager(accountRepo, {
    Account: accountRepo,
    AccountDetail: accountDetailRepo,
    Transaction: transactionRepo,
  });
  const service = financeServiceWithIntake(
    accountRepo,
    accountDetailRepo,
    bankConnRepo,
    profileRepo,
    { getProvider: vi.fn() },
    { get: vi.fn() },
  );
  return {
    controller: new FinanceController(service, ALL_AREAS_ON),
    accountRepo,
    accountDetailRepo,
    transactionRepo,
    bankConnRepo,
  };
};

/** An account row as the repository double saves it. */
type SavedAccount = { id?: string; name?: string };

const createMocks = () => {
  const mockBankConnRepo = {
    find: vi.fn().mockResolvedValue([]),
    createQueryBuilder: vi.fn(() => fakeListQueryBuilder(() => [])),
    findOne: vi.fn().mockResolvedValue(null),
    create: vi.fn(<T extends object>(data: T) => ({ ...data })),
    save: vi.fn((data) => Promise.resolve({ id: "conn-1", ...data })),
    remove: vi.fn().mockResolvedValue(undefined),
  };
  const mockAccountRepo = {
    find: vi.fn().mockResolvedValue([]),
    createQueryBuilder: vi.fn(() => fakeListQueryBuilder(() => [])),
    findOne: vi.fn().mockResolvedValue(null),
    create: vi.fn(<T extends object>(data: T) => ({ id: "acc-1", ...data })),
    save: vi.fn((data: SavedAccount | Array<SavedAccount>) =>
      Promise.resolve(
        Array.isArray(data)
          ? data.map((d, i) => ({ id: `acc-${i}`, ...d }))
          : { id: "acc-1", ...data },
      ),
    ),
    remove: vi.fn().mockResolvedValue(undefined),
  };
  const mockAccountDetailRepo = {
    find: vi.fn().mockResolvedValue([]),
    createQueryBuilder: vi.fn(() => fakeListQueryBuilder(() => [])),
    findOne: vi.fn().mockResolvedValue(null),
    create: vi.fn(<T extends object>(data: T) => ({ ...data })),
    count: vi.fn().mockResolvedValue(0),
    upsert: vi.fn().mockResolvedValue(undefined),
    save: vi.fn((data) => Promise.resolve(data)),
    delete: vi.fn().mockResolvedValue(undefined),
  };
  const mockTransactionRepo = {
    find: vi.fn().mockResolvedValue([]),
    createQueryBuilder: vi.fn(() => fakeListQueryBuilder(() => [])),
    findOne: vi.fn().mockResolvedValue(null),
    create: vi.fn(<T extends object>(data: T) => ({ id: "tx-1", ...data })),
    save: vi.fn((data) => Promise.resolve(data)),
    delete: vi.fn().mockResolvedValue(undefined),
  };
  const mockProfileRepo = {
    findOne: vi.fn().mockResolvedValue(null),
  };
  const mockProvider = {
    getAuthUrl: vi.fn().mockReturnValue("https://auth.example.com"),
    exchangeCode: vi.fn().mockResolvedValue({
      accessToken: "new_tok",
      refreshToken: "new_ref",
      expiresIn: 3600,
    }),
    fetchAccounts: vi.fn().mockResolvedValue([
      {
        externalAccountId: "ext-starling-1",
        name: "Personal Current",
        type: "Current",
        balance: 1500,
        currency: "GBP",
      },
    ]),
    fetchTransactions: vi.fn().mockResolvedValue([
      {
        amount: -20,
        description: "Coffee",
        category: "Food",
        timestamp: new Date("2026-01-01T10:00:00Z"),
      },
    ]),
  };
  const mockRegistry = {
    getProvider: vi.fn().mockReturnValue(mockProvider),
  };
  const mockConfig = {
    get: vi.fn().mockReturnValue(null),
  };

  const mockAuditInsert = vi.fn().mockResolvedValue(undefined);
  withManager(mockAccountRepo, {
    AuditEvent: { insert: mockAuditInsert },
    Account: mockAccountRepo,
    AccountDetail: mockAccountDetailRepo,
    Transaction: mockTransactionRepo,
  });
  const service = financeServiceWithIntake(
    mockAccountRepo,
    mockAccountDetailRepo,
    mockBankConnRepo,
    mockProfileRepo,
    mockRegistry,
    mockConfig,
  );

  const controller = new FinanceController(service, ALL_AREAS_ON);

  return {
    controller,
    service,
    mockBankConnRepo,
    mockAuditInsert,
    mockAccountRepo,
    mockAccountDetailRepo,
    mockTransactionRepo,
    mockProfileRepo,
    mockProvider,
    mockRegistry,
    mockConfig,
  };
};

/** A saved account row, owned by u1. */
const accountRow = (id: string, type: string): Account =>
  Object.assign(new Account(), { id, userId: "u1", name: id, type, balance: 1 });

describe("FinanceController & FinanceService", () => {
  it("handles account CRUD without seeding", async () => {
    const { controller, mockAccountRepo, mockAccountDetailRepo, mockAuditInsert } = createMocks();
    const req = { user: { id: "u1" } };

    // An empty repository yields no accounts and nothing is written
    const empty = await controller.getAccounts(req);
    expect(empty).toHaveLength(0);
    expect(mockAccountRepo.save).not.toHaveBeenCalled();

    // Get single account found & not found
    await expect(controller.getAccount(req, "missing")).rejects.toThrow(NotFoundException);
    mockAccountRepo.findOne.mockResolvedValueOnce({ id: "acc-1", name: "Checking" });
    const single = await controller.getAccount(req, "acc-1");
    expect(single.id).toBe("acc-1");

    // Create account
    const created = await controller.createAccount(req, {
      name: "ISA",
      type: "Saving",
      balance: 100,
    });
    expect(created.name).toBe("ISA");

    // Update account found & not found
    await expect(controller.updateAccount(req, "missing", { balance: 500 })).rejects.toThrow(
      NotFoundException,
    );
    mockAccountRepo.findOne.mockResolvedValueOnce({ id: "acc-1", name: "Old", balance: 100 });
    const updated = await controller.updateAccount(req, "acc-1", { balance: 500 });
    expect(updated.balance).toBe(500);

    // Delete account found & not found
    await expect(controller.deleteAccount(req, "missing")).rejects.toThrow(NotFoundException);
    // Ownership check in FinanceService, then the delete lookup in AccountIntakeService.
    mockAccountRepo.findOne.mockResolvedValueOnce({ id: "acc-1" });
    mockAccountRepo.findOne.mockResolvedValueOnce({ id: "acc-1" });
    const delRes = await controller.deleteAccount(req, "acc-1");
    expect(delRes.success).toBe(true);
    expect(mockAccountDetailRepo.delete).toHaveBeenCalledWith({ accountId: "acc-1" });
    expect(mockAuditInsert).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "u1", action: "account.deleted" }),
    );
  });

  it("passes mortgage term fields through create and update, and rejects invalid ones", async () => {
    const { controller, mockAccountRepo } = createMocks();
    const req = { user: { id: "u1" } };

    const created = await controller.createAccount(req, {
      name: "Home",
      type: "Mortgage",
      balance: 250_000,
      termMonths: 300,
      fixedRateEndDate: "2029-06-30",
    });
    expect(created).toMatchObject({ termMonths: 300, fixedRateEndDate: "2029-06-30" });

    mockAccountRepo.findOne.mockResolvedValueOnce({ id: "acc-1", termMonths: 300 });
    const updated = await controller.updateAccount(req, "acc-1", { termMonths: null });
    expect(updated.termMonths).toBeNull();

    await expect(
      controller.createAccount(req, {
        name: "Home",
        type: "Mortgage",
        balance: 1,
        termMonths: 601,
      }),
    ).rejects.toThrow(BadRequestException);
    mockAccountRepo.findOne.mockResolvedValueOnce({ id: "acc-1" });
    await expect(
      controller.updateAccount(req, "acc-1", { fixedRateEndDate: "not-a-date" }),
    ).rejects.toThrow(BadRequestException);
  });

  it("returns every mortgage the home-pair save wrote, the other mortgages included", async () => {
    const { controller, service } = createMocks();
    vi.spyOn(service, "saveHomePair").mockResolvedValueOnce({
      property: accountRow("home", "Property"),
      mortgage: accountRow("m1", "Mortgage"),
      otherMortgages: [accountRow("m2", "Mortgage")],
    });
    const body: SaveHomePairRequest = { property: { accountId: "home", fields: {} } };
    const saved = await controller.saveHomePair({ user: { id: "u1" } }, body);
    expect(saved.otherMortgages?.map((m) => m.id)).toEqual(["m2"]);
    expect(saved.otherMortgages?.[0]).not.toHaveProperty("userId");
  });

  it("handles bank connections listing", async () => {
    const { controller, mockBankConnRepo } = createMocks();
    const req = { user: { id: "u1" } };

    await controller.getBankConnections(req);
    expect(mockBankConnRepo.createQueryBuilder).toHaveBeenCalled();
  });

  it("should reject bank connection without token or OAuth credentials rather than seeding dummy data", async () => {
    const { controller, mockAccountRepo, mockRegistry } = createMocks();
    mockRegistry.getProvider.mockReturnValue(null);

    await expect(
      controller.connectBank({ user: { id: "user-123" } }, { institutionId: "hsbc" }),
    ).rejects.toThrow(/not currently supported/i);

    mockRegistry.getProvider.mockReturnValue({ getAuthUrl: vi.fn() });
    await expect(
      controller.connectBank({ user: { id: "user-123" } }, { institutionId: "monzo" }),
    ).rejects.toThrow(/OAuth credentials are not configured/i);

    expect(mockAccountRepo.save).not.toHaveBeenCalled();
  });

  it("delegates account intake and portfolio snapshot operations cleanly", async () => {
    const mockAccounts = [
      {
        id: "acc-1",
        userId: "user-123",
        name: "Current Account",
        type: "Current",
        balance: 1000,
        currency: "GBP",
        isCurrent: true,
        details: [],
      },
    ];
    const mockDetails = [{ id: "det-1", accountId: "acc-1", month: 1, year: 2026, value: 1000 }];
    const mockFinanceService = {
      getAccounts: vi.fn(),
      listAccounts: vi.fn().mockResolvedValue({ items: mockAccounts, nextCursor: null }),
      getAccount: vi.fn().mockResolvedValue(mockAccounts[0]),
      listAccountDetails: vi.fn().mockResolvedValue({ items: mockDetails, nextCursor: null }),
      createAccount: vi.fn().mockResolvedValue(mockAccounts[0]),
      updateAccount: vi.fn().mockResolvedValue(mockAccounts[0]),
      deleteAccount: vi.fn().mockResolvedValue({ success: true }),
    };

    const controller = new FinanceController(
      mockFinanceService as unknown as FinanceService,
      ALL_AREAS_ON,
    );

    const userReq = { user: { id: "user-123" } };
    // Responses never carry the owner id (BE-09, audit L3).
    const { userId: _owner, ...publicAccount } = mockAccounts[0] as (typeof mockAccounts)[0];
    expect(await controller.getAccounts(userReq)).toEqual([publicAccount]);
    expect(await controller.getAccount(userReq, "acc-1")).toEqual(publicAccount);
    expect(await controller.getAccountDetails(userReq)).toEqual(mockDetails);
    expect(await controller.getAccountSpecificDetails(userReq, "acc-1")).toEqual(mockDetails);

    const createDto = { name: "Savings", type: "Saving", balance: 500 } as const;
    await controller.createAccount(userReq, createDto);
    expect(mockFinanceService.createAccount).toHaveBeenCalledWith("user-123", createDto);

    const updateDto = { balance: 600 };
    await controller.updateAccount(userReq, "acc-1", updateDto);
    expect(mockFinanceService.updateAccount).toHaveBeenCalledWith(
      "user-123",
      "acc-1",
      updateDto,
      undefined,
    );

    await controller.deleteAccount(userReq, "acc-1");
    expect(mockFinanceService.deleteAccount).toHaveBeenCalledWith("user-123", "acc-1");
  });

  describe("cross-user access (user B against user A's rows)", () => {
    const userA = { user: { id: "userA" } };
    const userB = { user: { id: "userB" } };

    it("account: B gets not-found on get, update and delete of A's account, which is unchanged", async () => {
      const { controller, accountRepo, accountDetailRepo, transactionRepo } =
        createScopedController();

      await expect(controller.getAccount(userB, "acc-A")).rejects.toThrow(NotFoundException);
      await expect(
        controller.updateAccount(userB, "acc-A", { balance: 0, name: "Hijacked" }),
      ).rejects.toThrow(NotFoundException);
      await expect(controller.deleteAccount(userB, "acc-A")).rejects.toThrow(NotFoundException);

      expect(accountRepo.rows).toEqual([
        { id: "acc-A", userId: "userA", name: "Savings", type: "Saving", balance: "100" },
      ]);
      expect(accountDetailRepo.rows).toHaveLength(1);
      expect(transactionRepo.rows).toHaveLength(1);

      // The owner still sees the same row.
      expect((await controller.getAccount(userA, "acc-A")).name).toBe("Savings");
    });

    it("account: B cannot create an account that takes over A's row id", async () => {
      const { controller, accountRepo } = createScopedController();

      await controller.createAccount(userB, {
        id: "acc-A",
        userId: "userA",
        name: "Mine",
        type: "Current",
        balance: 1,
      } as unknown as CreateAccountRequest);

      expect(accountRepo.rows.find((r) => r.id === "acc-A")).toMatchObject({
        userId: "userA",
        name: "Savings",
      });
      expect(accountRepo.rows.filter((r) => r.userId === "userB")).toHaveLength(1);
    });

    it("bank connection: B gets not-found on sync and delete of A's connection, which is unchanged", async () => {
      const { controller, bankConnRepo, accountRepo } = createScopedController();

      await expect(controller.refreshBankConnection(userB, "conn-A")).rejects.toThrow(
        NotFoundException,
      );
      await expect(controller.deleteBankConnection(userB, "conn-A")).rejects.toThrow(
        NotFoundException,
      );

      expect(bankConnRepo.rows).toEqual([
        { id: "conn-A", userId: "userA", institutionId: "monzo", status: "connected" },
      ]);
      expect(accountRepo.rows).toHaveLength(1);
      expect(await controller.getBankConnections(userB)).toEqual([]);
      expect(await controller.getBankConnections(userA)).toHaveLength(1);
    });
  });

  it("serves no deprecated aliases: no sync route and no PUT for accounts/:id (BE-16, L11)", () => {
    // RequestMethod: GET 0, POST 1, PUT 2, DELETE 3, PATCH 4.
    const proto = FinanceController.prototype as unknown as Record<string, object>;
    const routes = Object.getOwnPropertyNames(proto)
      .map((name) => proto[name])
      .filter((fn): fn is object => typeof fn === "function" && Reflect.hasMetadata("path", fn))
      .map((fn) => `${Reflect.getMetadata("method", fn)} ${Reflect.getMetadata("path", fn)}`);
    expect(routes).toContain("1 bank-connections/:id/refresh");
    expect(routes).toContain("4 accounts/:id");
    expect(routes).not.toContain("1 bank-connections/:id/sync");
    expect(routes).not.toContain("2 accounts/:id");
    expect(routes.filter((r) => r.startsWith("2 "))).toEqual([]);
  });

  it("returns 404 for another user's account on PATCH", async () => {
    const { controller } = createMocks();
    const userB = { user: { id: "userB" } };

    await expect(controller.updateAccount(userB, "acc-of-userA", { balance: 1 })).rejects.toThrow(
      NotFoundException,
    );
  });
});

const mortgageOff = () => {
  const { service } = createMocks();
  const save = vi
    .spyOn(service, "saveHomePair")
    .mockResolvedValue({ property: accountRow("home", "Property"), mortgage: null });
  const off = new FakeFeatureStates(new Set(["mortgage"]));
  return { save, service, controller: new FinanceController(service, off) };
};

describe("POST accounts/home-pair while the Mortgage area is off", () => {
  const req = { user: { id: "u1" } };
  const property = { fields: { name: "Home", balance: 300_000 } };
  const mortgage = { fields: { name: "Loan", balance: 200_000 } };
  it("saves a home on its own", async () => {
    const { controller, save } = mortgageOff();
    expect((await controller.saveHomePair(req, { property })).property?.id).toBe("home");
    await controller.saveHomePair(req, { property, otherMortgages: [] });
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("refuses any request with a mortgage in it, and saves nothing", async () => {
    const { controller, save } = mortgageOff();
    const bodies: Array<SaveHomePairRequest> = [
      { mortgage },
      { property, mortgage },
      {
        property: { accountId: "home", fields: {} },
        otherMortgages: [{ accountId: "m2", fields: { accountSubtype: "btl_mortgage" } }],
      },
    ];
    for (const body of bodies) {
      await expect(controller.saveHomePair(req, body)).rejects.toMatchObject({
        response: { code: "feature_disabled" },
      });
    }
    expect(save).not.toHaveBeenCalled();
  });
});

describe("one account at a time while the Mortgage area is off", () => {
  const req = { user: { id: "u1" } };

  it("adds other accounts, and refuses a mortgage or an account turned into one", async () => {
    const { controller, service } = mortgageOff();
    const create = vi
      .spyOn(service, "createAccount")
      .mockResolvedValue(accountRow("home", "Property"));
    const update = vi
      .spyOn(service, "updateAccount")
      .mockResolvedValue(accountRow("m1", "Mortgage"));
    const closed = { response: { code: "feature_disabled" } };
    await expect(
      controller.createAccount(req, { name: "Loan", type: "Mortgage", balance: 1 }),
    ).rejects.toMatchObject(closed);
    await expect(controller.updateAccount(req, "a1", { type: "Mortgage" })).rejects.toMatchObject(
      closed,
    );
    expect(create).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    await controller.createAccount(req, { name: "Home", type: "Property", balance: 1 });
    expect(create).toHaveBeenCalledTimes(1);
    // A mortgage already saved can still be kept up to date.
    await controller.updateAccount(req, "m1", { balance: 1 });
    expect(update).toHaveBeenCalledTimes(1);
  });
});

describe("GET bank-connections/capability", () => {
  class BrokenStates extends FakeFeatureStates {
    override async isEnabled(): Promise<boolean> {
      throw new Error("feature_states unreadable");
    }
  }
  const req = { user: { id: "u1" } };

  it("answers the bankSync flag", async () => {
    const { service } = createMocks();
    const on = new FinanceController(service, ALL_AREAS_ON);
    const off = new FinanceController(service, new FakeFeatureStates(new Set(["bankSync"])));
    expect(await on.getBankConnectionCapability(req)).toEqual({ enabled: true });
    expect(await off.getBankConnectionCapability(req)).toEqual({ enabled: false });
  });

  it("answers not available when the flags cannot be read, rather than failing", async () => {
    const { service } = createMocks();
    const controller = new FinanceController(service, new BrokenStates());
    expect(await controller.getBankConnectionCapability(req)).toEqual({ enabled: false });
  });
});
