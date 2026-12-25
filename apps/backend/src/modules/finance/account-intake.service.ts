import type { AccountDetailsOption } from "@flump/api-contract";
import { BUY_TO_LET_PROPERTY_LABEL, HOME_ESTIMATE_LABEL } from "@flump/finance-engine";
import type { AccountOwnership } from "@flump/finance-engine";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, IsNull, Repository } from "typeorm";
import type { EntityManager } from "typeorm";
import { recordAuditEvent } from "../../audit/audit-events";
import { claimVersion, preconditionFailed } from "../../contract/etag";
import { keysetPage } from "../../contract/pagination";
import type { KeysetOrder, Page, PageRequest } from "../../contract/pagination";
import { AccountDetail } from "../../entities/account-detail.entity";
import { Account } from "../../entities/account.entity";
import { BankConnection } from "../../entities/bank-connection.entity";
import { Transaction } from "../../entities/transaction.entity";
import {
  assertLinkTarget,
  deleteAccountIn,
  deleteOwnedAccount,
  accountCurrency,
  newAccountFields,
  toAccountResponse,
  updateAccountWith,
  upsertCurrentMonthHistory,
  validateBalance,
  writePlanToProfile,
} from "./account-writes";
import type { CreateAccountDto, DeleteAccountResponse, UpdateAccountDto } from "./account-writes";

export interface AccountWithDetails extends Account {
  details: Array<AccountDetail>;
}

/** POST /accounts/mortgage-with-property (system audit slice 4). */
export interface CreateMortgageWithPropertyDto {
  mortgage: Omit<
    CreateAccountDto,
    "type" | "linkedAccountId" | "connectionId" | "externalAccountId"
  >;
  property: {
    name?: string;
    balance: number;
    ownership?: AccountOwnership;
    sharePercent?: number | null;
  };
}

export interface MortgageWithProperty {
  mortgage: Account;
  property: Account;
}

/** One side of POST /accounts/home-pair: a saved row's changes, or a new row (no `accountId`). */
export interface HomePairSideDto {
  accountId?: string;
  /** The row's version (its ETag value), so a change made elsewhere is not overwritten. */
  expectedUpdatedAt?: string;
  fields: Omit<UpdateAccountDto, "type" | "linkedAccountId" | "connectionId" | "externalAccountId">;
}

/** POST /accounts/home-pair (owner, 10 December 2026: "Two rows, one form"). */
export interface SaveHomePairDto {
  property?: HomePairSideDto;
  mortgage?: HomePairSideDto;
  /** The saved property's other mortgages, each already linked to it (a kind change, say). */
  otherMortgages?: Array<HomePairSideDto & { accountId: string }>;
}

export interface HomePair {
  property: Account | null;
  mortgage: Account | null;
  /** The other mortgages sent, as saved; absent when none were sent. */
  otherMortgages?: Array<Account>;
}

/** POST /accounts/home-pair/delete */
export interface DeleteHomePairDto {
  propertyId?: string;
  /** Every mortgage to delete: with a property, all of those linked to it. */
  mortgageIds?: Array<string>;
}

/** An account as the API returns it (BE-09, audit L3): without the owner or provider ids. */
export type PublicAccount<T extends Account = Account> = Omit<T, "userId" | "externalAccountId">;

export function toPublicAccount<T extends Account>(account: T): PublicAccount<T> {
  const { userId: _userId, externalAccountId: _externalAccountId, ...rest } = account;
  return rest;
}

/** GET /accounts order: oldest first, id as tiebreak (keyset pagination). */
const ACCOUNT_ORDER: KeysetOrder = {
  keys: [
    { column: '"a"."created_at"', kind: "timestamp" },
    { column: '"a"."id"', kind: "uuid" },
  ],
  direction: "ASC",
};

/** GET /account-details order: by month, id as tiebreak (keyset pagination). */
const DETAIL_ORDER: KeysetOrder = {
  keys: [
    { column: '"d"."year"', kind: "int" },
    { column: '"d"."month"', kind: "int" },
    { column: '"d"."id"', kind: "int" },
  ],
  direction: "ASC",
};

