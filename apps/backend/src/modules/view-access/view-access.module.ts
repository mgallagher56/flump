import { Module } from "@nestjs/common";
import { IdentityModule } from "../../identity/identity.module";
import { FinanceModule } from "../finance/finance.module";
import { PrivacyModule } from "../privacy/privacy.module";
import { ProfileModule } from "../profile/profile.module";
import { ViewAccessFigures } from "./view-access-figures";
import { ViewAccessController } from "./view-access.controller";
import { ViewAccessService } from "./view-access.service";
import { ViewedAccessController } from "./viewed-access.controller";
import { ViewedAccessService } from "./viewed-access.service";

/** View-only access: a person lets one other person look at chosen parts of their finances. */
@Module({
  imports: [FinanceModule, IdentityModule, PrivacyModule, ProfileModule],
  controllers: [ViewAccessController, ViewedAccessController],
  providers: [ViewAccessService, ViewedAccessService, ViewAccessFigures],
})
export class ViewAccessModule {}
