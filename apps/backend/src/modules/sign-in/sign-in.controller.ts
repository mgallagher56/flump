import { CheckSignInCodeRequest, SendSignInCodeRequest } from "@flump/api-contract";
import type {
  CheckSignInCodeResponse,
  SendSignInCodeResponse,
  SignInModeResponse,
} from "@flump/api-contract";
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Logger,
  Post,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import type { z } from "zod";
import {
  CLIENT_IP_HEADER,
  CLIENT_IP_KEY_ENV,
  resolveClientIpHmacKey,
  verifiedClientIp,
} from "../../security/signed-client-ip";
import { refuse, SignInService } from "./sign-in.service";
import type { Caller } from "./sign-in.service";

function parsed<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    // Says nothing of what was sent: it may be an address or a code.
    throw new BadRequestException("Check what you entered and try again.");
  }
  return result.data;
}

/**
 * Public on purpose, since nobody is signed in yet; every check is in the service. No address,
 * code, ticket or token is logged.
 */
@Controller("sign-in")
export class SignInController {
  private readonly logger = new Logger(SignInController.name);
  private badAddressNotedAt = 0;
  private readonly clientIpKey = resolveClientIpHmacKey(process.env).key;

  constructor(private readonly signIn: SignInService) {}

  @Get()
  @HttpCode(200)
  mode(): SignInModeResponse {
    return this.signIn.mode();
  }

  @Post("code")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  sendCode(@Req() req: Request, @Body() body: unknown): Promise<SendSignInCodeResponse> {
    this.signIn.requireOn();
    return this.signIn.sendCode({
      ...parsed(SendSignInCodeRequest, body),
      caller: this.callerOf(req),
    });
  }

  @Post("session")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  checkCode(@Req() req: Request, @Body() body: unknown): Promise<CheckSignInCodeResponse> {
    this.signIn.requireOn();
    return this.signIn.checkCode({
      ...parsed(CheckSignInCodeRequest, body),
      caller: this.callerOf(req),
    });
  }

  /**
   * A web request comes through Flump's web server, which signs the person's own address. One it
   * could not have signed is refused rather than counted under the web server's own address: with a
   * different key on each service, everyone on web would share one person's limits.
   */
  private callerOf(req: Request): Caller {
    const signed = verifiedClientIp(req.headers, this.clientIpKey);
    if (!signed && req.headers[CLIENT_IP_HEADER] !== undefined) {
      this.noteBadAddress();
      throw refuse("unavailable");
    }
    return {
      ip: signed ?? req.ip ?? "",
      userAgent: req.get("user-agent"),
    };
  }

  /** Once a minute at most: anyone can send the header, and must not be able to fill the log. */
  private noteBadAddress(): void {
    if (Date.now() - this.badAddressNotedAt < 60_000) {
      return;
    }
    this.badAddressNotedAt = Date.now();
    this.logger.error(
      `client address failed its check: the web server's ${CLIENT_IP_KEY_ENV} or clock may differ`,
    );
  }
}