interface IAccountIntake {
  getAccounts(userId: string): Promise<Array<AccountWithDetails>>;
  getAccount(userId: string, id: string): Promise<AccountWithDetails>;
  getAccountDetails(userId: string, accountId?: string): Promise<Array<AccountDetail>>;
  createAccount(userId: string, body: CreateAccountDto): Promise<Account>;
  updateAccount(
    userId: string,
    id: string,
    body: UpdateAccountDto,
    expectedVersion?: Date,
  ): Promise<Account>;
  createMortgageWithProperty(
    userId: string,
    body: CreateMortgageWithPropertyDto,
  ): Promise<MortgageWithProperty>;
  saveHomePair(userId: string, body: SaveHomePairDto): Promise<HomePair>;
  deleteHomePair(userId: string, body: DeleteHomePairDto): Promise<DeleteAccountResponse>;
  deleteAccount(userId: string, id: string): Promise<DeleteAccountResponse>;
}

/** The bank connections the service reads. */
type BankConnectionReads = Pick<Repository<BankConnection>, "findOne">;

@Injectable()
export class AccountIntakeService implements IAccountIntake {
  constructor(
    @InjectRepository(Account)
    private readonly accountRepository: Repository<Account>,
    @InjectRepository(AccountDetail)
    private readonly accountDetailRepository: Repository<AccountDetail>,
    @InjectRepository(BankConnection)
    private readonly bankConnectionRepository: BankConnectionReads,
  ) {}

  async getAccounts(userId: string): Promise<Array<AccountWithDetails>> {
    const accounts = await this.accountRepository.find({
      where: { userId },
      order: { createdAt: "ASC" },
    });

    const accountIds = accounts.map((a) => a.id);
    let details: Array<AccountDetail> = [];
    if (accountIds.length > 0) {
      details = await this.accountDetailRepository.find({
        where: { accountId: In(accountIds) },
        order: { year: "ASC", month: "ASC" },
      });
    }

    const detailsByAccount = details.reduce(
      (acc, d) => {
        const list = acc[d.accountId] ?? [];
        list.push(d);
        acc[d.accountId] = list;
        return acc;
      },
      {} as Record<string, Array<AccountDetail>>,
    );

    return accounts.map((acc) => ({
      ...toAccountResponse(acc),
      details: detailsByAccount[acc.id] || [],
    }));
  }

  /**
   * One page of the user's accounts (BE-09, M-API1), each with the monthly history `details` asks
   * for (system audit slice 9, DB-12): `all` every month oldest first (the default), `latest` the
   * newest recorded month only, `none` no history and no second query. `manager` runs the reads
   * inside a caller's transaction (the workspace read, `modules/workspace`).
   */
  async listAccounts(
    userId: string,
    page: PageRequest,
    details: AccountDetailsOption = "all",
    manager?: EntityManager,
  ): Promise<Page<AccountWithDetails>> {
    const accounts = manager?.getRepository(Account) ?? this.accountRepository;
    const qb = accounts.createQueryBuilder("a").where("a.userId = :userId", { userId });
    const { items, nextCursor } = await keysetPage(qb, ACCOUNT_ORDER, page);
    const rows = await this.historyFor(
      items.map((a) => a.id),
      details,
      manager?.getRepository(AccountDetail) ?? this.accountDetailRepository,
    );
    const byAccount = new Map<string, Array<AccountDetail>>();
    for (const d of rows) {
      byAccount.set(d.accountId, [...(byAccount.get(d.accountId) ?? []), d]);
    }
    return {
      items: items.map((a) => ({ ...toAccountResponse(a), details: byAccount.get(a.id) ?? [] })),
      nextCursor,
    };
  }

  /**
   * The history rows of the listed accounts, which are already the caller's own (the same filter
   * `all` has always used), oldest first. `latest` keeps one row per account, the newest by year
   * and month (unique per account), chosen by the database.
   */
  private async historyFor(
    accountIds: Array<string>,
    details: AccountDetailsOption,
    detailRepository: Repository<AccountDetail>,
  ): Promise<Array<AccountDetail>> {
    if (accountIds.length === 0 || details === "none") {
      return [];
    }
    if (details === "all") {
      return detailRepository.find({
        where: { accountId: In(accountIds) },
        order: { year: "ASC", month: "ASC" },
      });
    }
    return detailRepository
      .createQueryBuilder("d")
      .distinctOn(["d.accountId"])
      .where("d.accountId IN (:...accountIds)", { accountIds })
      .orderBy("d.accountId", "ASC")
      .addOrderBy("d.year", "DESC")
      .addOrderBy("d.month", "DESC")
      .getMany();
  }

