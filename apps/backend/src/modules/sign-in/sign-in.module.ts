import { Module } from "@nestjs/common";
import { BetaModule } from "../../beta/beta.module";
import { SecurityModule } from "../../security/security.module";
import { SignInCodesStore } from "./sign-in-codes.store";
import { SignInController } from "./sign-in.controller";
import { SignInService } from "./sign-in.service";

/** Signing in with an emailed code on Flump's own pages, with WorkOS behind it. */
@Module({
  imports: [BetaModule, SecurityModule],
  controllers: [SignInController],
  providers: [SignInCodesStore, SignInService],
})
export class SignInModule {}
