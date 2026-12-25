import "reflect-metadata";
import { newHomeChart } from "@flump/api-contract";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { CanActivate, ExecutionContext, INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import type { Mock, MockInstance } from "vite-plus/test";
import { AuthGuard } from "../../auth/auth.guard";
import { PlanService } from "../../billing/plan.service";
import { featureDisabledException } from "../../features/feature-gate.interceptor";
import { FeatureStatesService } from "../../features/feature-states.service";
import { InMemoryIdentityAdapter } from "../../identity/identity.adapter";
import { FLUMP_USER_DATA } from "../../product/flump-user-data";
import {
  ADDRESS_KEYED_RATE_LIMIT_CLASSES,
  FAIL_CLOSED_RATE_LIMIT_CLASSES,
  RATE_LIMIT_CLASS,
  RATE_LIMIT_POLICIES,
  SHARED_RATE_LIMIT_CLASSES,
} from "../../security/rate-limit.decorator";
import type { SharedRateLimitStore } from "../../security/rate-limit.store";
import { SecurityModule } from "../../security/security.module";
import { SHARED_RATE_LIMIT_STORE } from "../../security/shared-rate-limit";
import { at } from "../../testing/must";
import { withProfileManager } from "../../testing/profile-manager";
import { AccountDeletionService } from "../privacy/account-deletion.service";
import { AccountExportService } from "../privacy/account-export.service";
import { EmailChangeService } from "./email-change.service";
import { PayHistoryService } from "./pay-history.service";
import { TermsAcceptanceService, TermsVersionMismatchError } from "./terms-acceptance.service";
import { UserProfileController } from "./user-profile.controller";
import { UserProfileService } from "./user-profile.service";

/** A dependency the test never reaches. */
const unused = {} as never;

/** A WorkOS auth_time from a moment ago: the recent-login check passes. */
const freshAuthTime = () => Math.floor(Date.now() / 1000) - 30;

const isEnabled = vi.fn();
const requirePlus = vi.fn().mockResolvedValue(undefined);
const hasLine = vi.fn().mockResolvedValue(false);

describe("UserProfileController", () => {
  let controller: UserProfileController;
  let identityAdapter: InMemoryIdentityAdapter;
  let mockUserProfileRepo: { findOne: Mock; save: Mock; create: Mock; query: Mock };
  let mockAccountRepo: { find: Mock; delete: Mock };
  let mockTransactionRepo: { delete: Mock };
  let mockAccountDetailRepo: { delete: Mock; find: Mock; create: Mock; save: Mock };
  let mockBankConnectionRepo: { delete: Mock; find: Mock };
  let mockBudgetEntryRepo: { delete: Mock };
  let mockTaxRecordRepo: { delete: Mock };

  beforeEach(() => {
    mockUserProfileRepo = {
      findOne: vi.fn(),
      save: vi.fn((entity) => Promise.resolve({ id: "profile-1", ...entity })),
      create: vi.fn(<T extends object>(entity: T) => ({ ...entity })),
      // Raw queries clear the profile's migration before-images on reset (every table exists here).
      query: vi.fn().mockResolvedValue([{ t: "exists" }]),
    };
    withProfileManager(mockUserProfileRepo);
    mockAccountRepo = {
      find: vi.fn().mockResolvedValue([{ id: "acc-1", userId: "user-123" }]),
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    mockTransactionRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 5 }),
    };
    mockAccountDetailRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 2 }),
      // Finishing onboarding writes the first snapshot (writeOnboardingSnapshot): no month row yet.
      find: vi.fn().mockResolvedValue([]),
      create: vi.fn(<T extends object>(entity: T) => ({ ...entity })),
      save: vi.fn(<T>(rows: T) => Promise.resolve(rows)),
    };
    mockBankConnectionRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
      // The reset reads the connections to revoke first (revokeBankConsent): none by default.
      find: vi.fn().mockResolvedValue([]),
    };
    mockBudgetEntryRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 3 }),
    };
    mockTaxRecordRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 4 }),
    };

    // Test wiring (BE-13): the controller takes the service; the service takes the repositories.
    // The reset runs in a transaction whose manager hands out these doubles; any other registry
    // table removes nothing.
    const byEntity: Record<string, unknown> = {
      UserProfile: mockUserProfileRepo,
      Account: mockAccountRepo,
      Transaction: mockTransactionRepo,
      AccountDetail: mockAccountDetailRepo,
      BankConnection: mockBankConnectionRepo,
      BudgetEntry: mockBudgetEntryRepo,
      TaxRecord: mockTaxRecordRepo,
      AuditEvent: { insert: vi.fn().mockResolvedValue(undefined) },
      Consent: { update: vi.fn().mockResolvedValue({ affected: 0 }) },
      McpOAuthConnection: { update: vi.fn().mockResolvedValue({ affected: 0 }) },
    };
    const dataSource = {
      getRepository: () => ({ find: vi.fn().mockResolvedValue([]), update: vi.fn() }),
      transaction: vi.fn(async (cb: (manager: unknown) => unknown) =>
        cb({
          // The per-user lock the reset takes first (lockUserData).
          query: vi.fn().mockResolvedValue([]),
          getRepository: (entity: { name: string }) =>
            byEntity[entity.name] ?? { delete: vi.fn().mockResolvedValue({ affected: 0 }) },
        }),
      ),
    };
    identityAdapter = new InMemoryIdentityAdapter();
    isEnabled.mockReset().mockResolvedValue(false);
    requirePlus.mockReset().mockResolvedValue(undefined);
    controller = new UserProfileController(
      new UserProfileService(
        ...([
          mockUserProfileRepo,
          mockAccountRepo,
          mockAccountDetailRepo,
          mockBankConnectionRepo,
          identityAdapter,
          dataSource,
          { revokeAll: vi.fn().mockResolvedValue(undefined) },
          { isErased: vi.fn().mockResolvedValue(false) },
          { requirePlus: vi.fn() },
          FLUMP_USER_DATA,
        ] as unknown as ConstructorParameters<typeof UserProfileService>),
      ),
      unused,
      unused,
      unused,
      unused,
      { isEnabled },
      { hasLine },
      { requirePlus },
    );
  });

  it("refuses to choose a tax pot while its area is off for the person, and writes nothing", async () => {
    const update = vi.spyOn(UserProfileService.prototype, "updateProfile");
    const taxPotAccountId = "6f1c2b52-3f0a-4d0e-9a53-0f2f6f0c7a11";
    await expect(
      controller.updateUserProfile({ user: { id: "user-123" } }, { taxPotAccountId }),
    ).rejects.toThrow(featureDisabledException());
    expect(isEnabled).toHaveBeenCalledWith("taxPot", "user-123");
    await expect(
      controller.updateUserProfile({ user: { id: "user-123" } }, { taxPotPaymentsOnAccount: true }),
    ).rejects.toThrow(featureDisabledException());
    expect(update).not.toHaveBeenCalled();
    update.mockRestore();
  });

  it("chooses a tax pot with its area on, and clears one or saves anything else with it off", async () => {
    const update = vi
      .spyOn(UserProfileService.prototype, "updateProfile")
      .mockRejectedValue(new Error("reached the service"));
    const user = { user: { id: "user-123" } };
    const reached = "reached the service";
    await expect(controller.updateUserProfile(user, { taxPotAccountId: null })).rejects.toThrow(
      reached,
    );
    await expect(
      controller.updateUserProfile(user, { taxPotPaymentsOnAccount: false }),
    ).rejects.toThrow(reached);
    await expect(controller.updateUserProfile(user, { firstName: "Ada" })).rejects.toThrow(reached);
    expect(isEnabled).not.toHaveBeenCalled();
    isEnabled.mockResolvedValue(true);
    const taxPotAccountId = "6f1c2b52-3f0a-4d0e-9a53-0f2f6f0c7a11";
    await expect(controller.updateUserProfile(user, { taxPotAccountId })).rejects.toThrow(reached);
    expect(update).toHaveBeenCalledTimes(4);
    update.mockRestore();
  });

  describe("Home's charts", () => {
    const user = { user: { id: "user-123" } };
    const homeCharts = [newHomeChart("line", "a")];
    const reached = "reached the service";
    let update: MockInstance<UserProfileService["updateProfile"]>;
    beforeEach(() => {
      update = vi
        .spyOn(UserProfileService.prototype, "updateProfile")
        .mockRejectedValue(new Error(reached));
    });
    afterEach(() => update.mockRestore());

    it("refuses either list while the area is off for the person, and writes nothing", async () => {
      for (const body of [{ homeCharts }, { homeDefaultCharts: [] }]) {
        await expect(controller.updateUserProfile(user, body)).rejects.toThrow(
          featureDisabledException(),
        );
      }
      expect(isEnabled).toHaveBeenCalledWith("homeCharts", "user-123");
      expect(requirePlus).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
    });

    it("needs Flump Plus for the person's own charts, an empty list too, and writes nothing", async () => {
      isEnabled.mockResolvedValue(true);
      requirePlus.mockRejectedValue(new Error("plus_required"));
      for (const own of [homeCharts, []]) {
        await expect(controller.updateUserProfile(user, { homeCharts: own })).rejects.toThrow(
          "plus_required",
        );
      }
      expect(requirePlus).toHaveBeenCalledWith("user-123");
      expect(update).not.toHaveBeenCalled();
    });

    it("saves them with Plus, and the default charts without it", async () => {
      isEnabled.mockResolvedValue(true);
      await expect(controller.updateUserProfile(user, { homeCharts })).rejects.toThrow(reached);
      requirePlus.mockClear();
      await expect(
        controller.updateUserProfile(user, { homeDefaultCharts: ["pie"] }),
      ).rejects.toThrow(reached);
      expect(requirePlus).not.toHaveBeenCalled();
    });

    it("clears both with the area off and no Plus", async () => {
      await expect(
        controller.updateUserProfile(user, { homeCharts: null, homeDefaultCharts: null }),
      ).rejects.toThrow(reached);
      expect(isEnabled).not.toHaveBeenCalled();
      expect(requirePlus).not.toHaveBeenCalled();
    });
  });

  it("should be defined", () => {
    expect(controller).toBeDefined();
  });

  describe("getUserProfile", () => {
    it("returns formatted profile and user email", async () => {
      mockUserProfileRepo.findOne.mockResolvedValueOnce({
        userId: "user-123",
        firstName: "Jane",
        lastName: "Doe",
        annualSalary: "50000.00",
        monthlyTakeHome: "3200.00",
        hasResetFinancialData: false,
      });

      const result = await controller.getUserProfile({
        user: { id: "user-123", email: "jane@example.com" },
      });

      expect(result.userId).toBe("user-123");
      expect(result.firstName).toBe("Jane");
      expect(result.lastName).toBe("Doe");
      expect(result.email).toBe("jane@example.com");
      expect(result.annualSalary).toBe(50_000);
      expect(result.hasResetFinancialData).toBe(false);
    });

    it("says with a read and a save whether a line of pay is coming", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ userId: "user-123", annualSalary: "50000" });
      const req = { user: { id: "user-123" } };
      expect(await controller.getUserProfile(req)).toMatchObject({ hasPayLine: false });
      hasLine.mockResolvedValueOnce(true).mockResolvedValueOnce(true);
      expect(await controller.getUserProfile(req)).toMatchObject({ hasPayLine: true });
      expect(await controller.updateUserProfile(req, { firstName: "Ada" })).toMatchObject({
        hasPayLine: true,
      });
      expect(hasLine).toHaveBeenLastCalledWith(
        "user-123",
        expect.objectContaining({ annualSalary: 50_000 }),
      );
    });
  });

  describe("getUserEmail", () => {
    it("answers the provider's address over the token's, which is the old one after a change", async () => {
      const now = ["changed", "example.com"].join("@");
      identityAdapter.emails.set("user-123", now);
      const email = ["claim", "example.com"].join("@");
      await expect(controller.getUserEmail({ user: { id: "user-123", email } })).resolves.toEqual({
        email: now,
      });
    });

    it("asks the identity adapter when the token has no email claim", async () => {
      const storedEmail = ["person", "example.com"].join("@");
      const adapter = new InMemoryIdentityAdapter();
      adapter.emails.set("user-123", storedEmail);
      const localController = new UserProfileController(
        new UserProfileService(
          ...([
            mockUserProfileRepo,
            mockAccountRepo,
            mockAccountDetailRepo,
            mockBankConnectionRepo,
            adapter,
            { transaction: vi.fn() },
            { revokeAll: vi.fn() },
            { isErased: vi.fn().mockResolvedValue(false) },
            { requirePlus: vi.fn() },
            FLUMP_USER_DATA,
          ] as unknown as ConstructorParameters<typeof UserProfileService>),
        ),
        unused,
        unused,
        unused,
        unused,
        { isEnabled },
        { hasLine },
        { requirePlus },
      );

      await expect(localController.getUserEmail({ user: { id: "user-123" } })).resolves.toEqual({
        email: storedEmail,
      });
      await expect(localController.getUserEmail({ user: { id: "user-none" } })).resolves.toEqual({
        email: null,
      });
    });

    it("is a 200 GET on user-profile/email using the accountEmail rate-limit class", () => {
      const handler = UserProfileController.prototype.getUserEmail;
      expect(Reflect.getMetadata("__httpCode__", handler)).toBe(200);
      expect(Reflect.getMetadata("path", handler)).toBe("user-profile/email");
      expect(Reflect.getMetadata(RATE_LIMIT_CLASS, handler)).toBe("accountEmail");
      expect(RATE_LIMIT_POLICIES.accountEmail).toEqual([{ limit: 30, windowMs: 60_000 }]);
      expect(SHARED_RATE_LIMIT_CLASSES.has("accountEmail")).toBe(false);
      expect(FAIL_CLOSED_RATE_LIMIT_CLASSES.has("accountEmail")).toBe(false);
      expect(ADDRESS_KEYED_RATE_LIMIT_CLASSES.has("accountEmail")).toBe(false);
    });
  });

  describe("updateUserProfile", () => {
    it("updates firstName and lastName", async () => {
      mockUserProfileRepo.findOne.mockResolvedValueOnce({
        userId: "user-123",
        firstName: "Old",
        lastName: "User",
      });

      const result = await controller.updateUserProfile(
        { user: { id: "user-123", email: "jane@example.com" } },
        {
          firstName: "Jane",
          lastName: "Smith",
        },
      );

      expect(mockUserProfileRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          firstName: "Jane",
          lastName: "Smith",
        }),
      );
      expect(result.firstName).toBe("Jane");
      expect(result.lastName).toBe("Smith");
      expect(result.email).toBe("jane@example.com");
    });
  });

  describe("resetFinancialData", () => {
    it("deletes all financial entities and resets profile financial settings", async () => {
      mockUserProfileRepo.findOne.mockResolvedValueOnce({
        userId: "user-123",
        annualSalary: 80_000,
        monthlyTakeHome: 4500,
        hasMortgage: true,
        hasResetFinancialData: false,
        introsSeen: ["tour", "setup", "tax"],
      });

      const res = await controller.resetFinancialData(
        { user: { id: "user-123", email: "jane@example.com", authTime: freshAuthTime() } },
        { confirmation: "RESET" },
      );

      expect(mockAccountRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: "user-123" } }),
      );
      expect(mockAccountDetailRepo.delete).toHaveBeenCalled();
      expect(mockTransactionRepo.delete).toHaveBeenCalledWith({ userId: "user-123" });
      expect(mockAccountRepo.delete).toHaveBeenCalledWith({ userId: "user-123" });
      expect(mockBankConnectionRepo.delete).toHaveBeenCalledWith({ userId: "user-123" });
      expect(mockBudgetEntryRepo.delete).toHaveBeenCalledWith({ userId: "user-123" });
      expect(mockTaxRecordRepo.delete).toHaveBeenCalledWith({ userId: "user-123" });

      expect(mockUserProfileRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          annualSalary: null,
          monthlyTakeHome: null,
          hasMortgage: false,
          // Not answered, never 0% (finding AI-12, owner decision 3).
          pensionPercent: null,
          pensionEmployerPercent: null,
          isSalarySacrifice: null,
          isSalarySacrificeEmployerNi: false,
          customBudgetCategories: [],
          hasResetFinancialData: true,
          onboardingCompleted: false,
          introsSeen: ["tour", "tax"],
        }),
      );
      expect(res.success).toBe(true);
      expect(res.profile.hasResetFinancialData).toBe(true);
      expect(res.profile.onboardingCompleted).toBe(false);
      expect(res.profile.pensionPercent).toBeNull();
      expect(res.profile.pensionEmployerPercent).toBeNull();
      expect(res.profile.isSalarySacrifice).toBeNull();
      expect(res.profile.customBudgetCategories).toEqual([]);
    });
  });

  describe("resetFinancialData confirmation and audit (security review)", () => {
    const req = { user: { id: "user-123", email: "jane@example.com", authTime: freshAuthTime() } };

    it.each([
      ["no body", undefined],
      ["an empty body", {}],
      ["the wrong phrase", { confirmation: "reset" }],
      ["a non-string phrase", { confirmation: true }],
    ])("rejects %s with a 400 and deletes nothing", async (_label, body) => {
      await expect(controller.resetFinancialData(req, body as never)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(mockAccountRepo.delete).not.toHaveBeenCalled();
      expect(mockTransactionRepo.delete).not.toHaveBeenCalled();
      expect(mockUserProfileRepo.save).not.toHaveBeenCalled();
    });

    it("logs one financial_data_reset event with row counts only, no user id", async () => {
      mockUserProfileRepo.findOne.mockResolvedValueOnce({
        userId: "user-123",
        annualSalary: 80_000,
      });
      const log = vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);

      // Raw input as with CONTRACT_MODE=off: the handler still checks only the phrase.
      // @ts-expect-error -- the body type has only the confirmation phrase, and this test sends an extra field as raw input would
      await controller.resetFinancialData(req, { confirmation: "RESET", extra: 1 });

      const events = log.mock.calls
        .map(([message]) => JSON.stringify(message))
        .filter((m) => m.includes("financial_data_reset"));
      expect(events).toHaveLength(1);
      const event = JSON.parse(at(events, 0));
      // S6: no user id in the log line (the audit row holds it); row counts only.
      expect(Object.keys(event).sort()).toEqual(["event", "removed"]);
      expect(at(events, 0)).not.toContain("user-123");
      expect(event.removed).toEqual({
        accountDetails: 4,
        accountGoals: 0,
        snapshotCheckins: 0,
        importBatches: 0,
        transactions: 5,
        accounts: 1,
        bankConnections: 1,
        bankOAuthStates: 0,
        budgetEntries: 3,
        workLogEntries: 0,
        workTimers: 0,
        payHours: 0,
        payHistory: 0,
        aiDataAccess: 0,
        askAnswers: 0,
        invoices: 0,
        invoicingSettings: 0,
        businessCosts: 0,
        businessPayments: 0,
        businesses: 0,
        plans: 0,
        taxRecords: 4,
        mcpTokens: 0,
        idempotencyKeys: 0,
        retirementPlan: 0,
      });
      expect(events[0]).not.toContain("jane@example.com");
      expect(events[0]).not.toContain("80000");
      expect(events[0]).not.toContain("Jane");
      log.mockRestore();
    });
  });

  describe("checklist, password reset, and default profile creation", () => {
    it("creates default profile when none exists on getUserProfile and updateUserProfile", async () => {
      mockUserProfileRepo.findOne.mockResolvedValueOnce(null);
      const createdProfile = await controller.getUserProfile({
        user: { id: "u-new", email: "new@example.com" },
      });
      expect(createdProfile.userId).toBe("u-new");
      expect(createdProfile.currency).toBe("GBP");

      mockUserProfileRepo.findOne.mockResolvedValueOnce(null);
      const updated = await controller.updateUserProfile(
        { user: { id: "u-new", email: "new@example.com" } },
        {
          currency: "GBP",
          country: "GB",
          employmentType: "employed",
          annualSalary: 60_000,
          monthlyTakeHome: 3500,
          secondIncomeMonthly: 500,
          hasRentalIncome: true,
          rentalIncomeMonthly: 1000,
          hasMortgage: true,
          mortgageType: "repayment",
          propertyOwnershipShare: 50,
          pensionPercent: 6,
          pensionEmployerPercent: 4,
          isSalarySacrifice: true,
          isSalarySacrificeEmployerNi: true,
          enabledPages: ["accounts"],
          dashboardWidgets: ["accounts"],
          dashboardWidgetOrder: ["accounts"],
          customBudgetCategories: ["travel"],
          onboardingCompleted: true,
        },
      );
      expect(updated.annualSalary).toBe(60_000);
      expect(updated.onboardingCompleted).toBe(true);
    });

    it("updates checklist steps (adding and removing)", async () => {
      mockUserProfileRepo.findOne.mockResolvedValueOnce(null);
      const added = await controller.updateChecklist(
        { user: { id: "u1" } },
        { step: "connect_bank", completed: true },
      );
      expect(added.setupChecklistCompletedSteps).toContain("connect_bank");

      mockUserProfileRepo.findOne.mockResolvedValueOnce({
        userId: "u1",
        setupChecklistCompletedSteps: ["connect_bank", "set_budget"],
      });
      const removed = await controller.updateChecklist(
        { user: { id: "u1" } },
        { step: "connect_bank", completed: false },
      );
      expect(removed.setupChecklistCompletedSteps).toEqual(["set_budget"]);
    });

    it("stores the checklist as dismissed on the profile and leaves the steps alone (decision 13)", async () => {
      mockUserProfileRepo.findOne.mockResolvedValueOnce({
        userId: "u1",
        setupChecklistCompletedSteps: ["budget"],
        setupChecklistDismissed: false,
      });
      const dismissed = await controller.updateChecklist(
        { user: { id: "u1" } },
        { dismissed: true },
      );
      expect(dismissed.setupChecklistDismissed).toBe(true);
      expect(dismissed.setupChecklistCompletedSteps).toEqual(["budget"]);
    });

    it("reads a profile saved before the flag existed as not dismissed", async () => {
      mockUserProfileRepo.findOne.mockResolvedValueOnce({ userId: "u1" });
      const added = await controller.updateChecklist(
        { user: { id: "u1" } },
        { step: "budget", completed: true },
      );
      expect(added.setupChecklistDismissed).toBe(false);
    });

    it("rejects sendPasswordReset (503) when the identity provider has no email for the user", async () => {
      const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
      await expect(controller.sendPasswordReset({ user: { id: "u1" } })).rejects.toMatchObject({
        status: 503,
      });
      // The failure is logged once, with no address or user id in it.
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith("Password reset failed: email not resolved");
      warn.mockRestore();
    });
  });
});