  /**
   * One page of monthly values: every account of the user's, or one account's (404 when it is
   * not theirs). The user filter is on the account's owner (joined), never on the detail row's own
   * user id alone.
   */
  async listAccountDetails(
    userId: string,
    page: PageRequest,
    accountId?: string,
  ): Promise<Page<AccountDetail>> {
    if (accountId) {
      const account = await this.accountRepository.findOne({ where: { id: accountId, userId } });
      if (!account) {
        throw new NotFoundException("Account not found");
      }
    }
    const qb = this.accountDetailRepository
      .createQueryBuilder("d")
      .innerJoin(Account, "owner", '"owner"."id" = "d"."account_id"')
      .where('"owner"."user_id" = :userId', { userId });
    if (accountId) {
      qb.andWhere('"d"."account_id" = :accountId', { accountId });
    }
    return keysetPage(qb, DETAIL_ORDER, page);
  }

  async getAccount(userId: string, id: string): Promise<AccountWithDetails> {
    const account = await this.accountRepository.findOne({
      where: { id, userId },
    });
    if (!account) {
      throw new NotFoundException("Account not found");
    }

    const details = await this.accountDetailRepository.find({
      where: { accountId: id },
      order: { year: "ASC", month: "ASC" },
    });

    return { ...toAccountResponse(account), details };
  }

  async getAccountDetails(userId: string, accountId?: string): Promise<Array<AccountDetail>> {
    if (accountId) {
      // Verify account belongs to user
      const account = await this.accountRepository.findOne({
        where: { id: accountId, userId },
      });
      if (!account) {
        throw new NotFoundException("Account not found");
      }
      return this.accountDetailRepository.find({
        where: { accountId },
        order: { year: "ASC", month: "ASC" },
      });
    }

    const accounts = await this.accountRepository.find({
      where: { userId },
      select: { id: true },
    });
    if (accounts.length === 0) {
      return [];
    }

    const accountIds = accounts.map((a) => a.id);
    return this.accountDetailRepository.find({
      where: { accountId: In(accountIds) },
      order: { year: "ASC", month: "ASC" },
    });
  }

  async createAccount(userId: string, body: CreateAccountDto): Promise<Account> {
    // Before the transaction, which would hold one pool connection while it waited for another.
    let connectionId: string | undefined;
    if (body.connectionId) {
      const connection = await this.bankConnectionRepository.findOne({
        where: { id: body.connectionId, userId },
      });
      if (!connection) {
        throw new NotFoundException("Bank connection not found");
      }
      connectionId = connection.id;
    }
    return this.runInTransaction(async (accounts, details) => {
      // The field checks, sign rule (BE-05, audit H6) and defaults, shared with the import commit.
      const fields = await newAccountFields(
        accounts,
        userId,
        body,
        await accountCurrency(accounts, userId),
      );
      if (connectionId) {
        fields.connectionId = connectionId;
      }
      const account: Account = accounts.create({ ...fields, userId });
      await assertLinkTarget(accounts, userId, account.linkedAccountId);
      const saved = await accounts.save(account);
      await this.writeFirstHistoryRow(details, userId, saved);
      await writePlanToProfile(accounts, userId, saved);
      return toAccountResponse(saved);
    });
  }

