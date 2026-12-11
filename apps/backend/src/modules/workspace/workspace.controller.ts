import { Controller, Get, HttpCode, Req, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { WorkspaceService } from "./workspace.service";
import type { Workspace } from "./workspace.service";

/**
 * The web's one read per page (`workspace.get`). No ETag: the web server keeps nothing between
 * requests, so it could never send If-None-Match and a 304 would save nothing.
 */
@Controller()
@UseGuards(AuthGuard)
export class WorkspaceController {
  constructor(private readonly workspace: WorkspaceService) {}

  @Get("workspace")
  @HttpCode(200)
  async getWorkspace(@Req() req: AuthenticatedRequest): Promise<Workspace> {
    return this.workspace.read(req.user.id, req.user?.email);
  }
}
