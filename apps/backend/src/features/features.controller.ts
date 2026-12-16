import type { FeatureListResponse, PublicFeatureListResponse } from "@flump/api-contract";
import { Controller, Get, HttpCode, Req, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { AuthGuard } from "../auth/auth.guard";
import type { AuthenticatedRequest } from "../auth/authenticated-request";
import { FeatureStatesService } from "./feature-states.service";

/**
 * How long a cache may keep the public list. The backend's own read is reused for 30 seconds, so a
 * change reaches a public reader within about 90 seconds.
 */
export const PUBLIC_FEATURES_MAX_AGE_SECONDS = 60;

/** `features.list`: the rollout flags on for the caller. The web and phone apps show only these. */
@Controller()
@UseGuards(AuthGuard)
export class FeaturesController {
  constructor(private readonly features: FeatureStatesService) {}

  @Get("features")
  @HttpCode(200)
  async list(@Req() req: AuthenticatedRequest): Promise<FeatureListResponse> {
    return { features: await this.features.enabledFor(req.user.id) };
  }
}

/**
 * `features.publicList`: the areas on for everyone, read with no sign-in (the marketing site).
 * Public on purpose: it holds area keys only, never a user id, an allow-list or a tester-only area.
 * Limited by the per-address ceiling every request gets, and cacheable for a minute.
 */
@Controller("features")
export class FeaturesPublicController {
  constructor(private readonly features: FeatureStatesService) {}

  @Get("public")
  @HttpCode(200)
  async list(@Res({ passthrough: true }) res: Response): Promise<PublicFeatureListResponse> {
    res.setHeader("Cache-Control", `public, max-age=${PUBLIC_FEATURES_MAX_AGE_SECONDS}`);
    return { features: await this.features.onForEveryone() };
  }
}
