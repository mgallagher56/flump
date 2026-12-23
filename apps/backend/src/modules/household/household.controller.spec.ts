import type {
  UpdateHouseholdIncomeComparisonSharingRequest,
  UpdateHouseholdRetirementSharingRequest,
  UpdateHouseholdRetirementTargetRequest,
  UpdateHouseholdSharedAccountRequest,
  UpdateHouseholdSharedBudgetLineRequest,
} from "@flump/api-contract";
import { RequestMethod } from "@nestjs/common";
import {
  GUARDS_METADATA,
  HTTP_CODE_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
} from "@nestjs/common/constants";
import { ExecutionContextHost } from "@nestjs/core/helpers/execution-context-host";
import { describe, expect, it, vi } from "vite-plus/test";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { RecentLoginGuard } from "../../auth/recent-login";
import { HouseholdController } from "./household.controller";
import type { HouseholdService } from "./household.service";

const ACCOUNT = "22222222-2222-4222-8222-222222222222";
/** The caller, who signed in this many minutes ago, or with a token that does not say when. */
const signedIn = (minutesAgo: number | null): AuthenticatedRequest => {
  const request: AuthenticatedRequest = Object.assign(Object.create(null), {
    user: {
      id: "user_caller",
      authTime: minutesAgo === null ? undefined : Date.now() / 1000 - minutesAgo * 60,
    },
  });
  return request;
};
const req = signedIn(0);

const controllerWith = () => {
  const mocks = {
    createInvitation: vi.fn(async () => ({ token: "t", expiresAt: "2026-12-25T00:00:00.000Z" })),
    cancelInvitation: vi.fn(async () => ({ success: true })),
    previewInvitation: vi.fn(async () => ({ shares: [] })),
    acceptInvitation: vi.fn(async () => ({ status: "joined" })),
    leave: vi.fn(async () => ({ success: true })),
    updateSharedAccountPast: vi.fn(async (_u: string, accountId: unknown, past: unknown) => ({
      accountId,
      includesPast: past,
    })),
    updateSharedAccount: vi.fn(async (_u: string, accountId: unknown, shared: unknown) => ({
      accountId,
      shared,
    })),
    view: vi.fn(async () => ({
      accounts: [],
      netWorth: { netWorth: 0, totalAssets: 0, totalLiabilities: 0 },
    })),
    updateRetirementSharing: vi.fn(async (_u: string, shares: unknown) => ({
      sharesRetirementEstimate: shares,
    })),
    updateRetirementTarget: vi.fn(async (_u: string, yearlyGbp: unknown) => ({ yearlyGbp })),
    retirement: vi.fn(async () => ({ members: [], combined: null, target: null })),
    updateIncomeComparisonSharing: vi.fn(async (_u: string, shares: unknown) => ({
      sharesIncomeComparison: shares,
    })),
    childBenefitCharge: vi.fn(async () => ({ higherIncome: null, taxYear: "2026/27" })),
    updateSharedBudgetLine: vi.fn(async (_u: string, line: unknown, shared: unknown) => ({
      line,
      shared,
    })),
    budget: vi.fn(async () => ({ lines: [] })),
    checkIn: vi.fn(async () => ({ month: "2026-12", accounts: [], matches: [] })),
    updateAccountMatch: vi.fn(async (_id: string, accountId: string, ref: string | null) => ({
      accountId,
      ref,
    })),
  };
  const service: HouseholdService = Object.assign(Object.create(null), mocks);
  return {
    service: mocks,
    controller: new HouseholdController(service),
  };
};

const route = (name: keyof HouseholdController) => {
  const handler = HouseholdController.prototype[name];
  return {
    path: Reflect.getMetadata(PATH_METADATA, handler),
    method: Reflect.getMetadata(METHOD_METADATA, handler),
    code: Reflect.getMetadata(HTTP_CODE_METADATA, handler),
  };
};

