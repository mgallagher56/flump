import {
  MAX_BUDGET_CATEGORY_NAME_LENGTH,
  MAX_CUSTOM_BUDGET_CATEGORIES,
  newHomeChart,
} from "@flump/api-contract";
import type { QuickActionKey } from "@flump/api-contract";
import { BadRequestException, Logger, ServiceUnavailableException } from "@nestjs/common";
import { IsNull } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { Mock } from "vite-plus/test";
import { InMemoryIdentityAdapter } from "../../identity/identity.adapter";
import { FLUMP_USER_DATA } from "../../product/flump-user-data";
import { at } from "../../testing/must";
import { withProfileManager } from "../../testing/profile-manager";
import { rowsOfUser } from "../../user-data/user-data";
import { DATA_LOCK_STATEMENT } from "../privacy/user-data-lock";
import { appColourOrNull } from "./profile-view";
import { EMAIL_LOOKUP_TIMEOUT_MS, UserProfileService } from "./user-profile.service";

type DeleteRepo = { delete: Mock };
type UpdateRepo = { update: Mock };
type ConnectionRepo = UpdateRepo & { find: Mock };

/** The transaction manager double the reset runs against. */
type FakeManager = { query: Mock; getRepository: (entityClass: { name: string }) => object };

const wrappedViolation = () => {
  return Object.assign(new Error("duplicate key value violates unique constraint"), {
    name: "QueryFailedError",
    driverError: { code: "23505" },
  });
};

const uniqueViolation = () => Object.assign(new Error("duplicate key"), { code: "23505" });

const stored = () => ({
  id: "profile-1",
  userId: "user-123",
  annualSalary: 40_000,
  monthlyTakeHome: 2600,
});

