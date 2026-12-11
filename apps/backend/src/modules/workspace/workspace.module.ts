import { Module } from "@nestjs/common";
import { BudgetModule } from "../budget/budget.module";
import { FinanceModule } from "../finance/finance.module";
import { ProfileModule } from "../profile/profile.module";
import { TaxModule } from "../tax/tax.module";
import { WorkspaceController } from "./workspace.controller";
import { WorkspaceService } from "./workspace.service";

/**
 * The workspace read: the picture's rows in one call. It owns no table; each list is read by its
 * own module's service, inside this module's transaction.
 */
@Module({
  imports: [FinanceModule, BudgetModule, TaxModule, ProfileModule],
  controllers: [WorkspaceController],
  providers: [WorkspaceService],
})
export class WorkspaceModule {}
