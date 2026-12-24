import { Test } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import { AccountDetail } from "../entities/account-detail.entity";
import { AccountGoal } from "../entities/account-goal.entity";
import { Account } from "../entities/account.entity";
import { BudgetEntry } from "../entities/budget-entry.entity";
import { Invoice } from "../entities/invoice.entity";
import { InvoicingSettings } from "../entities/invoicing-settings.entity";
import { RetirementPlan } from "../entities/retirement-plan.entity";
import { TaxRecord } from "../entities/tax-record.entity";
import { Transaction } from "../entities/transaction.entity";
import { UserProfile } from "../entities/user-profile.entity";
import { WorkLogEntry } from "../entities/work-log-entry.entity";
import { FeatureStatesService } from "../features/feature-states.service";
import { AgentDataService } from "../modules/agent/agent-data.service";
import { FinancialPictureService } from "../modules/agent/financial-picture.service";
import { UserProfileService } from "../modules/profile/user-profile.service";

const TOKENS = [
  ...[
    TaxRecord,
    Transaction,
    Account,
    AccountDetail,
    RetirementPlan,
    WorkLogEntry,
    BudgetEntry,
    Invoice,
    InvoicingSettings,
    AccountGoal,
    UserProfile,
  ].map((entity) => getRepositoryToken(entity)),
  UserProfileService,
  FinancialPictureService,
  FeatureStatesService,
];

/** The service with these doubles; a dependency a test does not name is empty. */
export async function agentDataWith(
  doubles: ReadonlyArray<readonly [unknown, object]>,
): Promise<AgentDataService> {
  const given = new Map(doubles);
  const module = await Test.createTestingModule({
    providers: [
      AgentDataService,
      ...TOKENS.map((provide) => ({ provide, useValue: given.get(provide) ?? {} })),
    ],
  }).compile();
  return module.get(AgentDataService);
}
