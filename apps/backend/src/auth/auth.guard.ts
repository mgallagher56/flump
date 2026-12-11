import {
  ForbiddenException,
  Inject,
  Injectable,
  Optional,
  UnauthorizedException,
} from "@nestjs/common";
import type { CanActivate, ExecutionContext } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { ALLOW_UNINVITED } from "./allow-uninvited";
import { accessCheckUnavailableException, AUTH_GATE } from "./auth-gate";
import type { AuthGate, AuthGateAnswers } from "./auth-gate";
import { isBetaUserAllowedByEnv } from "./beta-access";
import { ALLOW_ERASED } from "./erased-account";
import { accountDeletedException } from "./recent-login";
import { ALLOW_WITHOUT_TERMS, termsNotAcceptedException } from "./terms-acceptance";
import { TOKEN_VERIFIER } from "./token-verifier";
import type { TokenVerifier } from "./token-verifier";

@Injectable()
export class AuthGuard implements CanActivate {
  private gate: AuthGate | undefined;

  constructor(
    @Inject(TOKEN_VERIFIER) private readonly verifier: TokenVerifier,
    @Optional() private readonly moduleRef?: ModuleRef,
    @Optional() @Inject(AUTH_GATE) gate?: AuthGate,
  ) {
    this.gate = gate;
  }

  /**
   * The AuthGate, resolved lazily from the whole app (ProfileModule provides it) and kept once
   * found. Null when absent: a miss is never remembered, so the next request tries again.
   */
  private resolveGate(): AuthGate | null {
    if (this.gate) {
      return this.gate;
    }
    try {
      this.gate = this.moduleRef?.get<AuthGate>(AUTH_GATE, { strict: false });
    } catch {
      this.gate = undefined;
    }
    return this.gate ?? null;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const header: unknown = request.headers?.authorization;

    if (typeof header !== "string") {
      throw new UnauthorizedException("Authentication failed");
    }
    const parts = header.trim().split(/\s+/);
    const [scheme, token] = parts;
    if (parts.length !== 2 || scheme?.toLowerCase() !== "bearer" || !token) {
      throw new UnauthorizedException("Authentication failed");
    }

    try {
      request.user = await this.verifier.verify(token);
    } catch {
      throw new UnauthorizedException("Authentication failed");
    }
    const handler = typeof context.getHandler === "function" ? context.getHandler() : undefined;
    const allowErased = handler ? Reflect.getMetadata(ALLOW_ERASED, handler) === true : false;
    const allowUninvited = handler ? Reflect.getMetadata(ALLOW_UNINVITED, handler) === true : false;
    const allowWithoutTerms = handler
      ? typeof Reflect.getMetadata(ALLOW_WITHOUT_TERMS, handler) === "string"
      : false;

    // The three questions go to the AuthGate together: one database round trip at most, with the
    // beta left out when the env already allows the caller (admin, allowlist or open beta: no read)
    // or the route lets an uninvited caller in, and the terms on a route that does not need them.
    // The answers are then applied in the order below. A failed read is 503: never a pass.
    const ask = {
      erased: true,
      member: !allowUninvited && !isBetaUserAllowedByEnv(process.env, request.user),
      terms: !allowWithoutTerms,
    };
    // With no gate the erasure, beta and terms cannot be checked: 503 on every route (exempt ones
    // included), never a pass.
    const gate = this.resolveGate();
    if (!gate) {
      throw accessCheckUnavailableException();
    }
    let answers: AuthGateAnswers;
    try {
      answers = await gate.answer(request.user.id, ask);
    } catch {
      throw accessCheckUnavailableException();
    }

    // BE-04: an erased account's access token stays cryptographically valid until it expires (and
    // a re-sign-in is possible while the WorkOS step is pending). Refuse it everywhere except the
    // deletion route itself, so no write can recreate data for the erased user. /mcp is not behind
    // this guard: its PATs are deleted with the account, which revokes them. Checked before the
    // beta: erasure removes an invited person's membership, and a retried deletion must still get
    // through, and every other route must answer 410 (finish the deletion), not "not invited".
    if (answers.erased) {
      if (allowErased) {
        return true;
      }
      throw accountDeletedException();
    }
    // Closed beta (E19 A7, invite links): a valid sign-in is not enough while the beta is
    // invite-only. Only the redeem route lets an uninvited caller through, so they can join. The
    // membership is never cached, so removing a member refuses their very next request.
    if (ask.member && !answers.member) {
      throw new ForbiddenException({
        statusCode: 403,
        error: "not_invited",
        message: "This account has not been invited to the Flump beta.",
      });
    }
    // Terms acceptance: a caller must have agreed to the terms of use in force (with the privacy
    // notice in force shown). Checked after the beta, so an uninvited person is told they are not
    // invited rather than asked to agree. A route marked @AllowWithoutTerms (reading and recording
    // the agreement, the data export, account deletion, invite redemption) skips it.
    if (ask.terms && !answers.termsAgreed) {
      throw termsNotAcceptedException();
    }
    return true;
  }
}
