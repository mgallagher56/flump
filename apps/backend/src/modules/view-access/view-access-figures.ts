import type { ViewAccessFiguresDto } from "@flump/api-contract";
import { splitClosedAccounts } from "@flump/finance-engine";
import { selectViewAccessFigures, viewAccessTaxYears } from "@flump/finance-engine/view-access";
import type { ViewAccessChoice, ViewAccessRows } from "@flump/finance-engine/view-access";
import { DEFAULT_CURRENCY } from "@flump/format";
import { withDisplayCurrency } from "@flump/format/server";
import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { EntityManager, FindOptionsSelect } from "typeorm";
import { resolvePage } from "../../contract/pagination";
import type { Page } from "../../contract/pagination";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { TaxRecord } from "../../entities/tax-record.entity";
import { FinanceService } from "../finance/finance.service";
import { withoutWriteFence } from "../privacy/user-data-lock";
import type { ProfileView } from "../profile/profile-view";
import { UserProfileService } from "../profile/user-profile.service";

/**
 * The columns read for a viewer, named one by one. No note and no receipt column is ever read, so
 * neither can reach the answer, whatever happens to the code after it.
 */
const BUDGET_COLUMNS = {
  id: true,
  category: true,
  name: true,
  amount: true,
  frequency: true,
  isIncome: true,
  isPrimaryIncome: true,
  isEssential: true,
  ownership: true,
  sharePercent: true,
  linkKind: true,
  linkAccountId: true,
  startMonth: true,
  endMonth: true,
  amountChanges: true,
  dueMonths: true,
  oneOff: true,
  paymentDay: true,
  isDefault: true,
  createdAt: true,
} as const satisfies FindOptionsSelect<BudgetEntry>;
const TAX_COLUMNS = {
  id: true,
  type: true,
  source: true,
  category: true,
  name: true,
  amount: true,
  frequency: true,
  date: true,
  endDate: true,
} as const satisfies FindOptionsSelect<TaxRecord>;

export interface FiguresOfPerson {
  /** The person's own first name, or null when they have not saved one. */
  firstName: string | null;
  currency: string;
  figures: ViewAccessFiguresDto;
}

/** The profile as the engine reads it: without its dates, which no figure is worked out from. */
const factsOf = ({ createdAt: _createdAt, updatedAt: _updatedAt, ...facts }: ProfileView) => facts;

/** A person's tax records, the order the list route has. */
const taxRecordsOf = (manager: EntityManager, userId: string) =>
  manager.getRepository(TaxRecord).find({
    where: { userId },
    select: TAX_COLUMNS,
    order: { date: "DESC", id: "DESC" },
  });

/** The tax years a person has records for, newest first: the only ones that can be ticked. */
export async function taxYearsWithRecords(
  manager: EntityManager,
  userId: string,
  now: Date,
): Promise<Array<string>> {
  return viewAccessTaxYears({ taxRecords: await taxRecordsOf(manager, userId), today: now });
}

/**
 * Works out what a viewer is sent. The one place another person's rows are read for view-only
 * access, used for a look and for the giver's own preview, so the preview cannot differ.
 *
 * Reads one person's own rows only: their profile, accounts, budget and tax records. Nothing of
 * their household, groups, business, plans or AI connections is read here.
 */
@Injectable()
export class ViewAccessFigures {
  constructor(
    private readonly dataSource: DataSource,
    private readonly finance: FinanceService,
    private readonly profiles: UserProfileService,
  ) {}

  /**
   * One read-only view of the database, so the access and every row behind the figures agree.
   * It cannot write, so it runs outside the write fence, like the workspace read.
   */
  inOneView<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> {
    return withoutWriteFence(() =>
      this.dataSource.transaction("REPEATABLE READ", async (manager) => {
        await manager.query("SET TRANSACTION READ ONLY");
        return work(manager);
      }),
    );
  }

  /** The figures of `userId` for a choice. `manager` is the transaction of `inOneView`. */
  async read(
    manager: EntityManager,
    userId: string,
    choice: ViewAccessChoice,
    now: Date,
  ): Promise<FiguresOfPerson> {
    const profile = await this.profiles.findProfile(manager, userId);
    const accounts = await this.everyAccount(manager, userId);
    const budgetEntries = await manager.getRepository(BudgetEntry).find({
      where: { userId },
      select: BUDGET_COLUMNS,
      order: { createdAt: "ASC", id: "ASC" },
    });
    const { open, closed } = splitClosedAccounts(accounts);
    const rows: ViewAccessRows = {
      profile: profile && factsOf(profile),
      accounts: open,
      closedAccounts: closed,
      accountDetails: accounts.flatMap((account) => account.details),
      budgetEntries,
      taxRecords: await taxRecordsOf(manager, userId),
      today: now,
    };
    const currency = profile?.currency || DEFAULT_CURRENCY;
    return {
      firstName: profile?.firstName?.trim() || null,
      currency,
      // The sentences beside a figure can hold an amount, so they are written in the person's own
      // currency, not the viewer's.
      figures: withDisplayCurrency(currency, () => selectViewAccessFigures(rows, choice)),
    };
  }

  /** Every page of the person's own accounts: a short list would be a wrong net worth. */
  private async everyAccount(manager: EntityManager, userId: string) {
    type AccountPage = Awaited<ReturnType<FinanceService["listAccounts"]>>;
    const all: AccountPage["items"] = [];
    let cursor: Page<unknown>["nextCursor"] | undefined;
    do {
      const page: AccountPage = await this.finance.listAccounts(
        userId,
        resolvePage(cursor ? { cursor } : undefined, "accounts"),
        "all",
        manager,
      );
      all.push(...page.items);
      cursor = page.nextCursor;
    } while (cursor);
    return all;
  }
}