  /**
   * A mortgage and the property it is on, created and linked in one transaction (system audit
   * slice 4, replacing the browser's two calls from PR 779): a failure anywhere leaves neither.
   * The property's kind follows the mortgage's (a buy-to-let mortgage is on a rental, any other on
   * the home). It takes the mortgage's ownership and share unless the request gives its own
   * (decision 14 option B: a suggestion when the pair is first set up; either may differ after).
   * Each account gets its first history row.
   */
  async createMortgageWithProperty(
    userId: string,
    body: CreateMortgageWithPropertyDto,
  ): Promise<MortgageWithProperty> {
    const mortgageBody = body?.mortgage ?? {};
    const propertyBody = body?.property;
    if (!propertyBody || typeof propertyBody !== "object") {
      throw new BadRequestException("property is required");
    }
    return this.runInTransaction(async (accounts, details) => {
      const currency = await accountCurrency(accounts, userId);
      const mortgageFields = await newAccountFields(
        accounts,
        userId,
        { ...mortgageBody, type: "Mortgage" },
        currency,
      );
      // Linking is what this call does, so a link or bank ids in the body are never taken.
      delete mortgageFields.linkedAccountId;
      delete mortgageFields.externalAccountId;
      const value = validateBalance(propertyBody.balance);
      if (value === undefined || !(value > 0)) {
        throw new BadRequestException("property.balance must be a number above 0");
      }
      const rental = mortgageFields.accountSubtype === "btl_mortgage";
      const followsMortgage = propertyBody.ownership === undefined;
      const propertyFields = await newAccountFields(
        accounts,
        userId,
        {
          name: propertyBody.name || (rental ? BUY_TO_LET_PROPERTY_LABEL : HOME_ESTIMATE_LABEL),
          type: "Property",
          accountSubtype: rental ? "rental" : "home",
          balance: value,
          ownership: followsMortgage ? mortgageFields.ownership : propertyBody.ownership,
          sharePercent: followsMortgage ? mortgageFields.sharePercent : propertyBody.sharePercent,
          heldBefore: mortgageFields.heldBefore,
        },
        currency,
      );
      const property = await accounts.save(accounts.create({ ...propertyFields, userId }));
      const mortgage = await accounts.save(
        accounts.create({ ...mortgageFields, linkedAccountId: property.id, userId }),
      );
      await this.writeFirstHistoryRow(details, userId, property);
      await this.writeFirstHistoryRow(details, userId, mortgage);
      return { mortgage: toAccountResponse(mortgage), property: toAccountResponse(property) };
    });
  }

  /**
   * Decision 8 option A (CH-1, L05): a new account's balance is recorded as this month's history
   * at once, so History has a point for the month it was added and today's balance equals the
   * newest record. A bank-connected account is left to the sync, which writes its own rows.
   */
  private async writeFirstHistoryRow(
    details: Repository<AccountDetail>,
    userId: string,
    account: Account,
  ): Promise<void> {
    if (account.connectionId) {
      return;
    }
    // Source `backfill`: the balance the account was added with, not a check-in answer, so the
    // monthly check-in still asks for it this month (CH-3; slice 2's rule, L70).
    await upsertCurrentMonthHistory(
      details,
      userId,
      account.id,
      Number(account.balance),
      "backfill",
    );
  }

  /**
   * Runs `work` in one DB transaction with transaction-bound repositories. Test doubles without
   * a TypeORM manager run it directly on the injected repositories.
   */
  private runInTransaction<T>(
    work: (accounts: Repository<Account>, details: Repository<AccountDetail>) => Promise<T>,
  ): Promise<T> {
    const manager = this.accountRepository.manager;
    if (!manager?.transaction) {
      if (process.env.NODE_ENV === "production") {
        throw new Error("Account writes need a TypeORM manager to run transactionally");
      }
      return work(this.accountRepository, this.accountDetailRepository);
    }
    return manager.transaction((em) =>
      work(em.getRepository(Account), em.getRepository(AccountDetail)),
    );
  }

  /**
   * `expectedVersion` (from If-Match) makes the update conditional: it is claimed atomically
   * first (claimVersion), so a stale version writes nothing and is a 412 (BE-09, M7).
   */
  async updateAccount(
    userId: string,
    id: string,
    body: UpdateAccountDto,
    expectedVersion?: Date,
  ): Promise<Account> {
    return this.runInTransaction((accounts, details) =>
      updateAccountWith({ accounts, details }, userId, id, body, expectedVersion),
    );
  }