const fakeRes = () => {
  const chunks: Array<string> = [];
  const headers: Record<string, string> = {};
  const res = {
    statusCode: 0,
    headersSent: false,
    destroyed: false,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    setHeader(k: string, v: string) {
      headers[k.toLowerCase()] = v;
    },
    removeHeader(k: string) {
      delete headers[k.toLowerCase()];
    },
    write(chunk: string) {
      res.headersSent = true;
      chunks.push(chunk);
      return true;
    },
    end: vi.fn(),
    destroy: vi.fn(),
    json: vi.fn(),
    once: vi.fn(),
    off: vi.fn(),
  };
  return { res, chunks, headers };
};

const make = (deletion?: object, exporter?: object) =>
  new UserProfileController(
    unused,
    deletion as never,
    exporter as never,
    unused,
    unused,
    {
      isEnabled,
    },
    { hasLine },
    { requirePlus },
  );

describe("UserProfileController account deletion and export (BE-04)", () => {
  const fresh = { id: "user-123", authTime: Math.floor(Date.now() / 1000) - 30 };
  const stale = { id: "user-123", authTime: Math.floor(Date.now() / 1000) - 3600 };

  it.each([
    ["no body", undefined],
    ["the wrong phrase", { confirmation: "delete" }],
    ["the reset phrase", { confirmation: "RESET" }],
  ])("deleteUser rejects %s with a 400 and deletes nothing", async (_label, body) => {
    const deleteAccount = vi.fn();
    await expect(
      make({ deleteAccount }).deleteUser({ user: fresh }, body as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it("deleteUser needs a recent sign-in (403 recent_login_required), checked after the phrase", async () => {
    const deleteAccount = vi.fn();
    await expect(
      make({ deleteAccount }).deleteUser({ user: stale }, { confirmation: "DELETE" }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it("deleteUser passes the caller's own id and returns the service outcome", async () => {
    const deleteAccount = vi.fn().mockResolvedValue({ status: "identity_pending" });
    await expect(
      make({ deleteAccount }).deleteUser({ user: fresh }, {
        confirmation: "DELETE",
        userId: "someone-else",
      } as never),
    ).resolves.toEqual({ status: "identity_pending" });
    expect(deleteAccount).toHaveBeenCalledWith("user-123");
  });

  it("resetFinancialData needs a recent sign-in too (L1)", async () => {
    await expect(
      make().resetFinancialData({ user: stale }, { confirmation: "RESET" }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("exportData streams the document as a no-store attachment", async () => {
    const writeExport = vi.fn(async (_id: string, write: (c: string) => Promise<void>) => {
      await write('{"schemaVersion":1');
      await write("}");
    });
    const { res, chunks, headers } = fakeRes();
    await make(undefined, { writeExport }).exportData({ user: fresh }, res as never);
    expect(writeExport).toHaveBeenCalledWith("user-123", expect.any(Function), expect.any(Date));
    expect(res.statusCode).toBe(200);
    expect(headers["content-type"]).toBe("application/json; charset=utf-8");
    expect(headers["content-disposition"]).toMatch(
      /^attachment; filename="flump-export-\d{4}-\d{2}-\d{2}\.json"$/,
    );
    expect(headers["cache-control"]).toBe("no-store");
    expect(chunks.join("")).toBe('{"schemaVersion":1}');
    expect(res.end).toHaveBeenCalled();
  });

  it("exportData answers 503 if it fails before any byte, and cuts the stream if after", async () => {
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const early = fakeRes();
    // Thrown, so the exception filter writes the 503 in the shared error envelope (BE-09).
    await expect(
      make(undefined, {
        writeExport: vi.fn().mockRejectedValue(new Error("db down")),
      }).exportData({ user: fresh }, early.res as never),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(early.headers["content-disposition"]).toBeUndefined();

    const late = fakeRes();
    await make(undefined, {
      writeExport: vi.fn(async (_id: string, write: (c: string) => Promise<void>) => {
        await write("{");
        throw new Error("db down");
      }),
    }).exportData({ user: fresh }, late.res as never);
    expect(late.res.destroy).toHaveBeenCalled();
    expect(late.res.end).not.toHaveBeenCalled();
  });

  it("exportCsv streams full CSV and per-section CSV as uncached attachments", async () => {
    const writeCsvExport = vi.fn(
      async (_id: string, write: (c: string) => Promise<void>, opts?: { section?: string }) => {
        await write(opts?.section ? "id,name\r\n" : "section,profile\r\n");
      },
    );
    const full = fakeRes();
    await make(undefined, { writeCsvExport }).exportCsv({ user: fresh }, full.res as never);
    expect(writeCsvExport).toHaveBeenCalledWith("user-123", expect.any(Function), {
      section: undefined,
    });
    expect(full.res.statusCode).toBe(200);
    expect(full.headers["content-type"]).toBe("text/csv; charset=utf-8");
    expect(full.headers["content-disposition"]).toMatch(
      /^attachment; filename="flump-export-\d{4}-\d{2}-\d{2}\.csv"$/,
    );
    expect(full.headers["cache-control"]).toBe("no-store");
    expect(full.headers["x-content-type-options"]).toBe("nosniff");
    expect(full.chunks.join("")).toBe("section,profile\r\n");
    expect(full.res.end).toHaveBeenCalled();

    const scoped = fakeRes();
    await make(undefined, { writeCsvExport }).exportCsv(
      { user: fresh },
      scoped.res as never,
      "accounts",
    );
    expect(writeCsvExport).toHaveBeenCalledWith("user-123", expect.any(Function), {
      section: "accounts",
    });
    expect(scoped.headers["content-disposition"]).toMatch(
      /^attachment; filename="flump-export-accounts-\d{4}-\d{2}-\d{2}\.csv"$/,
    );
  });

  it("exportCsv rejects an unknown section with 400 before calling the exporter", async () => {
    const writeCsvExport = vi.fn();
    const { res } = fakeRes();
    await expect(
      make(undefined, { writeCsvExport }).exportCsv({ user: fresh }, res as never, "bogus"),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(writeCsvExport).not.toHaveBeenCalled();
  });
});

describe("UserProfileController terms acceptance", () => {
  const user = { id: "user-123" };
  // The pair in force on 11 December 2026 in LEGAL_PAGES (packages/business-details): terms 0.1,
  // privacy notice 0.8. Which pairs are allowed is the service's decision (its spec covers it).
  const pair = { termsVersion: "0.1", privacyNoticeVersion: "0.8" };
  const make = (terms: { accept?: unknown; status?: unknown } = {}) =>
    new UserProfileController(
      unused,
      unused,
      unused,
      terms as never,
      unused,
      {
        isEnabled,
      },
      { hasLine },
      { requirePlus },
    );

  it("records the pair through the service and answers what it recorded", async () => {
    const accept = vi.fn().mockResolvedValue({ ...pair, recorded: true });
    await expect(make({ accept }).acceptTerms({ user }, pair)).resolves.toEqual({
      ...pair,
      recorded: true,
    });
    expect(accept).toHaveBeenCalledWith("user-123", pair);
  });

  it("answers 409 terms_version_mismatch when the service refuses the pair", async () => {
    const accept = vi.fn().mockRejectedValue(new TermsVersionMismatchError());
    const thrown = await make({ accept })
      .acceptTerms({ user }, { ...pair, termsVersion: "0.2" })
      .catch((error: unknown) => error);
    expect(thrown).toBeInstanceOf(ConflictException);
    expect((thrown as ConflictException).getResponse()).toMatchObject({
      code: "terms_version_mismatch",
    });
  });

  it("passes any other failure on unchanged", async () => {
    const failure = new Error("connection refused");
    const accept = vi.fn().mockRejectedValue(failure);
    await expect(make({ accept }).acceptTerms({ user }, pair)).rejects.toBe(failure);
  });

  it.each([
    ["no body", undefined],
    ["the retired single version", { version: "0.1" }],
    ["free text", { ...pair, termsVersion: "I agree <b>" }],
    ["an extra key", { ...pair, userId: "user-other" }],
  ])("refuses %s with a 400 even with contract enforcement off", async (_label, body) => {
    const accept = vi.fn();
    await expect(make({ accept }).acceptTerms({ user }, body as never)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(accept).not.toHaveBeenCalled();
  });

  it("answers the status for the caller", async () => {
    const answer = { required: true };
    const status = vi.fn().mockResolvedValue(answer);
    await expect(make({ status }).termsStatus({ user })).resolves.toBe(answer);
    expect(status).toHaveBeenCalledWith("user-123");
  });

  it("answers the words of either document, and 404 for any other name", () => {
    expect(make().legalDocument("terms")).toMatchObject({ title: "Terms of use" });
    expect(make().legalDocument("privacy")).toMatchObject({ title: "Privacy notice" });
    for (const name of ["plus", "__proto__", "constructor", ""]) {
      expect(() => make().legalDocument(name), name).toThrow(NotFoundException);
    }
  });

  it("is a 200 POST with the default write rate limit, like the other profile writes", () => {
    const handler = UserProfileController.prototype.acceptTerms;
    expect(Reflect.getMetadata("__httpCode__", handler)).toBe(200);
    expect(Reflect.getMetadata("path", handler)).toBe("user-profile/terms-acceptance");
    // No class override: the HTTP-method default (write) tier applies.
    expect(Reflect.getMetadata(RATE_LIMIT_CLASS, handler)).toBeUndefined();
  });
});

@Injectable()
class FakeEmailRateLimitAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const id = req.headers["x-test-user"];
    if (typeof id === "string") {
      req.user = { id };
    }
    return true;
  }
}

describe("GET /user-profile/email rate limiting (HTTP, SecurityModule)", () => {
  let app: INestApplication;
  let adapter: InMemoryIdentityAdapter;
  let sharedHit: ReturnType<typeof vi.spyOn>;
  const aliceEmail = ["alice", "example.com"].join("@");
  const bobEmail = ["bob", "example.com"].join("@");

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    adapter = new InMemoryIdentityAdapter();
    adapter.emails.set("user-alice", aliceEmail);
    adapter.emails.set("user-bob", bobEmail);
    const service = new UserProfileService(
      ...([
        { findOne: vi.fn(), save: vi.fn(), create: vi.fn(), query: vi.fn() },
        { find: vi.fn(), delete: vi.fn() },
        { delete: vi.fn() },
        { delete: vi.fn() },
        adapter,
        { transaction: vi.fn() },
        { revokeAll: vi.fn() },
        { isErased: vi.fn().mockResolvedValue(false) },
        { requirePlus: vi.fn() },
        FLUMP_USER_DATA,
      ] as unknown as ConstructorParameters<typeof UserProfileService>),
    );
    const moduleRef = await Test.createTestingModule({
      imports: [SecurityModule],
      controllers: [UserProfileController],
      providers: [
        { provide: UserProfileService, useValue: service },
        { provide: AccountDeletionService, useValue: {} },
        { provide: AccountExportService, useValue: {} },
        { provide: TermsAcceptanceService, useValue: {} },
        { provide: EmailChangeService, useValue: {} },
        { provide: FeatureStatesService, useValue: { isEnabled: vi.fn() } },
        { provide: PayHistoryService, useValue: { hasLine } },
        { provide: PlanService, useValue: { requirePlus } },
      ],
    })
      .overrideGuard(AuthGuard)
      .useClass(FakeEmailRateLimitAuthGuard)
      .compile();

    sharedHit = vi.spyOn(moduleRef.get<SharedRateLimitStore>(SHARED_RATE_LIMIT_STORE), "hit");
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    vi.restoreAllMocks();
  });

  it("refuses request 31 with 429 per user without calling the identity adapter", async () => {
    const getUserEmail = vi.spyOn(adapter, "getUserEmail");
    const server = app.getHttpServer();

    for (let i = 0; i < 30; i += 1) {
      const res = await request(server).get("/user-profile/email").set("x-test-user", "user-alice");
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ email: aliceEmail });
    }
    expect(getUserEmail).toHaveBeenCalledTimes(30);
    expect(sharedHit).not.toHaveBeenCalled();

    const blocked = await request(server)
      .get("/user-profile/email")
      .set("x-test-user", "user-alice");
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
    expect(blocked.body.code).toBe("rate_limited");
    expect(getUserEmail).toHaveBeenCalledTimes(30);

    const bobRes = await request(server).get("/user-profile/email").set("x-test-user", "user-bob");
    expect(bobRes.status).toBe(200);
    expect(bobRes.body).toEqual({ email: bobEmail });
    expect(getUserEmail).toHaveBeenCalledTimes(31);
    expect(getUserEmail).toHaveBeenLastCalledWith("user-bob");
  });
});
