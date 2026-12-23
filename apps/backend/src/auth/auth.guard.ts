import { Inject, Injectable, Optional, UnauthorizedException } from "@nestjs/common";
import type { CanActivate, ExecutionContext } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { accessCheckUnavailableException, AUTH_GATE } from "./auth-gate";
import type { AuthGate, AuthGateAnswers } from "./auth-gate";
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
    const allowWithoutTerms = handler
      ? typeof Reflect.getMetadata(ALLOW_WITHOUT_TERMS, handler) === "string"
      : false;

    // Both questions go to the AuthGate together: one database round trip at most, with the terms
    // left out on a route that does not need them. The answers are then applied in the order
    // below. A failed read is 503: never a pass.
    const ask = { erased: true, terms: !allowWithoutTerms };
    // With no gate the erasure and terms cannot be checked: 503 on every route (exempt ones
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
    // this guard: its PATs are deleted with the account, which revokes them.
    if (answers.erased) {
      if (allowErased) {
        return true;
      }
      throw accountDeletedException();
    }
    // Terms acceptance: a caller must have agreed to the terms of use in force (with the privacy
    // notice in force shown). A route marked @AllowWithoutTerms (reading and recording the
    // agreement, the data export, account deletion) skips it.
    if (ask.terms && !answers.termsAgreed) {
      throw termsNotAcceptedException();
    }
    return true;
  }
}