  /**
   * A home and its mortgage saved together from the combined home form (owner, 10 December 2026:
   * "Two rows, one form"), in one transaction: a failure anywhere saves neither. Each side updates
   * one of the caller's own rows of that side's type (another user's id, or a row of another type,
   * is refused before anything is written), conditional on its version as `updateAccount` is, or
   * adds a new row with its first history row. When both sides are sent the mortgage ends linked
   * to the property. Ownership and share are each side's own (decision 14 option B): nothing here
   * copies one side's share to the other.
   */
  async saveHomePair(userId: string, body: SaveHomePairDto): Promise<HomePair> {
    const sides = [
      { side: body?.property, type: "Property" as const },
      { side: body?.mortgage, type: "Mortgage" as const },
    ];
    if (!sides.some(({ side }) => side)) {
      throw new BadRequestException("property or mortgage is required");
    }
    const others = body?.otherMortgages ?? [];
    if (!Array.isArray(others)) {
      throw new BadRequestException("otherMortgages must be a list");
    }
    for (const side of [...sides.map(({ side }) => side), ...others]) {
      if (side && (typeof side !== "object" || typeof side.fields !== "object" || !side.fields)) {
        throw new BadRequestException("each side needs its fields");
      }
    }
    const propertyId = body.property?.accountId;
    if (others.length > 0 && !propertyId) {
      throw new BadRequestException("otherMortgages needs the saved property they are on");
    }
    return this.runInTransaction(async (accounts, details) => {
      // The profile before any account, as a profile write locks them; a new row is in its currency.
      const currency = await accountCurrency(accounts, userId);
      // Every saved row is checked first, so a refused side writes nothing on the other.
      for (const { side, type } of sides) {
        if (side?.accountId) {
          const found = await accounts.findOne({ where: { id: side.accountId, userId } });
          if (!found) {
            throw new NotFoundException("Account not found");
          }
          if (found.type !== type) {
            throw new BadRequestException(`${type.toLowerCase()}.accountId must be a ${type}`);
          }
          if (found.closedOn) {
            throw new ConflictException("This account is closed. Reopen it to change it.");
          }
        }
      }
      // Each other mortgage is one of the caller's own, already on this property: this route
      // never links or moves one, it only carries the form's change (a kind) to all of them.
      for (const other of others) {
        const found = await accounts.findOne({ where: { id: other.accountId, userId } });
        if (!found) {
          throw new NotFoundException("Account not found");
        }
        if (found.type !== "Mortgage" || found.linkedAccountId !== propertyId) {
          throw new BadRequestException("otherMortgages must be mortgages on this property");
        }
      }
      const property = body.property
        ? await this.saveHomeSide(accounts, details, userId, currency, "Property", body.property)
        : null;
      const mortgage = body.mortgage
        ? await this.saveHomeSide(accounts, details, userId, currency, "Mortgage", body.mortgage)
        : null;
      let linked = mortgage;
      if (property && mortgage && mortgage.linkedAccountId !== property.id) {
        await accounts.update({ id: mortgage.id, userId }, { linkedAccountId: property.id });
        const fresh = await accounts.findOne({ where: { id: mortgage.id, userId } });
        if (!fresh) {
          throw new NotFoundException("Account not found");
        }
        linked = toAccountResponse(fresh);
      }
      if (others.length === 0) {
        return { property, mortgage: linked };
      }
      const otherMortgages: Array<Account> = [];
      for (const other of others) {
        otherMortgages.push(
          await this.saveHomeSide(accounts, details, userId, currency, "Mortgage", other),
        );
      }
      return { property, mortgage: linked, otherMortgages };
    });
  }

  /** One side of `saveHomePair`: the saved row's changes, or a new row of the side's type. */
  private async saveHomeSide(
    accounts: Repository<Account>,
    details: Repository<AccountDetail>,
    userId: string,
    currency: string,
    type: "Property" | "Mortgage",
    side: HomePairSideDto,
  ): Promise<Account> {
    // The type is the side's and linking is the route's job, so neither is taken from the body.
    const {
      type: _type,
      linkedAccountId: _link,
      connectionId: _connection,
      externalAccountId: _external,
      ...fields
    } = side.fields as UpdateAccountDto;
    if (side.accountId) {
      const expected =
        side.expectedUpdatedAt !== undefined ? new Date(side.expectedUpdatedAt) : undefined;
      if (expected && Number.isNaN(expected.getTime())) {
        throw preconditionFailed();
      }
      if (Object.keys(fields).length === 0) {
        // Nothing to change on this side (it is sent to be linked): its version is still claimed,
        // so the pair is never linked against a row changed elsewhere.
        if (expected) {
          const claim = await claimVersion(
            accounts,
            { id: side.accountId, user_id: userId },
            expected,
          );
          if (claim === "missing") {
            throw new NotFoundException("Account not found");
          }
          if (claim === "stale") {
            throw preconditionFailed();
          }
        }
        const found = await accounts.findOne({ where: { id: side.accountId, userId } });
        if (!found) {
          throw new NotFoundException("Account not found");
        }
        return toAccountResponse(found);
      }
      return updateAccountWith({ accounts, details }, userId, side.accountId, fields, expected);
    }
    if (typeof fields.name !== "string" || fields.name.trim() === "") {
      throw new BadRequestException("a new row needs a name");
    }
    const created = await newAccountFields(
      accounts,
      userId,
      { ...fields, name: fields.name, balance: fields.balance ?? 0, type },
      currency,
    );
    const row = await accounts.save(accounts.create({ ...created, userId }));
    await this.writeFirstHistoryRow(details, userId, row);
    return toAccountResponse(row);
  }

