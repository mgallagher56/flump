import type { FeatureListResponse } from "@flump/api-contract";
import { Controller, Get, HttpCode, Req, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../auth/auth.guard";
import type { AuthenticatedRequest } from "../auth/authenticated-request";
import { FeatureStatesService } from "./feature-states.service";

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
