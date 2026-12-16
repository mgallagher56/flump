import "reflect-metadata";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import { describe, expect, it } from "vite-plus/test";
import { AuthGuard } from "../auth/auth.guard";
import { BetaAdminGuard } from "../beta/beta-admin.guard";
import { FeaturesAdminController } from "./features-admin.controller";

function guardsOf(target: abstract new (...args: Array<never>) => object): Array<unknown> {
  const value: unknown = Reflect.getMetadata(GUARDS_METADATA, target);
  return Array.isArray(value) ? value : [];
}

describe("features controllers", () => {
  // BetaAdminGuard's own 404 for a non-admin is tested in beta-admin.guard.spec.ts.
  it("the admin routes need a signed-in caller and the admin gate", () => {
    expect(guardsOf(FeaturesAdminController)).toEqual([AuthGuard, BetaAdminGuard]);
  });
});
