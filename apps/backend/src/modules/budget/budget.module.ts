import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Account } from "../../entities/account.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { FeaturesModule } from "../../features/features.module";
import { BudgetController } from "./budget.controller";
import { BudgetService } from "./budget.service";

/** Budget entries and custom budget categories. Depends on no other domain module. */
@Module({
  imports: [TypeOrmModule.forFeature([BudgetEntry, UserProfile, Account]), FeaturesModule],
  controllers: [BudgetController],
  providers: [BudgetService],
  // Read by the workspace read (modules/workspace), inside its transaction.
  exports: [BudgetService],
})
export class BudgetModule {}
