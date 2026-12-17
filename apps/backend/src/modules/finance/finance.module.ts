import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { BillingCoreModule } from "../../billing/billing-core.module";
import { AccountDetail } from "../../entities/account-detail.entity";
import { AccountGoal } from "../../entities/account-goal.entity";
import { Account } from "../../entities/account.entity";
import { BankConnection } from "../../entities/bank-connection.entity";
import { Transaction } from "../../entities/transaction.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { FeaturesModule } from "../../features/features.module";
import { BankingModule } from "../banking/banking.module";
import { AccountGoalService } from "./account-goal.service";
import { AccountIntakeService } from "./account-intake.service";
import { FinanceController } from "./finance.controller";
import { FinanceService } from "./finance.service";

/** Accounts, account history, transactions and bank connections. */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Account,
      AccountDetail,
      AccountGoal,
      BankConnection,
      Transaction,
      UserProfile,
    ]),
    BankingModule,
    BillingCoreModule,
    FeaturesModule,
  ],
  controllers: [FinanceController],
  providers: [AccountIntakeService, AccountGoalService, FinanceService],
  exports: [FinanceService],
})
export class FinanceModule {}
