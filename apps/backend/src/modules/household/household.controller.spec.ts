import type { UpdateHouseholdSharedAccountRequest } from "@flump/api-contract";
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
