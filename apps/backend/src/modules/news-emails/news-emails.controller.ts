import type { NewsEmailsResponse, ResendWebhookResponse } from "@flump/api-contract";
import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  Post,
  Put,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { PublicWebhook } from "../../auth/public-webhook";
import { clientKey } from "../../security/client-key";
import { rejectRateLimited } from "../../security/rate-limit.http";
import { resolveClientIpHmacKey, verifiedClientIp } from "../../security/signed-client-ip";
import { NewsEmailsService } from "./news-emails.service";
import { ResendWebhookService } from "./resend-webhook.service";

/** The caller's own choice about news and offers by email. */
@Controller("news-emails")
@UseGuards(AuthGuard)
export class NewsEmailsController {
  constructor(
    @Inject(NewsEmailsService) private readonly news: Pick<NewsEmailsService, "get" | "update">,
  ) {}

  @Get()
  @HttpCode(200)
  get(@Req() req: AuthenticatedRequest): Promise<NewsEmailsResponse> {
    return this.news.get(req.user.id);
  }

  @Put()
  @HttpCode(200)
  update(@Req() req: AuthenticatedRequest, @Body() body: unknown): Promise<NewsEmailsResponse> {
    return this.news.update(req.user.id, body);
  }
}

/** The website's form and its confirm link, with no sign-in. Reached through the web app. */
@Controller("news-emails")
export class NewsEmailsPublicController {
  private readonly clientIpKey = resolveClientIpHmacKey(process.env).key;

  constructor(
    @Inject(NewsEmailsService)
    private readonly news: Pick<NewsEmailsService, "requestFromSite" | "confirm">,
  ) {}

  @Post("site-requests")
  @HttpCode(204)
  async requestFromSite(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() body: unknown,
  ): Promise<void> {
    const client = clientKey(verifiedClientIp(req.headers, this.clientIpKey) ?? req.ip);
    const refused = await this.news.requestFromSite(body, client);
    if (refused) {
      rejectRateLimited(res, refused, "POST /news-emails/site-requests");
    }
  }

  @Post("confirm")
  @HttpCode(204)
  async confirm(@Body() body: unknown): Promise<void> {
    await this.news.confirm(body);
  }
}

@Controller()
export class ResendWebhookController {
  constructor(@Inject(ResendWebhookService) private readonly webhook: ResendWebhookService) {}

  @Post("webhooks/resend")
  @HttpCode(200)
  @PublicWebhook("Resend webhook authenticated via its HMAC signature over the raw body")
  handle(
    @Req() req: Request,
    @Headers("svix-id") id?: string,
    @Headers("svix-timestamp") timestamp?: string,
    @Headers("svix-signature") signature?: string,
  ): Promise<ResendWebhookResponse> {
    return this.webhook.handle(req.body, { id, timestamp, signature });
  }
}
