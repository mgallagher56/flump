import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import { resolvePage } from "../../contract/pagination";
import { BudgetService } from "../budget/budget.service";
import { toPublicAccount } from "../finance/account-intake.service";
import { FinanceService } from "../finance/finance.service";
import { withoutWriteFence } from "../privacy/user-data-lock";
import { UserProfileService } from "../profile/user-profile.service";
import { TaxService, toTaxRecordResponse } from "../tax/tax.service";

/**
 * GET /workspace (`workspace.get`): the rows the financial picture is built from, for the web's
 * page loaders, in one call instead of one per table.
 *
 * - One REPEATABLE READ, READ ONLY transaction, so the profile and the lists are one consistent
 *   view. Read only, so it cannot write, and runs outside the write fence like the export's.
 * - Each list is the first page of its own list route, read by the same service method with the
 *   same order and page size (`resolvePage` with no query), and carries that route's next cursor:
 *   a user over a page size gets the rest from the list route, never a short list.
 * - Every read filters by the caller's id in SQL: the caller's own rows only, as the list routes
 *   (a household member's rows reach only the household's own routes, `modules/household`).
 * - Names are decrypted by the name encryption subscriber, which runs on every load.
 */
/** The workspace before serialisation (dates as Date); the wire shape is `WorkspaceResponse`. */
export type Workspace = Awaited<ReturnType<WorkspaceService["read"]>>;

@Injectable()
export class WorkspaceService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly financeService: FinanceService,
    private readonly budgetService: BudgetService,
    private readonly taxService: TaxService,
    private readonly userProfileService: UserProfileService,
  ) {}

  async read(userId: string, email?: string) {
    const rows = await withoutWriteFence(() =>
      this.dataSource.transaction("REPEATABLE READ", async (manager) => {
        await manager.query("SET TRANSACTION READ ONLY");
        // One connection: the reads run one after another.
        const profile = await this.userProfileService.findProfile(manager, userId, email);
        const accounts = await this.financeService.listAccounts(
          userId,
          resolvePage(undefined, "accounts"),
          "all",
          manager,
        );
        const budgetEntries = await this.budgetService.listEntries(
          userId,
          resolvePage(undefined, "budget"),
          manager,
        );
        const taxRecords = await this.taxService.listRecords(
          userId,
          resolvePage(undefined, "tax"),
          manager,
        );
        return { profile, accounts, budgetEntries, taxRecords };
      }),
    );
    // A first visit has no profile row yet. GET /user-profile creates it; so does this, after the
    // read-only transaction (a new profile holds defaults only, so the rows still agree).
    const profile = rows.profile ?? (await this.userProfileService.getProfile(userId, email));
    return {
      profile,
      accounts: {
        items: rows.accounts.items.map(toPublicAccount),
        nextCursor: rows.accounts.nextCursor,
      },
      budgetEntries: {
        items: rows.budgetEntries.items,
        nextCursor: rows.budgetEntries.nextCursor,
      },
      taxRecords: {
        items: rows.taxRecords.items.map(toTaxRecordResponse),
        nextCursor: rows.taxRecords.nextCursor,
      },
    };
  }
}
