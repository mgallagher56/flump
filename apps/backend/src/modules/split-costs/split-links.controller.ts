import type {
  JoinSplitGroupRequest,
  JoinSplitGroupResponse,
  OpenSplitLinkRequest,
  SharedSplitGroupResponse,
} from "@flump/api-contract";
import { Body, Controller, Header, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { FeatureStatesService } from "../../features/feature-states.service";
import { RateLimit } from "../../security/rate-limit.decorator";
import { SplitCostsService } from "./split-costs.service";

/**
 * Looking at a group by its share link, with no sign-in: the web app's /split page posts the link's
 * token here. Guests can only look (owner, 22 Dec 2026), so this is the one public route of Split
 * costs and it writes nothing. The token is in the body and never logged.
 */
@Controller("split-links/open")
export class SplitLinkOpenController {
  constructor(
    private readonly splitCosts: SplitCostsService,
    private readonly features: FeatureStatesService,
  ) {}

  @Post()
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @RateLimit("splitLinkOpen")
  open(@Body() body: OpenSplitLinkRequest): Promise<SharedSplitGroupResponse> {
    // A tester's friends can look while it is open to testers only: the group is the tester's.
    return this.splitCosts.openLink(body.token, (userId) =>
      this.features.isEnabled("splitCosts", userId),
    );
  }
}

/** Taking a place in the group a share link opens, for signed-in people. */
@Controller("split-links/join")
@UseGuards(AuthGuard)
export class SplitLinkJoinController {
  constructor(private readonly splitCosts: SplitCostsService) {}

  @Post()
  @HttpCode(200)
  @RateLimit("splitLinkJoin")
  join(
    @Req() req: AuthenticatedRequest,
    @Body() body: JoinSplitGroupRequest,
  ): Promise<JoinSplitGroupResponse> {
    return this.splitCosts.join(req.user.id, body);
  }
}