  /**
   * A home and its mortgages deleted together, with their history and transactions, in one
   * transaction. Every row is checked to be the caller's own, of the right type, before any is
   * deleted; another user's id deletes nothing and is a 404. A property is deleted only with every
   * mortgage linked to it named, so none is unlinked or removed without the person being told; a
   * mortgage linked since the form opened is a 409 and deletes nothing. With a property sent, a
   * named mortgage not linked to it is a 409 too, so only the property's own go. Each delete is
   * audited.
   */
  async deleteHomePair(userId: string, body: DeleteHomePairDto): Promise<DeleteAccountResponse> {
    const propertyId =
      typeof body?.propertyId === "string" && body.propertyId !== "" ? body.propertyId : undefined;
    const rawMortgageIds: unknown = body?.mortgageIds ?? [];
    if (!Array.isArray(rawMortgageIds)) {
      throw new BadRequestException("mortgageIds must be a list of ids");
    }
    const mortgageIds: Array<string> = [];
    for (const id of rawMortgageIds) {
      if (typeof id !== "string") {
        throw new BadRequestException("mortgageIds must be a list of ids");
      }
      if (id !== "" && !mortgageIds.includes(id)) {
        mortgageIds.push(id);
      }
    }
    if (!propertyId && mortgageIds.length === 0) {
      throw new BadRequestException("propertyId or mortgageIds is required");
    }
    const manager = this.accountRepository.manager;
    if (!manager?.transaction) {
      throw new Error("Account deletes need a TypeORM manager to run transactionally");
    }
    return manager.transaction(async (em) => {
      const repos = {
        accounts: em.getRepository(Account),
        details: em.getRepository(AccountDetail),
        transactions: em.getRepository(Transaction),
      };
      const targets = [
        ...(propertyId ? [{ id: propertyId, type: "Property" }] : []),
        ...mortgageIds.map((id) => ({ id, type: "Mortgage" })),
      ];
      for (const target of targets) {
        const found = await repos.accounts.findOne({ where: { id: target.id, userId } });
        if (!found) {
          throw new NotFoundException("Account not found");
        }
        if (found.type !== target.type) {
          throw new BadRequestException(`${target.id} is not a ${target.type}`);
        }
        // With a property sent, only its own mortgages go through this route.
        if (propertyId && target.type === "Mortgage" && found.linkedAccountId !== propertyId) {
          throw new ConflictException(
            "A mortgage named is not on this property. Reload and try again.",
          );
        }
      }
      if (propertyId) {
        // A closed mortgage is not in the form, so it is not asked for: it stays, with its history,
        // and the foreign key clears its link.
        const onProperty = await repos.accounts.find({
          where: { linkedAccountId: propertyId, userId, closedOn: IsNull() },
        });
        if (onProperty.some((m) => !mortgageIds.includes(m.id))) {
          throw new ConflictException(
            "A mortgage on this property was not named. Reload and try again.",
          );
        }
      }
      // The mortgages first, so the property is never deleted while a row still links to it.
      for (const target of [...targets].reverse()) {
        await deleteOwnedAccount(repos, userId, target.id);
        await recordAuditEvent(em, { userId, action: "account.deleted", targetId: target.id });
      }
      return { success: true };
    });
  }

  /**
   * Deletes one of the caller's accounts with its history and transactions, in one transaction
   * (E1 D-06, audit M2). The ownership check runs first, so another user's id deletes nothing and
   * is a 404. The foreign keys cascade (AccountIdForeignKeys1794358200000); the explicit child
   * deletes keep the order plain.
   */
  async deleteAccount(userId: string, id: string): Promise<DeleteAccountResponse> {
    const manager = this.accountRepository.manager;
    if (!manager?.transaction) {
      throw new Error("Account deletes need a TypeORM manager to run transactionally");
    }
    return manager.transaction((em) => deleteAccountIn(em, userId, id));
  }
}
