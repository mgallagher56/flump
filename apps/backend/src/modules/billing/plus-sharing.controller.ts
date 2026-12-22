import type {
  AcceptPlusInvitationResponse,
  CreatePlusInvitationResponse,
  PlusInvitationPreviewResponse,
  PlusInvitationTokenRequest,
  PlusSharingDoneResponse,
  PlusSharingResponse,
} from "@flump/api-contract";
import { Body, Controller, Delete, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { RateLimit } from "../../security/rate-limit.decorator";
import { PlusSharingService } from "./plus-sharing.service";

/**
 * Flump Plus for two. Every route is the caller's own side: none takes or returns the other
 * person's id. No AllowUninvited: the invite-only beta still applies to the second person.
 */
@Controller("plus-sharing")
@UseGuards(AuthGuard)
export class PlusSharingController {
  constructor(private readonly sharing: PlusSharingService) {}

  @Get()
  @HttpCode(200)
  get(@Req() req: AuthenticatedRequest): Promise<PlusSharingResponse> {
    return this.sharing.get(req.user.id);
  }

  /** Never logs the token. */
  @Post("invitations")
  @HttpCode(201)
  @RateLimit("plusInviteCreate")
  createInvitation(@Req() req: AuthenticatedRequest): Promise<CreatePlusInvitationResponse> {
    return this.sharing.createInvitation(req.user.id);
  }

  @Delete("invitations")
  @HttpCode(200)
  cancelInvitation(@Req() req: AuthenticatedRequest): Promise<PlusSharingDoneResponse> {
    return this.sharing.cancelInvitation(req.user.id);
  }

  @Post("invitations/preview")
  @HttpCode(200)
  @RateLimit("plusInviteAccept")
  previewInvitation(
    @Req() req: AuthenticatedRequest,
    @Body() body: PlusInvitationTokenRequest,
  ): Promise<PlusInvitationPreviewResponse> {
    return this.sharing.previewInvitation(req.user.id, body?.token);
  }

  @Post("invitations/accept")
  @HttpCode(200)
  @RateLimit("plusInviteAccept")
  acceptInvitation(
    @Req() req: AuthenticatedRequest,
    @Body() body: PlusInvitationTokenRequest,
  ): Promise<AcceptPlusInvitationResponse> {
    return this.sharing.acceptInvitation(req.user.id, body?.token);
  }

  @Post("remove")
  @HttpCode(200)
  remove(@Req() req: AuthenticatedRequest): Promise<PlusSharingDoneResponse> {
    return this.sharing.remove(req.user.id);
  }

  @Post("leave")
  @HttpCode(200)
  leave(@Req() req: AuthenticatedRequest): Promise<PlusSharingDoneResponse> {
    return this.sharing.leave(req.user.id);
  }
}
