import { Injectable, Module } from "@nestjs/common";
import { AUTH_GATE } from "../src/auth/auth-gate";
import type { AuthGate, AuthGateAnswers, AuthGateQuestions } from "../src/auth/auth-gate";
import { AccountDeletionService } from "../src/modules/privacy/account-deletion.service";
import { PrivacyModule } from "../src/modules/privacy/privacy.module";

/** Who may come in: anyone signed in whose account was not erased. The sample has no terms. */
@Injectable()
class SampleAuthGate implements AuthGate {
  constructor(private readonly deletion: AccountDeletionService) {}

  async answer(userId: string, ask: AuthGateQuestions): Promise<AuthGateAnswers> {
    return {
      erased: ask.erased && (await this.deletion.isErased(userId)),
      termsAgreed: ask.terms,
    };
  }
}

@Module({
  imports: [PrivacyModule],
  providers: [{ provide: AUTH_GATE, useClass: SampleAuthGate }],
  exports: [AUTH_GATE],
})
export class SampleAuthGateModule {}