describe("UserProfileService (Deep Module)", () => {
  let service: UserProfileService;
  let mockUserProfileRepo: {
    findOne: Mock;
    save: Mock;
    create: Mock;
    query: Mock<(sql: string, params?: Array<unknown>) => Promise<Array<{ t: string | null }>>>;
  };
  let mockAccountRepo: { find: Mock; delete: Mock };
  let mockTransactionRepo: DeleteRepo;
  let mockAccountDetailRepo: DeleteRepo & { find: Mock; create: Mock; save: Mock };
  let mockAccountGoalRepo: DeleteRepo;
  let mockBankConnectionRepo: DeleteRepo & { find: Mock };
  let mockBudgetEntryRepo: DeleteRepo;
  let mockTaxRecordRepo: DeleteRepo;
  let mockCheckinRepo: DeleteRepo;
  let mockImportRepo: DeleteRepo;
  let mockMcpTokenRepo: DeleteRepo;
  let mockOAuthConnectionRepo: ConnectionRepo;
  let mockSignInApprovalRepo: DeleteRepo;
  let mockBankOAuthStateRepo: DeleteRepo;
  let mockIdempotencyRepo: DeleteRepo;
  let identityAdapter: InMemoryIdentityAdapter;
  let mockDataSource: { query: Mock; transaction: Mock; getRepository: () => ConnectionRepo };
  let mockAuditInsert: Mock;
  let mockConsentUpdate: Mock;
  let mockManagerQuery: Mock;
  let mockRetirementPlanRepo: DeleteRepo;
  let mockWorkLogEntryRepo: DeleteRepo;
  let mockPayHoursRepo: DeleteRepo;
  let mockPayHistoryRepo: DeleteRepo;
  let mockWorkTimerRepo: DeleteRepo;
  let mockAskAnswerRepo: DeleteRepo;
  let mockAiDataAccessRepo: DeleteRepo;
  let mockInvoiceRepo: DeleteRepo;
  let mockInvoicingSettingsRepo: DeleteRepo;
  let mockBusinessRepo: DeleteRepo;
  let mockBusinessCostRepo: DeleteRepo;
  let mockBusinessPaymentRepo: DeleteRepo;
  let mockBusinessDateRepo: DeleteRepo;
  let mockBusinessMoneyInRepo: DeleteRepo;
  let mockSavedPlanRepo: DeleteRepo;

  /** The service over the current doubles; `seams` replaces the default revoker or erased check. */
  const build = (seams: { bankConsentRevoker?: object; accountDeletion?: object } = {}) =>
    new UserProfileService(
      ...([
        mockUserProfileRepo,
        mockAccountRepo,
        mockAccountDetailRepo,
        mockBankConnectionRepo,
        identityAdapter,
        mockDataSource,
        seams.bankConsentRevoker ?? { revokeAll: vi.fn().mockResolvedValue(undefined) },
        seams.accountDeletion ?? { isErased: vi.fn().mockResolvedValue(false) },
        { requirePlus },
        FLUMP_USER_DATA,
      ] as unknown as ConstructorParameters<typeof UserProfileService>),
    );

  const requirePlus = vi.fn<(userId: string) => Promise<void>>();

  beforeEach(() => {
    requirePlus.mockReset().mockResolvedValue(undefined);
    mockAuditInsert = vi.fn().mockResolvedValue(undefined);
    mockConsentUpdate = vi.fn().mockResolvedValue({ affected: 0 });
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
    mockAccountGoalRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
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
    mockCheckinRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    mockImportRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    mockMcpTokenRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 2 }),
    };
    mockOAuthConnectionRepo = {
      find: vi.fn().mockResolvedValue([]),
      update: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    mockSignInApprovalRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 0 }),
    };
    mockBankOAuthStateRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 0 }),
    };
    mockIdempotencyRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 2 }),
    };
    mockRetirementPlanRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    mockWorkLogEntryRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    mockPayHistoryRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 3 }),
    };
    mockPayHoursRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 2 }),
    };
    mockWorkTimerRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    mockAiDataAccessRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    mockAskAnswerRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    mockInvoiceRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    mockInvoicingSettingsRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    mockBusinessRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    mockSavedPlanRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    mockBusinessPaymentRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    mockBusinessDateRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    mockBusinessMoneyInRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    mockBusinessCostRepo = {
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    identityAdapter = new InMemoryIdentityAdapter();
    mockManagerQuery = vi.fn().mockResolvedValue([]);
    mockDataSource = {
      query: vi.fn(async () => []),
      getRepository: () => mockOAuthConnectionRepo,
      transaction: vi.fn(async <R>(cb: (manager: FakeManager) => Promise<R>): Promise<R> => {
        const fakeManager = {
          query: mockManagerQuery,
          getRepository: (entityClass: { name: string }): object => {
            if (entityClass.name === "UserProfile") {
              return mockUserProfileRepo;
            }
            if (entityClass.name === "Account") {
              return mockAccountRepo;
            }
            if (entityClass.name === "Transaction") {
              return mockTransactionRepo;
            }
            if (entityClass.name === "AccountDetail") {
              return mockAccountDetailRepo;
            }
            if (entityClass.name === "AccountGoal") {
              return mockAccountGoalRepo;
            }
            if (entityClass.name === "BankConnection") {
              return mockBankConnectionRepo;
            }
            if (entityClass.name === "BudgetEntry") {
              return mockBudgetEntryRepo;
            }
            if (entityClass.name === "TaxRecord") {
              return mockTaxRecordRepo;
            }
            if (entityClass.name === "SnapshotCheckin") {
              return mockCheckinRepo;
            }
            if (entityClass.name === "ImportBatch") {
              return mockImportRepo;
            }
            if (entityClass.name === "McpToken") {
              return mockMcpTokenRepo;
            }
            if (entityClass.name === "McpOAuthConnection") {
              return mockOAuthConnectionRepo;
            }
            if (entityClass.name === "McpSignInApproval") {
              return mockSignInApprovalRepo;
            }
            if (entityClass.name === "BankOAuthState") {
              return mockBankOAuthStateRepo;
            }
            if (entityClass.name === "IdempotencyKey") {
              return mockIdempotencyRepo;
            }
            if (entityClass.name === "RetirementPlan") {
              return mockRetirementPlanRepo;
            }
            if (entityClass.name === "WorkLogEntry") {
              return mockWorkLogEntryRepo;
            }
            if (entityClass.name === "PayHistoryEntry") {
              return mockPayHistoryRepo;
            }
            if (entityClass.name === "PayHoursEntry") {
              return mockPayHoursRepo;
            }
            if (entityClass.name === "WorkTimer") {
              return mockWorkTimerRepo;
            }
            if (entityClass.name === "AiDataAccess") {
              return mockAiDataAccessRepo;
            }
            if (entityClass.name === "AskAnswer") {
              return mockAskAnswerRepo;
            }
            if (entityClass.name === "Invoice") {
              return mockInvoiceRepo;
            }
            if (entityClass.name === "InvoicingSettings") {
              return mockInvoicingSettingsRepo;
            }
            if (entityClass.name === "Business") {
              return mockBusinessRepo;
            }
            if (entityClass.name === "BusinessPayment") {
              return mockBusinessPaymentRepo;
            }
            if (entityClass.name === "SavedPlan") {
              return mockSavedPlanRepo;
            }
            if (entityClass.name === "BusinessDate") {
              return mockBusinessDateRepo;
            }
            if (entityClass.name === "BusinessMoneyIn") {
              return mockBusinessMoneyInRepo;
            }
            if (entityClass.name === "BusinessCost") {
              return mockBusinessCostRepo;
            }
            if (entityClass.name === "AuditEvent") {
              return { insert: mockAuditInsert };
            }
            if (entityClass.name === "Consent") {
              return { update: mockConsentUpdate };
            }
            return {};
          },
        };
        return cb(fakeManager);
      }),
    };

    service = build();
  });

  it("resets all 6 financial entity tables inside a single atomic transaction", async () => {
    mockUserProfileRepo.findOne.mockResolvedValueOnce({
      userId: "user-123",
      annualSalary: 95_000,
    });

    const result = await service.resetFinancialData("user-123", "user@example.com");

    expect(mockDataSource.transaction).toHaveBeenCalledTimes(1);
    expect(mockAuditInsert).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "user-123", action: "financial_data.reset" }),
    );
    expect(mockConsentUpdate).toHaveBeenCalledTimes(2);
    expect(mockAccountRepo.delete).toHaveBeenCalledWith({ userId: "user-123" });
    expect(mockTransactionRepo.delete).toHaveBeenCalledWith({ userId: "user-123" });
    expect(mockBankConnectionRepo.delete).toHaveBeenCalledWith({ userId: "user-123" });
    expect(mockBudgetEntryRepo.delete).toHaveBeenCalledWith({ userId: "user-123" });
    expect(mockTaxRecordRepo.delete).toHaveBeenCalledWith({ userId: "user-123" });
    expect(mockAccountDetailRepo.delete).toHaveBeenCalledWith({ userId: "user-123" });
    expect(mockAccountGoalRepo.delete).toHaveBeenCalledWith({ userId: "user-123" });
    expect(mockCheckinRepo.delete).toHaveBeenCalledWith({ userId: "user-123" });
    expect(mockImportRepo.delete).toHaveBeenCalledWith({ userId: "user-123" });
    // Saved AI answers explain the figures the reset removes.
    expect(mockAskAnswerRepo.delete).toHaveBeenCalledWith({ userId: "user-123" });
    expect(mockSignInApprovalRepo.delete).toHaveBeenCalledWith({ userId: "user-123" });
    // What AI may read goes back to nothing shared, as the AI tokens are revoked.
    expect(mockAiDataAccessRepo.delete).toHaveBeenCalledWith({ userId: "user-123" });
    // M-PRIV1: MCP tokens are revoked (deleted).
    expect(mockMcpTokenRepo.delete).toHaveBeenCalledWith({ userId: "user-123" });
    // OAuth connections are revoked in place, so a still-valid sign-in cannot recreate one.
    expect(mockOAuthConnectionRepo.update).toHaveBeenCalledWith(
      { userId: "user-123", revokedAt: IsNull() },
      { revokedAt: expect.any(Date) },
    );
    // Registry table (BE-09): stored create responses echo the erased rows.
    expect(mockIdempotencyRepo.delete).toHaveBeenCalledWith({ userId: "user-123" });
    expect(mockBusinessRepo.delete).toHaveBeenCalledWith({ userId: "user-123" });
    // Rows of the business, picked by its owner.
    const theirs = rowsOfUser({ businessColumn: "businessId" }, "user-123");
    expect(mockBusinessCostRepo.delete).toHaveBeenCalledWith(theirs);
    expect(mockBusinessPaymentRepo.delete).toHaveBeenCalledWith(theirs);
    expect(mockBusinessDateRepo.delete).toHaveBeenCalledWith(theirs);
    expect(mockBusinessMoneyInRepo.delete).toHaveBeenCalledWith(theirs);
    expect(mockSavedPlanRepo.delete).toHaveBeenCalledWith({ userId: "user-123" });

    expect(result.success).toBe(true);
    expect(result.profile.hasResetFinancialData).toBe(true);
    expect(result.profile.annualSalary).toBeNull();
  });

  it("a reset shows the setup checklist again (decision 13)", async () => {
    mockUserProfileRepo.findOne.mockResolvedValueOnce({
      userId: "user-123",
      setupChecklistCompletedSteps: ["budget"],
      setupChecklistDismissed: true,
    });
    const result = await service.resetFinancialData("user-123");
    expect(result.profile.setupChecklistDismissed).toBe(false);
    expect(result.profile.setupChecklistCompletedSteps).toEqual([]);
  });

  it("clears this profile's migration before-images on reset, so no rollback restores them", async () => {
    // Slice 6 security review: the before-images hang off the profile row, which a reset keeps.
    mockUserProfileRepo.findOne.mockResolvedValueOnce({ id: "profile-9", userId: "user-123" });
    await service.resetFinancialData("user-123");
    const deletes = mockUserProfileRepo.query.mock.calls.filter(([sql]) =>
      String(sql).startsWith("DELETE"),
    );
    expect(deletes.map(([sql, params]) => [sql, params])).toEqual([
      ['DELETE FROM "pension_rates_backfill" WHERE "profile_id" = $1', ["profile-9"]],
      ['DELETE FROM "student_loan_plan_backfill" WHERE "profile_id" = $1', ["profile-9"]],
      ['DELETE FROM "profile_column_drop_backfill" WHERE "profile_id" = $1', ["profile-9"]],
      ['DELETE FROM "paye_salary_record_backfill" WHERE "profile_id" = $1', ["profile-9"]],
      ['DELETE FROM "take_home_salary_backfill" WHERE "profile_id" = $1', ["profile-9"]],
      ['DELETE FROM "reset_pension_zeros_backfill" WHERE "profile_id" = $1', ["profile-9"]],
    ]);
  });

  it("clears the leftover financial profile facts on reset (M-PRIV1) and keeps identity", async () => {
    mockUserProfileRepo.findOne.mockResolvedValueOnce({
      userId: "user-123",
      firstName: "Jane",
      currency: "GBP",
      employmentType: "employed",
      taxRegion: "SCOTLAND",
      birthYear: 1990,
      studentLoanPlans: ["PLAN_2"],
      housingStatus: "renting",
      monthlyHousingCost: 900,
      monthlyOtherOutgoings: 300,
      goalOrder: [{ kind: "goal", id: "g1" }],
    });
    await service.resetFinancialData("user-123");
    const saved = at(mockUserProfileRepo.save.mock.calls, -1)[0];
    expect(saved).toMatchObject({
      firstName: "Jane",
      currency: "GBP",
      employmentType: null,
      taxRegion: null,
      birthYear: null,
      studentLoanPlans: null,
      housingStatus: null,
      monthlyHousingCost: null,
      monthlyOtherOutgoings: null,
      goalOrder: null,
      hasResetFinancialData: true,
    });
  });

  it("calls the bank-revoke seam with connection identifiers before the reset", async () => {
    const revokeAll = vi.fn().mockResolvedValue(undefined);
    mockBankConnectionRepo.find = vi
      .fn()
      .mockResolvedValue([{ id: "c1", institutionId: "monzo", authType: "oauth" }]);
    const withSeam = build({ bankConsentRevoker: { revokeAll } });
    mockUserProfileRepo.findOne.mockResolvedValueOnce({ userId: "user-123" });
    await withSeam.resetFinancialData("user-123");
    expect(revokeAll).toHaveBeenCalledWith("user-123", [
      { id: "c1", institutionId: "monzo", authType: "oauth" },
    ]);
    expect(revokeAll.mock.invocationCallOrder[0]).toBeLessThan(
      at(mockDataSource.transaction.mock.invocationCallOrder, 0),
    );
    // A failing seam never blocks the reset.
    revokeAll.mockRejectedValueOnce(new Error("bank down"));
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
    mockUserProfileRepo.findOne.mockResolvedValueOnce({ userId: "user-123" });
    await expect(withSeam.resetFinancialData("user-123")).resolves.toMatchObject({
      success: true,
    });
  });

  it("refuses to create a fresh profile for an erased account (no row recreated after deletion)", async () => {
    const accountDeletion = { isErased: vi.fn().mockResolvedValue(true) };
    const guarded = build({ accountDeletion });
    mockUserProfileRepo.findOne.mockResolvedValueOnce(null);
    await expect(guarded.getProfile("user-gone")).rejects.toThrow("This account has been deleted.");
    expect(mockUserProfileRepo.save).not.toHaveBeenCalled();
  });

  it("takes the per-user lock shared with erasure before it checks the tombstone or deletes", async () => {
    // Without the lock a reset could read "not erased", then recreate the profile row an
    // erasure committing alongside it had just deleted.
    const isErased = vi.fn().mockResolvedValue(false);
    const locked = build({ accountDeletion: { isErased } });
    mockUserProfileRepo.findOne.mockResolvedValueOnce({ userId: "user-123" });
    await locked.resetFinancialData("user-123");
    expect(mockManagerQuery).toHaveBeenCalledWith(DATA_LOCK_STATEMENT, ["user-data:user-123"]);
    const lockOrder = at(mockManagerQuery.mock.invocationCallOrder, 0);
    // The check inside the transaction (the one given the manager) runs after the lock.
    const inTx = isErased.mock.calls.findIndex((call) => call[1] !== undefined);
    expect(inTx).toBeGreaterThanOrEqual(0);
    expect(lockOrder).toBeLessThan(at(isErased.mock.invocationCallOrder, inTx));
    expect(lockOrder).toBeLessThan(at(mockAccountRepo.delete.mock.invocationCallOrder, 0));
  });

  it("an erasure that commits after the early check still stops the reset inside the lock", async () => {
    // The early check sees no tombstone; the erasure commits; the in-transaction check, made
    // once the lock is held, sees it and nothing is deleted or saved.
    const isErased = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const guarded = build({ accountDeletion: { isErased } });
    await expect(guarded.resetFinancialData("user-gone")).rejects.toThrow(
      "This account has been deleted.",
    );
    expect(mockManagerQuery).toHaveBeenCalledWith(DATA_LOCK_STATEMENT, ["user-data:user-gone"]);
    // The refusing check is the second one (inside the transaction), and it runs after the lock.
    expect(isErased).toHaveBeenCalledTimes(2);
    expect(at(mockManagerQuery.mock.invocationCallOrder, 0)).toBeLessThan(
      at(isErased.mock.invocationCallOrder, 1),
    );
    expect(mockAccountRepo.delete).not.toHaveBeenCalled();
    expect(mockUserProfileRepo.save).not.toHaveBeenCalled();
  });

  it("logs financial_data_reset only after the transaction commits", async () => {
    const log = vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
    const resetEvents = () =>
      log.mock.calls.filter(([m]) => JSON.stringify(m).includes("financial_data_reset"));

    mockDataSource.transaction.mockRejectedValueOnce(new Error("rollback"));
    await expect(service.resetFinancialData("user-123")).rejects.toThrow("rollback");
    expect(resetEvents()).toHaveLength(0);

    mockUserProfileRepo.findOne.mockResolvedValueOnce({ userId: "user-123" });
    await service.resetFinancialData("user-123");
    expect(resetEvents()).toHaveLength(1);
    expect((at(resetEvents(), 0)[0] as { removed: { snapshotCheckins: number } }).removed).toEqual(
      expect.objectContaining({ snapshotCheckins: 1 }),
    );
    log.mockRestore();
  });

  it("filters the retired forecast module key on read without touching the stored row", async () => {
    const stored = {
      id: "profile-1",
      userId: "user-123",
      enabledPages: ["accounts", "forecast", "tax"],
      dashboardWidgets: ["accounts", "forecast"],
      dashboardWidgetOrder: ["forecast", "accounts"],
    };
    mockUserProfileRepo.findOne.mockResolvedValue(stored);

    const result = await service.getProfile("user-123");

    expect(result.enabledPages).toEqual(["accounts", "tax"]);
    expect(result.dashboardWidgets).toEqual(["accounts"]);
    expect(result.dashboardWidgetOrder).toEqual(["accounts"]);
    expect(mockUserProfileRepo.save).not.toHaveBeenCalled();
    expect(stored.enabledPages).toContain("forecast");
  });

  it("drops unknown, retired and repeated section ids from a stored order on read", async () => {
    mockUserProfileRepo.findOne.mockResolvedValue({
      id: "profile-1",
      userId: "user-123",
      dashboardWidgetOrder: ["tax", "forecast", "retirement", "tax", "debt", ""],
    });
    expect((await service.getProfile("user-123")).dashboardWidgetOrder).toEqual(["tax", "debt"]);
  });

  it("has no saved section order for a new profile or a stored null, so the dashboard uses its default", async () => {
    mockUserProfileRepo.findOne.mockResolvedValue(null);
    const created = await service.getProfile("user-123");
    expect(mockUserProfileRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ dashboardWidgetOrder: [] }),
    );
    expect(created.dashboardWidgetOrder).toEqual([]);

    mockUserProfileRepo.findOne.mockResolvedValue({
      id: "profile-1",
      userId: "user-123",
      dashboardWidgetOrder: null,
    });
    expect((await service.getProfile("user-123")).dashboardWidgetOrder).toEqual([]);
  });

  describe("pension answers are never assumed (owner decision 3)", () => {
    const UNANSWERED = {
      pensionPercent: null,
      pensionEmployerPercent: null,
      isSalarySacrifice: null,
    };

    it("getProfile creates a new profile with the pension answers not set", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue(null);

      const result = await service.getProfile("user-123");

      expect(mockUserProfileRepo.create).toHaveBeenCalledWith(expect.objectContaining(UNANSWERED));
      expect(result).toMatchObject(UNANSWERED);
      expect(result.isSalarySacrificeEmployerNi).toBe(false);
    });

    it("updateProfile creates a new profile with the pension answers not set", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue(null);

      const result = await service.updateProfile("user-123", { employmentType: "employed" });

      expect(mockUserProfileRepo.create).toHaveBeenCalledWith(expect.objectContaining(UNANSWERED));
      expect(result).toMatchObject(UNANSWERED);
    });

    it("updateChecklist creates a new profile with the pension answers not set", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue(null);

      await service.updateChecklist("user-123", { step: "profile", completed: true });

      expect(mockUserProfileRepo.create).toHaveBeenCalledWith(expect.objectContaining(UNANSWERED));
    });

    it("reads stored nulls as not set, never 5%, 3% or off", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({
        id: "profile-1",
        userId: "user-123",
        ...UNANSWERED,
      });

      const result = await service.getProfile("user-123");

      expect(result).toMatchObject(UNANSWERED);
    });

    it("shows a saved answer as saved, including a chosen 5% and 3% and false", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({
        id: "profile-1",
        userId: "user-123",
        pensionPercent: "5.0000",
        pensionEmployerPercent: "3.0000",
        isSalarySacrifice: false,
      });

      const result = await service.getProfile("user-123");

      expect(result).toMatchObject({
        pensionPercent: 5,
        pensionEmployerPercent: 3,
        isSalarySacrifice: false,
      });
    });

    it("saves null to clear an answer", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({
        id: "profile-1",
        userId: "user-123",
        pensionPercent: 6,
        pensionEmployerPercent: 4,
        isSalarySacrifice: true,
      });

      const result = await service.updateProfile("user-123", UNANSWERED);

      expect(mockUserProfileRepo.save).toHaveBeenCalledWith(expect.objectContaining(UNANSWERED));
      expect(result).toMatchObject(UNANSWERED);
    });
  });

  describe("a typed take-home never outlives a salary change (slice 6)", () => {
    it("clears the take-home when the salary is saved without one", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue(stored());
      const result = await service.updateProfile("user-123", { annualSalary: 52_000 });
      expect(mockUserProfileRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ annualSalary: 52_000, monthlyTakeHome: null }),
      );
      expect(result.monthlyTakeHome).toBeNull();
    });

    it("clears the take-home when the salary is cleared without one", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue(stored());
      const result = await service.updateProfile("user-123", { annualSalary: null });
      expect(result.annualSalary).toBeNull();
      expect(result.monthlyTakeHome).toBeNull();
    });

    it("keeps the typed take-home when both are sent (onboarding's take-home mode)", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue(stored());
      const result = await service.updateProfile("user-123", {
        annualSalary: null,
        monthlyTakeHome: 2450,
      });
      expect(result.annualSalary).toBeNull();
      expect(result.monthlyTakeHome).toBe(2450);
    });

    it("leaves the take-home alone when neither is sent", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue(stored());
      const result = await service.updateProfile("user-123", { employmentType: "employed" });
      expect(result.monthlyTakeHome).toBe(2600);
    });
  });

  describe("children for Child Benefit", () => {
    it("saves the number alone, formats it, and null clears it", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });

      const saved = await service.updateProfile("user-123", { childBenefitChildren: 2 });
      expect(at(mockUserProfileRepo.save.mock.calls, -1)[0]).toMatchObject({
        childBenefitChildren: 2,
      });
      expect(saved.childBenefitChildren).toBe(2);

      const cleared = await service.updateProfile("user-123", { childBenefitChildren: null });
      expect(cleared.childBenefitChildren).toBeNull();
    });

    it("reads a profile with none saved as null, and refuses 0, 13 and fractions", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });

      expect((await service.getProfile("user-123")).childBenefitChildren).toBeNull();
      for (const childBenefitChildren of [0, 13, 1.5]) {
        await expect(service.updateProfile("user-123", { childBenefitChildren })).rejects.toThrow(
          "childBenefitChildren must be a whole number from 1 to 12 or null",
        );
      }
    });
  });

  describe("Breathing room target", () => {
    it("saves the months, formats them, and null clears them", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });

      const saved = await service.updateProfile("user-123", { breathingRoomTargetMonths: 6 });
      expect(at(mockUserProfileRepo.save.mock.calls, -1)[0]).toMatchObject({
        breathingRoomTargetMonths: 6,
      });
      expect(saved.breathingRoomTargetMonths).toBe(6);

      const cleared = await service.updateProfile("user-123", { breathingRoomTargetMonths: null });
      expect(cleared.breathingRoomTargetMonths).toBeNull();
    });

    it("reads a profile with none set as null, and refuses 0, 121 and fractions", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });

      expect((await service.getProfile("user-123")).breathingRoomTargetMonths).toBeNull();
      for (const breathingRoomTargetMonths of [0, 121, 1.5]) {
        await expect(
          service.updateProfile("user-123", { breathingRoomTargetMonths }),
        ).rejects.toThrow("breathingRoomTargetMonths must be a whole number from 1 to 120 or null");
      }
    });
  });

  describe("check-in day", () => {
    it("saves a chosen day and formats it, and null clears it", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });

      const saved = await service.updateProfile("user-123", { checkInDay: 28 });
      expect(at(mockUserProfileRepo.save.mock.calls, -1)[0]).toMatchObject({ checkInDay: 28 });
      expect(saved.checkInDay).toBe(28);

      const cleared = await service.updateProfile("user-123", { checkInDay: null });
      expect(cleared.checkInDay).toBeNull();
    });

    it("reads a profile that never chose a day as null", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });

      const result = await service.getProfile("user-123");

      expect(result.checkInDay).toBeNull();
    });

    it("rejects a day outside 1 to 31 with a 400", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });

      for (const checkInDay of [0, 32, 2.5]) {
        await expect(service.updateProfile("user-123", { checkInDay })).rejects.toThrow(
          /checkInDay must be a whole day/,
        );
      }
    });
  });

  describe("phone tabs", () => {
    it("saves three tabs in the order sent, null clears them, and absent leaves them", async () => {
      const row = { id: "profile-1", userId: "user-123" };
      mockUserProfileRepo.findOne.mockResolvedValue(row);

      const saved = await service.updateProfile("user-123", {
        phoneTabs: ["tax", "accounts", "mortgage"],
      });
      expect(at(mockUserProfileRepo.save.mock.calls, -1)[0]).toMatchObject({
        phoneTabs: ["tax", "accounts", "mortgage"],
      });
      expect(saved.phoneTabs).toEqual(["tax", "accounts", "mortgage"]);

      const untouched = await service.updateProfile("user-123", { employmentType: "employed" });
      expect(untouched.phoneTabs).toEqual(["tax", "accounts", "mortgage"]);

      const cleared = await service.updateProfile("user-123", { phoneTabs: null });
      expect(at(mockUserProfileRepo.save.mock.calls, -1)[0]).toMatchObject({ phoneTabs: null });
      expect(cleared.phoneTabs).toBeNull();
    });

    it("reads a profile that never chose tabs as null", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });

      expect((await service.getProfile("user-123")).phoneTabs).toBeNull();
    });

    it("rejects a wrong count, a repeat, an unknown key or a non-array with a 400, saving nothing", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });
      mockUserProfileRepo.save.mockClear();

      // Bodies as they arrive over the wire: untyped JSON, so bad shapes reach the service.
      for (const body of [
        '{"phoneTabs":[]}',
        '{"phoneTabs":["accounts","budget"]}',
        '{"phoneTabs":["accounts","budget","takeHome","tax"]}',
        '{"phoneTabs":["accounts","accounts","budget"]}',
        '{"phoneTabs":["accounts","budget","home"]}',
        '{"phoneTabs":["accounts","budget",3]}',
        '{"phoneTabs":"accounts,budget,tax"}',
      ]) {
        await expect(service.updateProfile("user-123", JSON.parse(body))).rejects.toThrow(
          /phoneTabs must be 3 different known page keys or null/,
        );
      }
      expect(mockUserProfileRepo.save).not.toHaveBeenCalled();
    });
  });

  describe("Breathing room choices", () => {
    it("saves each id once, null or [] clears to the default, and absent leaves them", async () => {
      const row = { id: "profile-1", userId: "user-123" };
      mockUserProfileRepo.findOne.mockResolvedValue(row);

      const saved = await service.updateProfile("user-123", {
        breathingRoomExcludedAccountIds: ["isa", "isa", "gia"],
        breathingRoomKeptIncomeIds: ["linked:take_home"],
      });
      expect(at(mockUserProfileRepo.save.mock.calls, -1)[0]).toMatchObject({
        breathingRoomExcludedAccountIds: ["isa", "gia"],
        breathingRoomKeptIncomeIds: ["linked:take_home"],
      });
      expect(saved.breathingRoomExcludedAccountIds).toEqual(["isa", "gia"]);

      const untouched = await service.updateProfile("user-123", { employmentType: "employed" });
      expect(untouched.breathingRoomKeptIncomeIds).toEqual(["linked:take_home"]);

      const cleared = await service.updateProfile("user-123", {
        breathingRoomExcludedAccountIds: [],
        breathingRoomKeptIncomeIds: null,
      });
      expect(at(mockUserProfileRepo.save.mock.calls, -1)[0]).toMatchObject({
        breathingRoomExcludedAccountIds: null,
        breathingRoomKeptIncomeIds: null,
      });
      expect(cleared.breathingRoomExcludedAccountIds).toEqual([]);
      expect(cleared.breathingRoomKeptIncomeIds).toEqual([]);
    });

    it("reads a profile that never chose as none: every account drawn on, no income kept", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });

      const profile = await service.getProfile("user-123");
      expect(profile.breathingRoomExcludedAccountIds).toEqual([]);
      expect(profile.breathingRoomKeptIncomeIds).toEqual([]);
    });

    it("rejects an empty id, a non-string, a non-array or too many ids with a 400, saving nothing", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });
      mockUserProfileRepo.save.mockClear();

      const tooMany = JSON.stringify({
        breathingRoomKeptIncomeIds: Array.from({ length: 201 }, (_, i) => `id-${i}`),
      });
      for (const body of [
        '{"breathingRoomExcludedAccountIds":[""]}',
        '{"breathingRoomExcludedAccountIds":[3]}',
        '{"breathingRoomExcludedAccountIds":"isa"}',
        `{"breathingRoomKeptIncomeIds":["${"x".repeat(129)}"]}`,
        tooMany,
      ]) {
        await expect(service.updateProfile("user-123", JSON.parse(body))).rejects.toThrow(
          /breathingRoom(ExcludedAccount|KeptIncome)Ids must be up to 200 ids of 1 to 128 characters, or null/,
        );
      }
      expect(mockUserProfileRepo.save).not.toHaveBeenCalled();
    });
  });

  describe("goals in order", () => {
    const order = [
      { kind: "debt" as const, id: "6f1c2b52-3f0a-4d0e-9a53-0f2f6f0c7a11" },
      { kind: "goal" as const, id: "6f1c2b52-3f0a-4d0e-9a53-0f2f6f0c7a12" },
    ];

    beforeEach(() => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });
    });

    it("keeps the order as sent, starts with none, and saves an empty one as none", async () => {
      expect((await service.getProfile("user-123")).goalOrder).toBeNull();
      const saved = await service.updateProfile("user-123", { goalOrder: order });
      expect(saved.goalOrder).toEqual(order);
      expect(requirePlus).toHaveBeenCalledWith("user-123");
      expect((await service.updateProfile("user-123", { goalOrder: [] })).goalOrder).toBeNull();
    });

    it("saves nothing without Flump Plus, and still lets an order be cleared", async () => {
      requirePlus.mockRejectedValue(new Error("plus_required"));
      await expect(service.updateProfile("user-123", { goalOrder: order })).rejects.toThrow(
        "plus_required",
      );
      expect(mockUserProfileRepo.save).not.toHaveBeenCalled();
      expect((await service.updateProfile("user-123", { goalOrder: null })).goalOrder).toBeNull();
      expect((await service.updateProfile("user-123", { goalOrder: [] })).goalOrder).toBeNull();
    });

    it("asks nothing about Plus for any other change", async () => {
      requirePlus.mockRejectedValue(new Error("plus_required"));
      const saved = await service.updateProfile("user-123", { yearStartMonth: 4 });
      expect(saved.yearStartMonth).toBe(4);
    });

    it("refuses a repeat", async () => {
      const goalOrder = [...order, ...order];
      await expect(service.updateProfile("user-123", { goalOrder })).rejects.toThrow(
        /goalOrder must be null or up to 30 different goals and debts/,
      );
    });
  });

  it("saves the choice of Clear view, leaves it alone when absent and starts with it off", async () => {
    mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });
    expect((await service.getProfile("user-123")).clearView).toBe(false);
    expect((await service.updateProfile("user-123", { clearView: true })).clearView).toBe(true);
    const untouched = await service.updateProfile("user-123", { employmentType: "employed" });
    expect(untouched.clearView).toBe(true);
    expect((await service.updateProfile("user-123", { clearView: false })).clearView).toBe(false);
  });

  it("saves the app's colour, leaves it alone when absent, clears it with null and starts as mint", async () => {
    mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });
    expect((await service.getProfile("user-123")).appColour).toBeNull();
    expect((await service.updateProfile("user-123", { appColour: "sky" })).appColour).toBe("sky");
    const untouched = await service.updateProfile("user-123", { employmentType: "employed" });
    expect(untouched.appColour).toBe("sky");
    expect(() => appColourOrNull("teal")).toThrow("appColour must be");
    expect((await service.updateProfile("user-123", { appColour: "#d5a0d8" })).appColour).toBe(
      "#d5a0d8",
    );
    // It goes into a stylesheet, so nothing but six lower-case digits may pass.
    for (const bad of ["#D5A0D8", "#d5a0d", "#d5a0d8;", '#d5a0d8"]{}', "#d5a0d8\n", 7]) {
      expect(() => appColourOrNull(bad)).toThrow("appColour must be");
    }
    expect((await service.updateProfile("user-123", { appColour: null })).appColour).toBeNull();
  });

  describe("the year plan's start month", () => {
    it("saves it, leaves it alone when absent, clears it with null and starts as null", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });
      expect((await service.getProfile("user-123")).yearStartMonth).toBeNull();
      const saved = await service.updateProfile("user-123", { yearStartMonth: 4 });
      expect(saved.yearStartMonth).toBe(4);
      const untouched = await service.updateProfile("user-123", { employmentType: "employed" });
      expect(untouched.yearStartMonth).toBe(4);
      const cleared = await service.updateProfile("user-123", { yearStartMonth: null });
      expect(cleared.yearStartMonth).toBeNull();
    });

    it("refuses anything but a month from 1 to 12", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });
      for (const yearStartMonth of [0, 13, 1.5]) {
        await expect(service.updateProfile("user-123", { yearStartMonth })).rejects.toThrow(
          /yearStartMonth must be a whole month from 1 to 12 or null/,
        );
      }
    });
  });

  describe("the hidden parts of Your year", () => {
    it("saves the list, leaves it alone when absent, clears it with null and starts as null", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });
      expect((await service.getProfile("user-123")).yourYearHidden).toBeNull();

      const saved = await service.updateProfile("user-123", { yourYearHidden: ["own", "years"] });
      expect(saved.yourYearHidden).toEqual(["own", "years"]);
      const untouched = await service.updateProfile("user-123", { employmentType: "employed" });
      expect(untouched.yourYearHidden).toEqual(["own", "years"]);
      const cleared = await service.updateProfile("user-123", { yourYearHidden: null });
      expect(cleared.yourYearHidden).toBeNull();
    });

    it("rejects a repeat, an unknown key or a non-array with a 400, saving nothing", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });
      mockUserProfileRepo.save.mockClear();
      // Bodies as they arrive over the wire: untyped JSON, so bad shapes reach the service.
      for (const body of [
        '{"yourYearHidden":["own","own"]}',
        '{"yourYearHidden":["goals"]}',
        '{"yourYearHidden":"own"}',
      ]) {
        await expect(service.updateProfile("user-123", JSON.parse(body))).rejects.toThrow(
          /yourYearHidden must be different known part keys or null/,
        );
      }
      expect(mockUserProfileRepo.save).not.toHaveBeenCalled();
    });
  });

  describe("Home's charts", () => {
    const line = newHomeChart("line", "a");

    it("saves each list, leaves it alone when absent, clears it with null and starts as null", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });
      expect(await service.getProfile("user-123")).toMatchObject({
        homeCharts: null,
        homeDefaultCharts: null,
      });

      const lists = { homeCharts: [line], homeDefaultCharts: ["datesAhead", "pie"] };
      const saved = await service.updateProfile("user-123", {
        homeCharts: [line],
        homeDefaultCharts: ["datesAhead", "pie"],
      });
      expect(saved).toMatchObject(lists);
      const untouched = await service.updateProfile("user-123", { employmentType: "employed" });
      expect(untouched).toMatchObject(lists);
      const cleared = await service.updateProfile("user-123", {
        homeCharts: null,
        homeDefaultCharts: null,
      });
      expect(cleared).toMatchObject({ homeCharts: null, homeDefaultCharts: null });
    });

    it("rejects what the contract refuses with a 400, saving nothing", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });
      mockUserProfileRepo.save.mockClear();
      const twice = JSON.stringify({ homeCharts: [line, line] });
      await expect(service.updateProfile("user-123", JSON.parse(twice))).rejects.toThrow(
        "homeCharts must be up to 12 charts or null",
      );
      await expect(
        service.updateProfile("user-123", JSON.parse('{"homeDefaultCharts":["line"]}')),
      ).rejects.toThrow("homeDefaultCharts must be different default chart keys or null");
      expect(mockUserProfileRepo.save).not.toHaveBeenCalled();
    });
  });

  describe("Home's order", () => {
    const homeLayout = [
      { key: "income", width: "full" as const },
      { key: "chart:a" },
      { key: "savings" },
    ];

    it("saves it, leaves it alone when absent, clears it with null and starts as null", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });
      expect(await service.getProfile("user-123")).toMatchObject({ homeLayout: null });
      expect(await service.updateProfile("user-123", { homeLayout })).toMatchObject({ homeLayout });
      const untouched = await service.updateProfile("user-123", { employmentType: "employed" });
      expect(untouched).toMatchObject({ homeLayout });
      const cleared = await service.updateProfile("user-123", { homeLayout: null });
      expect(cleared).toMatchObject({ homeLayout: null });
    });

    it("rejects what the contract refuses with a 400, saving nothing", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });
      mockUserProfileRepo.save.mockClear();
      await expect(
        service.updateProfile("user-123", { homeLayout: [{ key: "savings" }, { key: "savings" }] }),
      ).rejects.toThrow("homeLayout must be up to 200 different cards and charts, or null");
      expect(mockUserProfileRepo.save).not.toHaveBeenCalled();
    });
  });

  describe("quick actions", () => {
    it("saves up to four actions in the order sent, an empty pick, null clears, and absent leaves them", async () => {
      const row = { id: "profile-1", userId: "user-123" };
      mockUserProfileRepo.findOne.mockResolvedValue(row);

      const four: Array<QuickActionKey> = ["addSavingsAccount", "logWork", "addDebt", "checkIn"];
      const saved = await service.updateProfile("user-123", { quickActions: four });
      expect(at(mockUserProfileRepo.save.mock.calls, -1)[0]).toMatchObject({ quickActions: four });
      expect(saved.quickActions).toEqual(four);

      const untouched = await service.updateProfile("user-123", { employmentType: "employed" });
      expect(untouched.quickActions).toEqual(four);

      // An empty pick is a choice (show none), kept apart from null (the defaults).
      const none = await service.updateProfile("user-123", { quickActions: [] });
      expect(at(mockUserProfileRepo.save.mock.calls, -1)[0]).toMatchObject({ quickActions: [] });
      expect(none.quickActions).toEqual([]);

      const cleared = await service.updateProfile("user-123", { quickActions: null });
      expect(at(mockUserProfileRepo.save.mock.calls, -1)[0]).toMatchObject({ quickActions: null });
      expect(cleared.quickActions).toBeNull();
    });

    it("reads a profile that never chose quick actions as null", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });

      expect((await service.getProfile("user-123")).quickActions).toBeNull();
    });

    it("rejects five, a repeat, an unknown key or a non-array with a 400, saving nothing", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });
      mockUserProfileRepo.save.mockClear();

      // Bodies as they arrive over the wire: untyped JSON, so bad shapes reach the service.
      for (const body of [
        '{"quickActions":["addAccount","addExpense","logWork","checkIn","addDebt"]}',
        '{"quickActions":["checkIn","checkIn"]}',
        '{"quickActions":["addAccount","accounts"]}',
        '{"quickActions":["addAccount",3]}',
        '{"quickActions":"addAccount"}',
      ]) {
        await expect(service.updateProfile("user-123", JSON.parse(body))).rejects.toThrow(
          /quickActions must be up to 4 different known quick action keys or null/,
        );
      }
      expect(mockUserProfileRepo.save).not.toHaveBeenCalled();
    });
  });

  it("the profile does not carry the removed wellbeing questions switch (28 Nov 2026)", async () => {
    mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });
    expect("wellbeingQuestions" in (await service.getProfile("user-123"))).toBe(false);
  });

  describe("lazy profile creation", () => {
    it("getProfile recovers when a concurrent request created the profile (err.code)", async () => {
      const existing = { id: "profile-9", userId: "user-123", currency: "GBP" };
      mockUserProfileRepo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(existing);
      mockUserProfileRepo.save.mockRejectedValueOnce(uniqueViolation());

      const result = await service.getProfile("user-123");

      expect(result.id).toBe("profile-9");
      expect(result.userId).toBe("user-123");
      expect(mockUserProfileRepo.findOne).toHaveBeenCalledTimes(2);
    });

    it("recognises a TypeORM QueryFailedError via driverError.code", async () => {
      const existing = { id: "profile-9", userId: "user-123" };
      mockUserProfileRepo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(existing);
      mockUserProfileRepo.save.mockRejectedValueOnce(wrappedViolation());

      const result = await service.getProfile("user-123");

      expect(result.id).toBe("profile-9");
    });

    it("two concurrent getProfile calls resolve to the same profile id", async () => {
      let stored: Record<string, unknown> | null = null;
      mockUserProfileRepo.findOne.mockImplementation(async () => {
        await Promise.resolve();
        return stored;
      });
      mockUserProfileRepo.save.mockImplementation(async (entity: Record<string, unknown>) => {
        await Promise.resolve();
        if (stored) {
          throw wrappedViolation();
        }
        stored = { id: "profile-1", ...entity };
        return stored;
      });

      const [a, b] = await Promise.all([
        service.getProfile("user-123"),
        service.getProfile("user-123"),
      ]);

      expect(a.id).toBe("profile-1");
      expect(b.id).toBe("profile-1");
    });

    it("other save errors still propagate", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue(null);
      mockUserProfileRepo.save.mockRejectedValueOnce(
        Object.assign(new Error("connection lost"), { code: "08006" }),
      );

      await expect(service.getProfile("user-123")).rejects.toThrow("connection lost");
      expect(mockUserProfileRepo.findOne).toHaveBeenCalledTimes(1);
    });

    it("rethrows the violation when the row still cannot be re-read", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue(null);
      mockUserProfileRepo.save.mockRejectedValueOnce(uniqueViolation());

      await expect(service.getProfile("user-123")).rejects.toThrow("duplicate key");
    });

    it("updateProfile recovers from a concurrent create and applies the update", async () => {
      const existing = { id: "profile-9", userId: "user-123", currency: "GBP" };
      mockUserProfileRepo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(existing);
      mockUserProfileRepo.save
        .mockRejectedValueOnce(uniqueViolation())
        .mockImplementationOnce((entity: Record<string, unknown>) => Promise.resolve(entity));

      const result = await service.updateProfile("user-123", { employmentType: "employed" });

      expect(result.id).toBe("profile-9");
      expect(result.employmentType).toBe("employed");
    });

    it("updateChecklist recovers from a concurrent create", async () => {
      const existing = { id: "profile-9", userId: "user-123", setupChecklistCompletedSteps: [] };
      mockUserProfileRepo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(existing);
      mockUserProfileRepo.save
        .mockRejectedValueOnce(uniqueViolation())
        .mockImplementationOnce((entity: Record<string, unknown>) => Promise.resolve(entity));

      const result = await service.updateChecklist("user-123", {
        step: "profile",
        completed: true,
      });

      expect(result.setupChecklistCompletedSteps).toEqual(["profile"]);
    });
  });

  it("delegates name updates to the UserIdentityAdapter seam", async () => {
    mockUserProfileRepo.findOne.mockResolvedValueOnce({
      userId: "user-123",
      firstName: "Jane",
      lastName: "Doe",
    });

    await service.updateProfile("user-123", { firstName: "Janet", lastName: "Smith" });

    expect(identityAdapter.updatedNames).toEqual([
      { userId: "user-123", firstName: "Janet", lastName: "Smith" },
    ]);
  });

  it("sends the reset to the caller's own email, never a supplied one", async () => {
    identityAdapter.emails.set("user-123", "me@example.com");
    // oxlint-disable-next-line quality/no-reflect-apply -- passes an email the signature does not take, to prove it is ignored.
    const res = await Reflect.apply(service.sendPasswordReset, service, ["user-123", "victim@x"]);

    expect(res).toEqual({ success: true });
    expect(identityAdapter.resetEmails).toEqual(["me@example.com"]);
  });

  it("fails (503) when the user's email cannot be resolved", async () => {
    await expect(service.sendPasswordReset("nobody")).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(identityAdapter.resetEmails).toEqual([]);
  });

  it("fails (503) with a generic message when the identity provider throws, logging only class and code", async () => {
    vi.spyOn(identityAdapter, "getUserEmail").mockRejectedValue(
      Object.assign(new Error("secret@pii.com not found"), { code: "entity_not_found" }),
    );
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
    const err: unknown = await service
      .sendPasswordReset("user-123")
      .catch((error: unknown) => error);
    expect(err).toBeInstanceOf(ServiceUnavailableException);
    if (!(err instanceof ServiceUnavailableException)) {
      throw new Error("expected a ServiceUnavailableException");
    }

    expect(JSON.stringify(err.getResponse())).not.toContain("pii.com");
    const logged = warn.mock.calls.flat().join(" ");
    expect(logged).toContain("entity_not_found");
    expect(logged).not.toContain("pii.com");
    warn.mockRestore();
  });

  it("fails (503) when sending the reset throws", async () => {
    identityAdapter.emails.set("user-123", "me@example.com");
    vi.spyOn(identityAdapter, "sendPasswordReset").mockRejectedValue(new Error("boom me@x"));
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
    await expect(service.sendPasswordReset("user-123")).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    warn.mockRestore();
  });

  describe("every profile read and write is scoped to the caller", () => {
    type Row = Record<string, unknown>;
    /** A findOne over `table` that honours `where`, as the database would. */
    const findOneOver =
      (table: Array<Row>) =>
      async (options?: { where?: Row }): Promise<Row | null> =>
        table.find((row) =>
          Object.entries(options?.where ?? {}).every(([key, value]) => row[key] === value),
        ) ?? null;
    // Another user's row sits first, so a lookup that dropped the owner filter would return it.
    const theirs = (): Row => ({ id: "profile-theirs", userId: "user-999", currency: "USD" });

    it("re-reads the caller's own row after losing the first-insert race", async () => {
      const table = [theirs()];
      mockUserProfileRepo.findOne.mockImplementation(findOneOver(table));
      mockUserProfileRepo.save.mockImplementationOnce(async () => {
        // The concurrent request's insert lands first; this one hits the unique user_id.
        table.push({ id: "profile-own", userId: "user-123", currency: "GBP" });
        throw Object.assign(new Error("duplicate key"), { code: "23505" });
      });

      const result = await service.getProfile("user-123");

      expect(result).toMatchObject({ id: "profile-own", userId: "user-123" });
    });

    it("claims, reads and writes only the caller's row on a conditional update", async () => {
      const table = [theirs(), { id: "profile-own", userId: "user-123", currency: "GBP" }];
      const qb = {
        update: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue({ affected: 1 }),
      };
      const scoped = {
        createQueryBuilder: vi.fn().mockReturnValue(qb),
        findOne: vi.fn(findOneOver(table)),
        save: vi.fn(async (row: Row) => row),
      };
      Object.assign(mockUserProfileRepo, {
        manager: {
          transaction: async (work: (em: unknown) => Promise<unknown>) =>
            work({ getRepository: () => scoped }),
        },
      });

      const result = await service.updateProfile(
        "user-123",
        { employmentType: "employed" },
        undefined,
        new Date("2026-11-20T09:00:00.000Z"),
      );

      expect(result).toMatchObject({
        id: "profile-own",
        userId: "user-123",
        employmentType: "employed",
      });
      expect(table[0]).toEqual(theirs());
      // The version claim is an UPDATE: its owner filter is the tenancy contract.
      const [clause, params] = qb.where.mock.calls[0] ?? [];
      expect(clause).toContain('"user_id" = :user_id');
      expect(params).toMatchObject({ user_id: "user-123" });
    });

    it("refuses a reset for an erased account before anything is touched", async () => {
      const guarded = build({ accountDeletion: { isErased: vi.fn().mockResolvedValue(true) } });
      await expect(guarded.resetFinancialData("user-gone")).rejects.toThrow(
        "This account has been deleted.",
      );
      expect(mockDataSource.transaction).not.toHaveBeenCalled();
      expect(mockUserProfileRepo.save).not.toHaveBeenCalled();
    });

    it("re-checks isErased inside the reset transaction with the transaction manager", async () => {
      const isErased = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
      const guarded = build({ accountDeletion: { isErased } });
      await expect(guarded.resetFinancialData("user-raced")).rejects.toThrow(
        "This account has been deleted.",
      );
      expect(isErased).toHaveBeenCalledTimes(2);
      expect(isErased.mock.calls[1]?.[1]).toBeDefined();
      expect(mockUserProfileRepo.save).not.toHaveBeenCalled();
    });
  });

  describe("reset with a migration before-image table that was never created", () => {
    it("skips that table instead of failing the reset", async () => {
      mockUserProfileRepo.findOne.mockResolvedValueOnce({ id: "profile-9", userId: "user-123" });
      // to_regclass answers null for a missing table, and a DELETE on it would fail in Postgres.
      mockUserProfileRepo.query.mockImplementation(async (sql: string) => {
        if (sql.startsWith("SELECT")) {
          return [{ t: null }];
        }
        throw new Error("relation does not exist");
      });

      await expect(service.resetFinancialData("user-123")).resolves.toMatchObject({
        success: true,
      });
    });
  });

  describe("name sync with the identity provider", () => {
    it("sends the saved first name when only the last name changes", async () => {
      mockUserProfileRepo.findOne.mockResolvedValueOnce({
        userId: "user-123",
        firstName: "Jane",
        lastName: "Doe",
      });
      await service.updateProfile("user-123", { lastName: "Smith" });
      expect(identityAdapter.updatedNames).toEqual([
        { userId: "user-123", firstName: "Jane", lastName: "Smith" },
      ]);
    });

    it("sends the saved last name when only the first name changes", async () => {
      mockUserProfileRepo.findOne.mockResolvedValueOnce({
        userId: "user-123",
        firstName: "Jane",
        lastName: "Doe",
      });
      await service.updateProfile("user-123", { firstName: "Janet" });
      expect(identityAdapter.updatedNames).toEqual([
        { userId: "user-123", firstName: "Janet", lastName: "Doe" },
      ]);
    });
  });

  describe("fields an update saves", () => {
    beforeEach(() => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });
    });

    it("saves a sent picture and rental income", async () => {
      const result = await service.updateProfile("user-123", {
        avatarUrl: "data:image/png;base64,AAAA",
        rentalIncomeMonthly: 500,
      });
      expect(result).toMatchObject({
        avatarUrl: "data:image/png;base64,AAAA",
        rentalIncomeMonthly: 500,
      });
    });

    it("saves the custom budget categories, and a non-list clears them", async () => {
      const saved = await service.updateProfile("user-123", {
        customBudgetCategories: ["holidays", "gifts"],
      });
      expect(saved.customBudgetCategories).toEqual(["holidays", "gifts"]);
      const cleared = await service.updateProfile("user-123", {
        customBudgetCategories: null,
      } as never);
      expect(cleared.customBudgetCategories).toEqual([]);
    });

    it("accepts the category limits exactly and refuses one over either", async () => {
      // At the limits: MAX categories, each MAX characters long.
      const atLimit = Array.from({ length: MAX_CUSTOM_BUDGET_CATEGORIES }, (_, i) =>
        `${i}`.padStart(MAX_BUDGET_CATEGORY_NAME_LENGTH, "c"),
      );
      const saved = await service.updateProfile("user-123", { customBudgetCategories: atLimit });
      expect(saved.customBudgetCategories).toHaveLength(MAX_CUSTOM_BUDGET_CATEGORIES);

      const refusals = [
        [...atLimit, "one more"],
        ["c".repeat(MAX_BUDGET_CATEGORY_NAME_LENGTH + 1)],
        [42],
      ];
      for (const customBudgetCategories of refusals) {
        await expect(
          service.updateProfile("user-123", { customBudgetCategories } as never),
        ).rejects.toBeInstanceOf(BadRequestException);
      }
    });
  });

  describe("checklist changes", () => {
    it("returns the caller's email with a dismissal, and null without one", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({ id: "profile-1", userId: "user-123" });
      const email = ["person", "example.test"].join("@");
      const withEmail = await service.updateChecklist("user-123", { dismissed: true }, email);
      expect(withEmail.email).toBe(email);
      const without = await service.updateChecklist("user-123", { dismissed: true });
      expect(without.email).toBeNull();
    });

    it("leaves the list as it is when a step that was never done is marked not done", async () => {
      mockUserProfileRepo.findOne.mockResolvedValue({
        id: "profile-1",
        userId: "user-123",
        setupChecklistCompletedSteps: ["profile", "accounts"],
      });
      const result = await service.updateChecklist("user-123", {
        step: "budget",
        completed: false,
      });
      expect(result.setupChecklistCompletedSteps).toEqual(["profile", "accounts"]);
    });
  });

  describe("getEmail", () => {
    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    it("prefers WorkOS's address to the token's, which is the old one after a change", async () => {
      const claimEmail = ["claim", "example.com"].join("@");
      const storedEmail = ["changed", "example.com"].join("@");
      identityAdapter.emails.set("user-123", storedEmail);
      await expect(service.getEmail("user-123", claimEmail)).resolves.toBe(storedEmail);
    });

    it("falls back to the trimmed token claim when WorkOS has none or cannot answer", async () => {
      const claimEmail = ["claim", "example.com"].join("@");
      await expect(service.getEmail("user-missing", `  ${claimEmail}  `)).resolves.toBe(claimEmail);
      vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
      vi.spyOn(identityAdapter, "getUserEmail").mockRejectedValueOnce(new Error("down"));
      await expect(service.getEmail("user-123", claimEmail)).resolves.toBe(claimEmail);
    });

    it("resolves and trims via the identity adapter when the token claim is absent or blank, clearing the timer", async () => {
      const storedEmail = ["person", "example.com"].join("@");
      identityAdapter.emails.set("user-123", `  ${storedEmail}  `);
      const getUserEmail = vi.spyOn(identityAdapter, "getUserEmail");
      const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout");
      const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

      await expect(service.getEmail("user-123")).resolves.toBe(storedEmail);
      expect(setTimeoutSpy).toHaveBeenCalledTimes(1);
      const timerId = setTimeoutSpy.mock.results[0]?.value;
      expect(timerId).toBeDefined();
      expect(clearTimeoutSpy).toHaveBeenCalledWith(timerId);

      await expect(service.getEmail("user-123", "   ")).resolves.toBe(storedEmail);
      expect(getUserEmail).toHaveBeenCalledTimes(2);
      expect(getUserEmail).toHaveBeenCalledWith("user-123");

      identityAdapter.emails.set("user-123", "   ");
      await expect(service.getEmail("user-123")).resolves.toBeNull();
    });

    it("returns null without warning or calling WorkOS when userId is empty or no email exists", async () => {
      const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
      const getUserEmail = vi.spyOn(identityAdapter, "getUserEmail");

      await expect(service.getEmail("")).resolves.toBeNull();
      expect(getUserEmail).not.toHaveBeenCalled();

      await expect(service.getEmail("user-missing")).resolves.toBeNull();
      expect(warn).not.toHaveBeenCalled();
    });

    it("returns null and logs only error class/code/status (never email or userId) when WorkOS throws", async () => {
      const sampleEmail = ["secret.person", "example.com"].join("@");
      const sampleSub = ["user", "01SECRETID"].join("_");
      const err = Object.assign(new Error(`WorkOS failed for ${sampleSub} (${sampleEmail})`), {
        name: "HttpClientError",
        code: "ECONNRESET",
        status: 502,
      });
      vi.spyOn(identityAdapter, "getUserEmail").mockRejectedValueOnce(err);
      const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
      const log = vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
      const errorLog = vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);

      await expect(service.getEmail(sampleSub)).resolves.toBeNull();

      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(
        "Account email lookup failed: HttpClientError code=ECONNRESET status=502",
      );
      expect(log).not.toHaveBeenCalled();
      expect(errorLog).not.toHaveBeenCalled();
      const logged = warn.mock.calls.map((c) => JSON.stringify(c)).join("\n");
      expect(logged).not.toContain(sampleEmail);
      expect(logged).not.toContain(sampleSub);
    });

    it("omits empty code strings and non-numeric status values from error logs", async () => {
      const err = Object.assign(new Error("boom"), { code: "", status: "502" });
      vi.spyOn(identityAdapter, "getUserEmail").mockRejectedValueOnce(err);
      const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);

      await expect(service.getEmail("user-123")).resolves.toBeNull();

      expect(warn).toHaveBeenCalledWith("Account email lookup failed: Error");
    });

    it("never leaks a non-Error thrown string containing the sample address", async () => {
      const sampleEmail = ["secret.person", "example.com"].join("@");
      const sampleSub = ["user", "01SECRETID"].join("_");
      vi.spyOn(identityAdapter, "getUserEmail").mockRejectedValueOnce(
        `raw failure for ${sampleEmail}`,
      );
      const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);

      await expect(service.getEmail(sampleSub)).resolves.toBeNull();

      expect(warn).toHaveBeenCalledWith("Account email lookup failed: string");
      const logged = warn.mock.calls.map((c) => JSON.stringify(c)).join("\n");
      expect(logged).not.toContain(sampleEmail);
      expect(logged).not.toContain(sampleSub);
    });

    it("returns null on timeout using fake timers and logs TimeoutError without leaking PII", async () => {
      vi.useFakeTimers();
      const sampleEmail = ["slow.person", "example.com"].join("@");
      const sampleSub = ["user", "01TIMEOUTID"].join("_");
      let rejectLate!: (reason: unknown) => void;
      vi.spyOn(identityAdapter, "getUserEmail").mockImplementationOnce(
        () =>
          new Promise<string | null>((_resolve, reject) => {
            rejectLate = reject;
          }),
      );
      const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);

      let settled = false;
      const promise = service.getEmail(sampleSub).then((res) => {
        settled = true;
        return res;
      });

      await vi.advanceTimersByTimeAsync(EMAIL_LOOKUP_TIMEOUT_MS - 1);
      expect(settled).toBe(false);

      await vi.advanceTimersByTimeAsync(1);
      expect(settled).toBe(true);
      await expect(promise).resolves.toBeNull();

      vi.useRealTimers();
      const onUnhandled = vi.fn();
      process.on("unhandledRejection", onUnhandled);
      try {
        // Late rejection after timeout must be caught cleanly.
        rejectLate(new Error(`late failure ${sampleEmail}`));
        await new Promise((resolve) => {
          setImmediate(resolve);
        });
        expect(onUnhandled).not.toHaveBeenCalled();
      } finally {
        process.off("unhandledRejection", onUnhandled);
      }

      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith("Account email lookup failed: TimeoutError");
      const logged = warn.mock.calls.map((c) => JSON.stringify(c)).join("\n");
      expect(logged).not.toContain(sampleEmail);
      expect(logged).not.toContain(sampleSub);
    });
  });
});
