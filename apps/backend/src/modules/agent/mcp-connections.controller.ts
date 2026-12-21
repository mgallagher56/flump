import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { resolvePage, sendPage } from "../../contract/pagination";
import { RateLimit } from "../../security/rate-limit.decorator";
import { McpOAuthConnectionService } from "./mcp-oauth-connection.service";
import { McpService } from "./mcp.service";

/**
 * OAuth sign-in for AI apps (owner, 20 Dec 2026): the discovery document AI apps read to find where
 * to sign in, and the person's own list of connected AI apps with a way to disconnect each.
 */
@Controller()
export class McpConnectionsController {
  constructor(
    @Inject(McpService) private readonly mcpService: Pick<McpService, "getOAuthMetadata">,
    @Inject(McpOAuthConnectionService)
    private readonly connections: Pick<McpOAuthConnectionService, "listPage" | "revoke">,
  ) {}

  /**
   * RFC 9728 protected resource metadata, at the root and in the path-suffixed forms for the MCP
   * path (clients probe either; /v1/mcp is the versioned alias). Public: it names only the MCP URL,
   * the AuthKit domain and the scopes. A 404 while OAuth is off, so nothing points an AI app at a
   * sign-in that would fail.
   */
  @Get(".well-known/oauth-protected-resource")
  @HttpCode(200)
  getProtectedResourceMetadata() {
    return this.metadata();
  }

  @Get(".well-known/oauth-protected-resource/mcp")
  @HttpCode(200)
  getProtectedResourceMetadataForMcp() {
    return this.metadata();
  }

  @Get(".well-known/oauth-protected-resource/v1/mcp")
  @HttpCode(200)
  getProtectedResourceMetadataForV1Mcp() {
    return this.metadata();
  }

  private metadata() {
    const metadata = this.mcpService.getOAuthMetadata();
    if (!metadata) {
      throw new NotFoundException();
    }
    return metadata;
  }

  /**
   * The AI apps the person has connected through Flump sign-in, newest first, revoked ones
   * included. Signed-in sessions only (AuthGuard takes WorkOS web and phone sessions alone), so
   * neither an AI connection token nor an OAuth access token can list or change connections. Not
   * gated by the kill switch or the rollout flags, like the token list, so a person can always see
   * and disconnect what is connected.
   */
  @Get("mcp-connections")
  @HttpCode(200)
  @UseGuards(AuthGuard)
  async list(
    @Req() req: AuthenticatedRequest,
    @Query() query?: unknown,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const page = await this.connections.listPage(req.user.id, resolvePage(query, "mcpConnections"));
    return sendPage(res, page);
  }

  /** Disconnects one of the person's AI apps; another person's is the same 404 as a missing one. */
  @Delete("mcp-connections/:id")
  @HttpCode(200)
  @RateLimit("destructive")
  @UseGuards(AuthGuard)
  async revoke(@Req() req: AuthenticatedRequest, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.connections.revoke(req.user.id, id);
  }
}