describe("HouseholdController per-item sharing and the view (E34 C4)", () => {
  it("POST /household/shared-accounts answers 200 and acts for the signed-in caller only", async () => {
    expect(route("updateSharedAccount")).toEqual({
      path: "shared-accounts",
      method: RequestMethod.POST,
      code: 200,
    });
    const { controller, service } = controllerWith();
    await expect(
      controller.updateSharedAccount(req, { accountId: ACCOUNT, shared: true }),
    ).resolves.toEqual({ accountId: ACCOUNT, shared: true });
    expect(service.updateSharedAccount).toHaveBeenCalledWith("user_caller", ACCOUNT, true);
  });

  it("passes `shared` on as sent, never turned into false, for the service to refuse", async () => {
    const { controller, service } = controllerWith();
    for (const shared of ["true", 1, null, undefined, false]) {
      // A body as the wire may send it, before the contract check.
      const body: UpdateHouseholdSharedAccountRequest = Object.assign(Object.create(null), {
        accountId: ACCOUNT,
        shared,
      });
      await controller.updateSharedAccount(req, body);
    }
    expect(service.updateSharedAccount.mock.calls.map((c) => c[2])).toEqual([
      "true",
      1,
      null,
      undefined,
      false,
    ]);
  });

  it("a body with no account id passes none on, for the service to refuse", async () => {
    const { controller, service } = controllerWith();
    const body: UpdateHouseholdSharedAccountRequest = Object.create(null);
    await controller.updateSharedAccount(req, body);
    expect(service.updateSharedAccount).toHaveBeenCalledWith("user_caller", undefined, undefined);
  });

  it("GET /household/view answers 200 for the signed-in caller", async () => {
    expect(route("view")).toEqual({ path: "view", method: RequestMethod.GET, code: 200 });
    const { controller, service } = controllerWith();
    await controller.view(req);
    expect(service.view).toHaveBeenCalledWith("user_caller");
  });
});

describe("HouseholdController retirement for two (E34 C6)", () => {
  it("POST /household/retirement-sharing answers 200 for the caller, `shares` passed on as sent", async () => {
    expect(route("updateRetirementSharing")).toEqual({
      path: "retirement-sharing",
      method: RequestMethod.POST,
      code: 200,
    });
    const { controller, service } = controllerWith();
    await expect(controller.updateRetirementSharing(req, { shares: true })).resolves.toEqual({
      sharesRetirementEstimate: true,
    });
    for (const shares of ["true", null, undefined]) {
      const body: UpdateHouseholdRetirementSharingRequest = Object.assign(Object.create(null), {
        shares,
      });
      await controller.updateRetirementSharing(req, body);
    }
    expect(service.updateRetirementSharing.mock.calls).toEqual([
      ["user_caller", true],
      ["user_caller", "true"],
      ["user_caller", null],
      ["user_caller", undefined],
    ]);
  });

  it("POST /household/retirement-target answers 200 for the caller, the figure passed on as sent", async () => {
    expect(route("updateRetirementTarget")).toEqual({
      path: "retirement-target",
      method: RequestMethod.POST,
      code: 200,
    });
    const { controller, service } = controllerWith();
    await controller.updateRetirementTarget(req, { yearlyGbp: 40_000 });
    await controller.updateRetirementTarget(req, { yearlyGbp: null });
    const empty: UpdateHouseholdRetirementTargetRequest = Object.create(null);
    await controller.updateRetirementTarget(req, empty);
    expect(service.updateRetirementTarget.mock.calls).toEqual([
      ["user_caller", 40_000],
      ["user_caller", null],
      ["user_caller", undefined],
    ]);
  });

  it("GET /household/retirement answers 200 for the signed-in caller", async () => {
    expect(route("retirement")).toEqual({
      path: "retirement",
      method: RequestMethod.GET,
      code: 200,
    });
    const { controller, service } = controllerWith();
    await controller.retirement(req);
    expect(service.retirement).toHaveBeenCalledWith("user_caller");
  });
});

