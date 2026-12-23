import type {
  UpdateHouseholdIncomeComparisonSharingRequest,
  UpdateHouseholdRetirementSharingRequest,
  UpdateHouseholdRetirementTargetRequest,
  UpdateHouseholdSharedAccountRequest,
  UpdateHouseholdSharedBudgetLineRequest,
} from "@flump/api-contract";
import { RequestMethod } from "@nestjs/common";
import { HTTP_CODE_METADATA, METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants";
import { describe, expect, it, vi } from "vite-plus/test";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { HouseholdController } from "./household.controller";
import type { HouseholdService } from "./household.service";

const ACCOUNT = "22222222-2222-4222-8222-222222222222";
const req: AuthenticatedRequest = Object.assign(Object.create(null), {
  user: { id: "user_caller" },
});

const controllerWith = () => {
  const mocks = {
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
