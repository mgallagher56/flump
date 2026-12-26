import "reflect-metadata";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import { DataSource } from "typeorm";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { AuthGuard } from "../auth/auth.guard";
import { RecentLoginGuard } from "../auth/recent-login";
import { BetaAdminGuard } from "../beta/beta-admin.guard";
import { FLUMP_SWITCHES } from "../product/feature-flags";
import { FeatureStatesService } from "./feature-states.service";
import { FeaturesAdminController } from "./features-admin.controller";
import { FeaturesPublicController, PUBLIC_FEATURES_MAX_AGE_SECONDS } from "./features.controller";

function guardsOf(target: object): Array<unknown> {
  const value: unknown = Reflect.getMetadata(GUARDS_METADATA, target);
  return Array.isArray(value) ? value : [];
}

describe("features controllers", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  // BetaAdminGuard's own 404 for a non-admin is tested in beta-admin.guard.spec.ts.
  it("the admin routes need a signed-in caller and the admin gate", () => {
    expect(guardsOf(FeaturesAdminController)).toEqual([AuthGuard, BetaAdminGuard]);
  });

  it("each admin change needs a recent sign-in, and reading the list does not", () => {
    const { list, setState, addReview, removeReview } = FeaturesAdminController.prototype;
    for (const change of [setState, addReview, removeReview]) {
      expect(guardsOf(change)).toEqual([RecentLoginGuard]);
    }
    expect(guardsOf(list)).toEqual([]);
  });

  it("the public list needs no sign-in, is cacheable and lists area keys only", async () => {
    expect(guardsOf(FeaturesPublicController)).toEqual([]);
    const states = new FeatureStatesService(new DataSource({ type: "postgres" }), FLUMP_SWITCHES);
    vi.spyOn(states, "onForEveryone").mockResolvedValue(["pay", "budget"]);
    const setHeader = vi.fn();
    const body = await new FeaturesPublicController(states).list(
      Object.assign(Object.create(null), { setHeader }),
    );
    expect(body).toEqual({ features: ["pay", "budget"] });
    expect(setHeader).toHaveBeenCalledWith(
      "Cache-Control",
      `public, max-age=${PUBLIC_FEATURES_MAX_AGE_SECONDS}`,
    );
  });
});