describe("HouseholdController the Child Benefit charge for two (E34 C6)", () => {
  it("POST /household/income-comparison-sharing answers 200 for the caller, `shares` passed on as sent", async () => {
    expect(route("updateIncomeComparisonSharing")).toEqual({
      path: "income-comparison-sharing",
      method: RequestMethod.POST,
      code: 200,
    });
    const { controller, service } = controllerWith();
    await expect(controller.updateIncomeComparisonSharing(req, { shares: true })).resolves.toEqual({
      sharesIncomeComparison: true,
    });
    const body: UpdateHouseholdIncomeComparisonSharingRequest = Object.assign(Object.create(null), {
      shares: "false",
    });
    await controller.updateIncomeComparisonSharing(req, body);
    expect(service.updateIncomeComparisonSharing.mock.calls).toEqual([
      ["user_caller", true],
      ["user_caller", "false"],
    ]);
  });

  it("GET /household/child-benefit-charge answers 200 for the signed-in caller", async () => {
    expect(route("childBenefitCharge")).toEqual({
      path: "child-benefit-charge",
      method: RequestMethod.GET,
      code: 200,
    });
    const { controller, service } = controllerWith();
    await expect(controller.childBenefitCharge(req)).resolves.toEqual({
      higherIncome: null,
      taxYear: "2026/27",
    });
    expect(service.childBenefitCharge).toHaveBeenCalledWith("user_caller");
  });
});

describe("HouseholdController the shared budget (E34 C5)", () => {
  it("POST /household/shared-budget-lines answers 200 for the caller, the body passed on as sent", async () => {
    expect(route("updateSharedBudgetLine")).toEqual({
      path: "shared-budget-lines",
      method: RequestMethod.POST,
      code: 200,
    });
    const { controller, service } = controllerWith();
    await controller.updateSharedBudgetLine(req, { line: "housing", shared: true });
    const asSent: UpdateHouseholdSharedBudgetLineRequest = Object.assign(Object.create(null), {
      line: ACCOUNT,
      shared: "true",
    });
    await controller.updateSharedBudgetLine(req, asSent);
    expect(service.updateSharedBudgetLine.mock.calls).toEqual([
      ["user_caller", "housing", true],
      ["user_caller", ACCOUNT, "true"],
    ]);
  });

  it("GET /household/budget answers 200 for the signed-in caller", async () => {
    expect(route("budget")).toEqual({ path: "budget", method: RequestMethod.GET, code: 200 });
    const { controller, service } = controllerWith();
    await controller.budget(req);
    expect(service.budget).toHaveBeenCalledWith("user_caller");
  });
});

/**
 * The two that count towards a small allowance are refused by a guard: Nest runs guards before the
 * limits are counted, so being asked to sign in again never uses up a try.
 */
const passGuards = (name: "createInvitation" | "acceptInvitation", r: AuthenticatedRequest) => {
  const guards: unknown = Reflect.getMetadata(GUARDS_METADATA, HouseholdController.prototype[name]);
  expect(guards).toEqual([RecentLoginGuard]);
  new RecentLoginGuard().canActivate(new ExecutionContextHost([r]));
};

describe("HouseholdController: starting to share needs a recent sign-in, stopping never does", () => {
  const TOKEN = { token: "a".repeat(43) };
  type Mocks = ReturnType<typeof controllerWith>["service"];
  /** The refusal is thrown at once, so each call is async to give it as a rejection. */
  const STARTS: Array<
    [keyof Mocks, (c: HouseholdController, r: AuthenticatedRequest) => Promise<object>]
  > = [
    [
      "createInvitation",
      async (c, r) => {
        passGuards("createInvitation", r);
        return c.createInvitation(r);
      },
    ],
    [
      "acceptInvitation",
      async (c, r) => {
        passGuards("acceptInvitation", r);
        return c.acceptInvitation(r, TOKEN);
      },
    ],
    [
      "updateSharedAccount",
      async (c, r) => c.updateSharedAccount(r, { accountId: ACCOUNT, shared: true }),
    ],
    [
      "updateSharedAccountPast",
      async (c, r) => c.updateSharedAccountPast(r, { accountId: ACCOUNT, includesPast: true }),
    ],
    [
      "updateSharedBudgetLine",
      async (c, r) => c.updateSharedBudgetLine(r, { line: ACCOUNT, shared: true }),
    ],
    ["updateRetirementSharing", async (c, r) => c.updateRetirementSharing(r, { shares: true })],
    [
      "updateIncomeComparisonSharing",
      async (c, r) => c.updateIncomeComparisonSharing(r, { shares: true }),
    ],
  ];
  const STOPS: typeof STARTS = [
    ["cancelInvitation", async (c, r) => c.cancelInvitation(r)],
    ["previewInvitation", async (c, r) => c.previewInvitation(r, TOKEN)],
    ["leave", async (c, r) => c.leave(r)],
    [
      "updateSharedAccount",
      async (c, r) => c.updateSharedAccount(r, { accountId: ACCOUNT, shared: false }),
    ],
    [
      "updateSharedAccountPast",
      async (c, r) => c.updateSharedAccountPast(r, { accountId: ACCOUNT, includesPast: false }),
    ],
    [
      "updateSharedBudgetLine",
      async (c, r) => c.updateSharedBudgetLine(r, { line: ACCOUNT, shared: false }),
    ],
    ["updateRetirementSharing", async (c, r) => c.updateRetirementSharing(r, { shares: false })],
    [
      "updateIncomeComparisonSharing",
      async (c, r) => c.updateIncomeComparisonSharing(r, { shares: false }),
    ],
  ];

  it.each(STARTS)(
    "%s on: 403 after 16 minutes or with no sign-in time, nothing done",
    async (name, call) => {
      for (const old of [signedIn(16), signedIn(null)]) {
        const { controller, service } = controllerWith();
        await expect(call(controller, old)).rejects.toMatchObject({
          status: 403,
          response: { error: "recent_login_required" },
        });
        expect(service[name]).not.toHaveBeenCalled();
      }
      const { controller, service } = controllerWith();
      await call(controller, signedIn(14));
      expect(service[name]).toHaveBeenCalledTimes(1);
    },
  );

  it.each(STOPS)("%s off, cancel, look or leave: never asks", async (name, call) => {
    const { controller, service } = controllerWith();
    await call(controller, signedIn(null));
    expect(service[name]).toHaveBeenCalledTimes(1);
  });

  it("POST /household/shared-accounts/past-balances answers 200 for the caller, the body passed on as sent", async () => {
    expect(route("updateSharedAccountPast")).toEqual({
      path: "shared-accounts/past-balances",
      method: RequestMethod.POST,
      code: 200,
    });
    const { controller, service } = controllerWith();
    await controller.updateSharedAccountPast(req, { accountId: ACCOUNT, includesPast: true });
    expect(service.updateSharedAccountPast).toHaveBeenCalledWith("user_caller", ACCOUNT, true);
  });
});

describe("HouseholdController the shared check-in (E34 C5)", () => {
  it("GET /household/check-in answers 200 for the signed-in caller", async () => {
    expect(route("checkIn")).toEqual({ path: "check-in", method: RequestMethod.GET, code: 200 });
    const { controller, service } = controllerWith();
    await controller.checkIn(req);
    expect(service.checkIn).toHaveBeenCalledWith("user_caller");
  });

  it("POST /household/account-matches answers 200 for the caller, the body passed on as sent", async () => {
    expect(route("updateAccountMatch")).toEqual({
      path: "account-matches",
      method: RequestMethod.POST,
      code: 200,
    });
    const { controller, service } = controllerWith();
    await controller.updateAccountMatch(req, { accountId: ACCOUNT, ref: null });
    expect(service.updateAccountMatch).toHaveBeenCalledWith("user_caller", ACCOUNT, null);
  });
});
