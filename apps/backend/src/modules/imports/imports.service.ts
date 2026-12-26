import { etagFor, kindsWritten } from "@flump/api-contract";
import type {
  ChangeConfirmation,
  ErrorCode,
  ImportMatchChoice,
  ImportPart,
} from "@flump/api-contract";
import type { ShortIdKind } from "@flump/mcp";
import { PRODUCT } from "@flump/product";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource, In, IsNull } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { recordAuditEvent } from "../../audit/audit-events";
import { PlanService } from "../../billing/plan.service";
import { confirmationOf } from "../../changes/change-handler";
import { CHANGE_HANDLERS, handlerFor } from "../../changes/change-registry";
import type { ChangeHandlers } from "../../changes/change-registry";
import { finishSetUpIn } from "../../common/finish-set-up";
import { parseRows } from "../../common/parse-rows";
import { lockPersonCurrency, personCurrency } from "../../common/person-currency";
import { keysetPage } from "../../contract/pagination";
import type { KeysetOrder, Page, PageRequest } from "../../contract/pagination";
import { Account } from "../../entities/account.entity";
import {
  BLANK_STAGED_PAYLOAD_SQL,
  ImportBatch as ImportBatchEntity,
} from "../../entities/import-batch.entity";
import type {
  ImportBatch,
  ImportCounts,
  ImportPayload,
  RevertData,
  RevertRow,
  StagedChange,
} from "../../entities/import-batch.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { assertAreasOn, assertChangeAreasOn } from "../../features/change-kind-areas";
import { FeatureStatesService } from "../../features/feature-states.service";
import {
  storedProfilePlans,
  takeBackProfilePlans,
  writeStudentLoanPlanToProfile,
} from "../finance/student-loan-plan-profile";
import { keepHouseholdOpen } from "../privacy/household-leave";
import { syncBalancesToNewestRecord } from "../snapshots/balance-rule";
import { londonYearMonth } from "../snapshots/london-date";
import { checkSnapshotMonth, isValidSnapshotValue } from "../snapshots/snapshot-rules";
import { writeSnapshotRows } from "../snapshots/snapshot-write";
import type { SnapshotRowWrite } from "../snapshots/snapshot-write";
import { storedBalance } from "../snapshots/stored-balance";
import { assertAccountCapsBeforeChecks, assertAccountMonthsBound } from "./changes/account-months";
import {
  applyChanges,
  areasAsked,
  areasSet,
  importConflict,
  lockAccountsTogether,
  parseStageChanges,
  previewChanges,
  revertChanges,
  validateChanges,
} from "./changes/changes.service-helpers";
import {
  accountClashes,
  accountVersions,
  assertInputIsFor,
  assertKeyIsFor,
  assertPartsShown,
  assertSeenWhole,
  atSavedVersion,
  cellKey,
  classifyRows,
  expireStale,
  findOwned,
  isExpired,
  isStillArriving,
  lockUser,
  matchedIds,
  modeOf,
  monthOf,
  moreUntil,
  NOT_FOUND,
  parseAccountMap,
  parseChoices,
  parseKeys,
  overdrawnValue,
  assertPropertyRefs,
  parseStageInput,
  parseTickedRefs,
  partsOf,
  readChangeErrors,
  readExisting,
  refAccountOf,
  refsByNewId,
  resolveAccountMap,
  rowKey,
  suggestAccount,
  changeKeysOf,
  changeKindsOf,
  holdsOf,
  savedMonths,
  toView,
  versionOf,
} from "./import-helpers";
import type { RefAccount } from "./import-helpers";
import {
  ACCOUNT_CHANGES_CAP,
  CHANGE_UNDO_MS,
  CommitImportInput,
  IMPORT_EXPIRY_MS,
  ImportBatchView,
  ListedImportView,
  ImportPreviewView,
  ImportValidationError,
  IMPORT_DISCARDED,
  MAX_ACCOUNT_CHANGES,
  MAX_ERRORS_LISTED,
  MAX_IMPORT_ACCOUNTS,
  MAX_IMPORT_ROWS,
  MAX_OPEN_BATCHES,
  PreviewImportInput,
  StageChangesInput,
  StageImportInput,
} from "./imports.types";
import {
  applyWithMatches,
  assertAllSent,
  choicesFor,
  effectsOf,
  isMatchRef,
  findMatches,
  lockLines,
  matchChanges,
  netWorthWith,
  previewChoices,
} from "./set-up-matches";
import {
  accountRefsOf,
  latestBalances,
  namedAccounts,
  heldBeforeImport,
  linkProperties,
  newAccountOf,
  withMatchedAccounts,
  withNewIds,
  withTrialAccounts,
} from "./staged-accounts";

/** How a staged change's confirmation is given at commit, and the refusal without it. */
interface ConfirmationRule {
  /** The commit input flag the warning's confirm sends. */
  flag: "confirmBusinessDetails" | "confirmInvoiceStatus" | "confirmInvoiceIncome";
  code: ErrorCode;
  message: string;
}

/**
 * Each confirmation a staged change can need (ChangeHandler.confirmFields), with the commit flag
 * that confirms it and the refusal without it. A Record over every ChangeConfirmation, so a new
 * one does not compile until it has its flag here.
 */
const CONFIRMATION_FLAGS: Record<ChangeConfirmation, ConfirmationRule> = {
  business_details: {
    flag: "confirmBusinessDetails",
    code: "business_details_confirmation_required",
    message: `Confirm the new business details in ${PRODUCT.name} before saving them.`,
  },
  invoice_status: {
    flag: "confirmInvoiceStatus",
    code: "invoice_status_confirmation_required",
    message: "Confirm the invoices to issue or mark as paid before saving them.",
  },
  invoice_income: {
    flag: "confirmInvoiceIncome",
    code: "invoice_income_confirmation_required",
    message: "Confirm the invoices to add to Self Assessment before saving them.",
  },
};

/** Row shapes of the raw queries below, as `pg` returns them (int4 as number). */
const deletesUnconfirmed = () =>
  new BadRequestException({
    code: "delete_confirmation_required",
    message: `Confirm the deletes in ${PRODUCT.name} before saving them.`,
  });

const IdRow = z.object({ id: z.string() });
const AnyRow = z.object({});
const StampedRow = z.object({
  id: z.number(),
  account_id: z.string(),
  year: z.number(),
  month: z.number(),
  value: z.string(),
});
const AccountTypeRow = z.object({ id: z.string(), type: z.string() });

export * from "./imports.types";

const MAX_LISTED_BATCHES = 50;
/** GET /imports order: newest first, id as tiebreak (keyset pagination, BE-09). */
const BATCH_ORDER: KeysetOrder = {
  keys: [
    { column: '"b"."created_at"', kind: "timestamp" },
    { column: '"b"."id"', kind: "uuid" },
  ],
  direction: "DESC",
};

/**
 * The import primitive (E17 re-plan sections 6 and 7; DECISIONS round 9): stage, commit, revert.
 * Staging validates with the E30 snapshot rules and stores the batch without touching live data.
 * Commit and revert run under a web session only, each in one transaction, and reuse the E30
 * upsert. Every mutating call holds the per-user import lock, so stage, commit and revert of one
 * user never interleave. Another user's batch is always the same 404 as a missing one.
 */
@Injectable()
export class ImportsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(CHANGE_HANDLERS) private readonly handlers: ChangeHandlers,
    private readonly features: FeatureStatesService,
    private readonly plan: PlanService,
  ) {}

  async stage(
    userId: string,
    input: StageImportInput,
    now: Date = new Date(),
  ): Promise<ImportBatchView> {
    const { key, accounts, balances } = parseStageInput(input);

    return this.dataSource.transaction(async (m) => {
      await lockUser(m, userId);
      await expireStale(m, userId, now);

      const replayed = parseRows(
        "imports.stage.replay",
        IdRow,
        await m.query(
          `SELECT "id" FROM "import_batches"
           WHERE "user_id" = $1
             AND ("idempotency_key" = $2 OR "payload"->'chunkKeys' @> jsonb_build_array($2::text))
           LIMIT 1`,
          [userId, key],
        ),
      );
      const [prior] = replayed;
      if (prior) {
        // A key names one stage call. Reusing it with a different batchId is a client bug.
        if (input.batchId !== undefined && input.batchId.toLowerCase() !== prior.id) {
          throw new ConflictException("idempotencyKey belongs to another import");
        }
        const batch = await m.findOneByOrFail(ImportBatchEntity, { id: prior.id });
        assertKeyIsFor(batch, key, "accounts");
        return toView(
          batch,
          now,
          (batch.validationErrors[key] ?? []) as Array<ImportValidationError>,
        );
      }

      let batch: ImportBatch | null = null;
      if (input.batchId !== undefined) {
        batch = await findOwned(m, userId, input.batchId, true);
        if (!batch) {
          throw new NotFoundException(NOT_FOUND);
        }
        if (batch.payload.discardedAt !== undefined) {
          throw new ConflictException(IMPORT_DISCARDED);
        }
        if (batch.status !== "staged") {
          throw new ConflictException("Import is not open");
        }
      } else {
        const open = await m.count(ImportBatchEntity, { where: { userId, status: "staged" } });
        if (open >= MAX_OPEN_BATCHES) {
          throw new ConflictException(`At most ${MAX_OPEN_BATCHES} open imports`);
        }
      }

      const accountByRef = new Map((batch?.payload.accounts ?? []).map((a) => [a.ref, a]));
      for (const a of accounts) {
        accountByRef.set(a.ref, a);
      }
      if (accountByRef.size > MAX_IMPORT_ACCOUNTS) {
        throw new BadRequestException(`At most ${MAX_IMPORT_ACCOUNTS} accounts per import`);
      }
      assertPropertyRefs(accountByRef);
      const balanceByKey = new Map(
        (batch?.payload.balances ?? []).map((b) => [rowKey(b.accountRef, b.month), b]),
      );
      const errors: Array<ImportValidationError> = [];
      for (const b of balances) {
        if (!accountByRef.has(b.accountRef)) {
          errors.push({ ref: b.accountRef, month: b.month, code: "unknown_account_ref" });
          continue;
        }
        const month = checkSnapshotMonth(b.month, now);
        if (!month.ok) {
          errors.push({
            ref: b.accountRef,
            ...(month.code !== "bad_month" && { month: b.month }),
            code: month.code,
          });
          continue;
        }
        if (!isValidSnapshotValue(b.value)) {
          errors.push({ ref: b.accountRef, month: b.month, code: "bad_value" });
          continue;
        }
        // Latest write wins inside a batch, as on the live table. A balance for an overdraft
        // staged in an earlier chunk is below zero too, as parseStageInput does within one.
        const aliased = accountByRef.get(b.accountRef)?.importedAs !== undefined;
        balanceByKey.set(rowKey(b.accountRef, b.month), {
          accountRef: b.accountRef,
          month: b.month,
          value: aliased ? overdrawnValue(b.value) : b.value,
        });
      }
      const staged = batch?.payload.changes ?? [];
      const rows = accountByRef.size + balanceByKey.size + staged.length;
      if (rows > MAX_IMPORT_ROWS) {
        throw new BadRequestException(`At most ${MAX_IMPORT_ROWS} rows per import`);
      }

      const expiresAt = batch?.expiresAt ?? new Date(now.getTime() + IMPORT_EXPIRY_MS);
      const holdsAccounts = accountByRef.size + balanceByKey.size > 0;
      const payload: ImportPayload = {
        accounts: withNewIds(accountByRef.values(), batch?.payload.accounts),
        balances: [...balanceByKey.values()],
        chunkKeys: batch ? [...batch.payload.chunkKeys, key] : [],
        ...moreUntil(input.more, expiresAt, now),
        ...(batch?.payload.changes && {
          mode: holdsAccounts ? ("import" as const) : modeOf(batch),
          changeKeys: changeKeysOf(batch),
          changes: batch.payload.changes,
        }),
      };
      // Nothing is mapped to an existing account until review, so new, overwrite, unchanged and
      // skipped are unknown (null) until commit.
      const counts: ImportCounts = {
        rows,
        staged: balanceByKey.size,
        new: null,
        overwrite: null,
        unchanged: null,
        skipped: null,
        errors: (batch?.counts.errors ?? 0) + errors.length,
        ...(batch?.counts.changes && { changes: batch.counts.changes }),
      };
      const listed = errors.slice(0, MAX_ERRORS_LISTED);
      let saved: ImportBatch;
      if (batch) {
        batch.payload = payload;
        batch.counts = counts;
        batch.validationErrors = { ...batch.validationErrors, [key]: listed };
        saved = await m.save(batch);
      } else {
        saved = await m.save(
          m.create(ImportBatchEntity, {
            userId,
            status: "staged",
            idempotencyKey: key,
            payload,
            counts,
            validationErrors: { [key]: listed },
            revertData: null,
            committedAt: null,
            revertedAt: null,
            expiresAt,
          }),
        );
      }
      return toView(saved, now, listed);
    });
  }

  /**
   * Stages a change set (spec section 1): adds, edits and deletes of the user's records, checked
   * against each kind's strict schema and the user's live records, touching nothing live. Edits
   * and deletes keep the target's version and prior values, so review and commit can tell a record
   * that changed since. Refused rows come back as `changeErrors` (ref, code, schema key path).
   * Called by the MCP adapter with targets already resolved to the user's own ids; a replayed
   * idempotency key returns the batch and that call's errors without staging again.
   */
  async stageChanges(
    userId: string,
    input: StageChangesInput,
    now: Date = new Date(),
  ): Promise<ImportBatchView> {
    const { key, batchId, more, changes } = parseStageChanges(input);
    // Rollout flags: a change set never stages a write to an area that is off for the caller.
    await assertChangeAreasOn(this.features, userId, changes.flatMap(kindsWritten));

    return this.dataSource.transaction(async (m) => {
      await lockUser(m, userId);
      await expireStale(m, userId, now);

      const [prior] = parseRows(
        "imports.stage-changes.replay",
        IdRow,
        await m.query(
          `SELECT "id" FROM "import_batches"
           WHERE "user_id" = $1
             AND ("idempotency_key" = $2 OR "payload"->'chunkKeys' @> jsonb_build_array($2::text))
           LIMIT 1`,
          [userId, key],
        ),
      );
      if (prior) {
        if (batchId !== undefined && batchId !== prior.id) {
          throw new ConflictException("idempotencyKey belongs to another import");
        }
        const replayed = await m.findOneByOrFail(ImportBatchEntity, { id: prior.id });
        assertKeyIsFor(replayed, key, "changes");
        return toView(replayed, now, [], readChangeErrors(replayed, key));
      }

      let batch: ImportBatch | null = null;
      if (batchId !== undefined) {
        batch = await findOwned(m, userId, batchId, true);
        if (!batch) {
          throw new NotFoundException(NOT_FOUND);
        }
        if (batch.payload.discardedAt !== undefined) {
          throw new ConflictException(IMPORT_DISCARDED);
        }
        if (batch.status !== "staged") {
          throw new ConflictException("Import is not open");
        }
      } else {
        const open = await m.count(ImportBatchEntity, { where: { userId, status: "staged" } });
        if (open >= MAX_OPEN_BATCHES) {
          throw new ConflictException(`At most ${MAX_OPEN_BATCHES} open imports`);
        }
      }

      const existing = batch?.payload.changes ?? [];
      // The account caps first, on the rows as sent: the checks below dry-run each account edit,
      // and a type change's dry run re-signs every month of the account while holding its locks.
      // The rows the checks accept are some of these, so the caps need no second check after them.
      await assertAccountCapsBeforeChecks(m, userId, existing, changes);
      await assertAreasOn(this.features, userId, areasAsked(this.handlers, changes));
      const accounts = withNewIds(batch?.payload.accounts ?? []);
      const balances = batch?.payload.balances ?? [];
      const { accepted, errors } = await withTrialAccounts(
        m,
        userId,
        {
          accounts: namedAccounts(this.handlers, accounts, existing, changes),
          balances,
          currency: await personCurrency(m.getRepository(UserProfile), userId),
        },
        (trial) => validateChanges(this.handlers, trial, userId, existing, changes, accounts),
      );
      await assertAreasOn(this.features, userId, areasSet(this.handlers, accepted));
      const all = [...existing, ...accepted];
      const rows = accounts.length + balances.length + all.length;
      if (rows > MAX_IMPORT_ROWS) {
        throw new BadRequestException(`At most ${MAX_IMPORT_ROWS} rows per import`);
      }

      const expiresAt = batch?.expiresAt ?? new Date(now.getTime() + IMPORT_EXPIRY_MS);
      const payload: ImportPayload = {
        accounts,
        balances,
        chunkKeys: batch ? [...batch.payload.chunkKeys, key] : [],
        ...moreUntil(more, expiresAt, now),
        mode: accounts.length + balances.length > 0 ? "import" : "changes",
        changeKeys: [...(batch ? changeKeysOf(batch) : []), key],
        changes: all,
      };
      const counts: ImportCounts = {
        rows,
        staged: balances.length,
        new: null,
        overwrite: null,
        unchanged: null,
        skipped: null,
        errors: (batch?.counts.errors ?? 0) + errors.length,
        changes: {
          add: all.filter((c) => c.action === "add").length,
          edit: all.filter((c) => c.action === "edit").length,
          delete: all.filter((c) => c.action === "delete").length,
          saved: null,
          skipped: null,
          conflicts: null,
        },
      };
      const listed = errors.slice(0, MAX_ERRORS_LISTED);
      let saved: ImportBatch;
      if (batch) {
        batch.payload = payload;
        batch.counts = counts;
        batch.validationErrors = { ...batch.validationErrors, [key]: listed };
        saved = await m.save(batch);
      } else {
        saved = await m.save(
          m.create(ImportBatchEntity, {
            userId,
            status: "staged",
            idempotencyKey: key,
            payload,
            counts,
            validationErrors: { [key]: listed },
            revertData: null,
            committedAt: null,
            revertedAt: null,
            expiresAt,
          }),
        );
      }
      return toView(saved, now, [], listed);
    });
  }

  /**
   * True when `idempotencyKey` already names one of the user's stage calls, so `stage` would
   * replay it. Read-only and unlocked: a hint for callers (the MCP adapter skips the rate limit
   * for a replay); `stage` itself stays the source of truth.
   */
  async isReplay(userId: string, idempotencyKey: string): Promise<boolean> {
    const rows = parseRows(
      "imports.is-replay",
      AnyRow,
      await this.dataSource.query(
        `SELECT 1 FROM "import_batches"
         WHERE "user_id" = $1
           AND ("idempotency_key" = $2 OR "payload"->'chunkKeys' @> jsonb_build_array($2::text))
         LIMIT 1`,
        [userId, idempotencyKey],
      ),
    );
    return rows.length > 0;
  }

  /**
   * The ids of the user's records of `kind`, with the short id prefix the MCP list tool gives
   * them, so the MCP adapter can resolve an agent's short ids over the user's own records only.
   * Null for a kind this server has no handler or no short ids for. Read-only and unlocked:
   * `stageChanges` re-checks every target against the live record under the user lock.
   */
  async changeTargets(
    userId: string,
    kind: string,
  ): Promise<{ shortIdKind: ShortIdKind; ids: Array<{ id: string }> } | null> {
    const handler = handlerFor(this.handlers, kind);
    if (!handler?.shortIdKind) {
      return null;
    }
    return {
      shortIdKind: handler.shortIdKind,
      ids: await handler.listIds(this.dataSource.manager, userId),
    };
  }

  /**
   * The fields of a kind that hold ids of the user's records of another kind (an invoice's work
   * log entries, a balance's account), as a list or one id, for the MCP adapter to resolve the
   * agent's short ids in them; empty for most.
   */
  changeIdFields(kind: string) {
    const handler = handlerFor(this.handlers, kind);
    return { ...handler?.idFields, ...handler?.refFields };
  }

  /** The ids a kind holds in lists inside its fields (see ChangeHandler.nestedRefs); empty for most. */
  changeNestedRefs(kind: string) {
    return handlerFor(this.handlers, kind)?.nestedRefs ?? [];
  }

  async get(userId: string, id: string, now: Date = new Date()): Promise<ImportBatchView> {
    let batch = await findOwned(this.dataSource.manager, userId, id);
    if (!batch) {
      throw new NotFoundException(NOT_FOUND);
    }
    if (isExpired(batch, now)) {
      await expireStale(this.dataSource.manager, userId, now);
      batch = (await findOwned(this.dataSource.manager, userId, id)) as ImportBatch;
    }
    return this.withUndoWarning(this.dataSource.manager, userId, batch, toView(batch, now));
  }

  private async withUndoWarning(
    m: EntityManager,
    userId: string,
    batch: ImportBatch,
    view: ImportBatchView,
  ): Promise<ImportBatchView> {
    if (batch.status !== "committed") {
      return view;
    }
    const entries = batch.revertData?.changes ?? [];
    const backToDraft: Array<string> = [];
    for (const handler of Object.values(this.handlers)) {
      if (handler.backToDraft && entries.some((entry) => entry.kind === handler.kind)) {
        backToDraft.push(...(await handler.backToDraft(m, userId, entries)));
      }
    }
    return { ...view, backToDraft };
  }

  /** The caller's batches, newest first (at most 50). Expired ones are marked as such first. */
  async list(userId: string, now: Date = new Date()): Promise<Array<ImportBatchView>> {
    await expireStale(this.dataSource.manager, userId, now);
    const batches = await this.dataSource.manager.find(ImportBatchEntity, {
      where: { userId },
      order: { createdAt: "DESC" },
      take: MAX_LISTED_BATCHES,
    });
    return batches.map((b) => toView(b, now));
  }

  /** One page of the caller's batches, newest first (GET /imports, BE-09 keyset pagination). */
  async listPage(
    userId: string,
    page: PageRequest,
    now: Date = new Date(),
  ): Promise<Page<ListedImportView>> {
    await expireStale(this.dataSource.manager, userId, now);
    const qb = this.dataSource.manager
      .createQueryBuilder(ImportBatchEntity, "b")
      .where("b.userId = :userId", { userId });
    const { items, nextCursor } = await keysetPage(qb, BATCH_ORDER, page);
    // A saved import keeps account ids only, so its names are the accounts' own today.
    const ids = [...new Set(items.flatMap((b) => savedMonths(b).map((r) => r.accountId)))];
    const accounts = ids.length
      ? await this.dataSource.manager.find(Account, {
          where: { userId, id: In(ids) },
          select: { id: true, name: true },
        })
      : [];
    const names = new Map(accounts.map((a) => [a.id, a.name]));
    return {
      items: items.map((b) => ({
        ...toView(b, now),
        holds: holdsOf(b, names),
        changeKinds: changeKindsOf(b),
      })),
      nextCursor,
    };
  }

  /**
   * Dry run of a commit for the review page: what each staged row would do with this account map,
   * using the same classification as commit. Writes nothing and takes no locks. Session auth only,
   * so it may show the user their own staged account names and values.
   */
  async preview(
    userId: string,
    id: string,
    input: PreviewImportInput = {},
    now: Date = new Date(),
  ): Promise<ImportPreviewView> {
    const m = this.dataSource.manager;
    const batch = await findOwned(m, userId, id);
    if (!batch) {
      throw new NotFoundException(NOT_FOUND);
    }
    if (isExpired(batch, now)) {
      await expireStale(m, userId, now);
      throw new ConflictException("Import has expired");
    }
    if (batch.status !== "staged") {
      throw new ConflictException("Import is not open");
    }
    const parts = partsOf(batch);
    if (input?.accountMap !== undefined && !parts.includes("accounts")) {
      throw new BadRequestException("accountMap is for accounts and balances imports");
    }
    const accountMap = parseAccountMap(input?.accountMap);
    const staged = batch.payload.changes ?? [];
    const matches = await findMatches(m, userId, { ...batch.payload, changes: staged, accountMap });
    const choices = previewChoices(matches, input?.matches ?? {});
    const effects = effectsOf(matches, choices);

    const { mappedIds, ownedById, bankMonths } = await resolveAccountMap(
      m,
      userId,
      batch,
      new Map([...accountMap, ...effects.onto]),
    );
    const existing = await readExisting(m, mappedIds, false);

    // Never a closed one: a new account of the same name is not the one that was closed.
    const userAccounts = await m.find(Account, {
      where: { userId, closedOn: IsNull() },
      select: { id: true, name: true, type: true },
    });
    const accountByRef = new Map<string, RefAccount>();
    const accounts: ImportPreviewView["accounts"] = [];
    for (const account of batch.payload.accounts) {
      const mapped = effects.onto.get(account.ref) ?? accountMap.get(account.ref) ?? null;
      const owned = mapped ? ownedById.get(mapped) : undefined;
      accountByRef.set(account.ref, refAccountOf(account, owned, bankMonths));
      accounts.push({
        ref: account.ref,
        name: account.name,
        type: account.type,
        mappedAccountId: owned ? owned.id : null,
        suggestedAccountId: suggestAccount(account, userAccounts),
        details: account.details ?? {},
      });
    }

    const rows: ImportPreviewView["rows"] = [];
    const written = new Set<string>();
    const errors = changeKeysOf(batch).length > 0 ? batch.counts.errors : 0;
    const totals = { new: 0, overwrite: 0, unchanged: 0, needsTick: 0, errors };
    for (const row of classifyRows(batch.payload.balances, accountByRef, existing, now)) {
      if (row.status === "error") {
        totals.errors++;
        continue;
      }
      totals[row.status]++;
      const needsTick = row.needsTick && !effects.onto.has(row.ref);
      if (needsTick) {
        totals.needsTick++;
      } else if (row.status !== "unchanged") {
        written.add(monthOf(row.write.accountId, row.month));
      }
      rows.push({
        key: row.key,
        ref: row.ref,
        month: row.month,
        value: row.write.value,
        prior: row.prior?.value ?? null,
        priorSource: row.prior?.source ?? null,
        status: row.status,
        needsTick,
      });
    }
    rows.sort((a, b) =>
      a.month === b.month ? a.ref.localeCompare(b.ref) : a.month < b.month ? -1 : 1,
    );

    const refByNewId = refsByNewId(batch.payload.accounts);
    const matched = matchedIds(batch.payload.accounts, accountByRef);
    const changes = staged.map((c) => withMatchedAccounts(this.handlers, c, matched));
    const clashes = accountClashes(changes, new Set(mappedIds), written);
    const previewed = await withTrialAccounts(
      m,
      userId,
      {
        accounts: namedAccounts(this.handlers, batch.payload.accounts, changes),
        balances: batch.payload.balances,
        currency: await personCurrency(m.getRepository(UserProfile), userId),
      },
      (trial) =>
        previewChanges(this.handlers, trial, userId, changes, batch.payload.accounts.length > 0),
    );
    const isWholeSum =
      [...accountMap.values()].every((mapped) => mapped === null) &&
      !staged.some((c) => c.kind === "account" || c.kind === "balance");
    return {
      batchId: batch.id,
      status: "staged",
      expiresAt: batch.expiresAt.toISOString(),
      version: versionOf(batch),
      stillArriving: isStillArriving(batch, now),
      mode: modeOf(batch),
      parts,
      matches: matches.map(({ targetId: _id, targetEtag: _etag, ...match }) => ({
        ...match,
        choice: choices.get(match.id) ?? "both",
      })),
      netWorth:
        matches.length > 0 && isWholeSum
          ? await netWorthWith(
              m,
              userId,
              { ...batch.payload, changes: staged, accountMap },
              effects,
            )
          : null,
      changes: previewed.map((row, i) => {
        const clash = clashes.get(row.ref);
        const change = staged[i];
        return {
          ...row,
          ...(row.status === "ready" && clash && { status: "conflict" as const, code: clash }),
          accountRefs: change ? accountRefsOf(this.handlers, change, refByNewId) : [],
        };
      }),
      accounts,
      rows,
      totals,
    };
  }

  async commit(
    userId: string,
    id: string,
    input: CommitImportInput = {},
    now: Date = new Date(),
  ): Promise<ImportBatchView> {
    const result = await this.dataSource.transaction(async (m) => {
      await lockUser(m, userId);
      // Before any account or budget line goes, with its share: the other member may be leaving.
      await keepHouseholdOpen(m, userId);
      // The profile before any account, as a profile write locks them.
      const currency = await lockPersonCurrency(m.getRepository(UserProfile), userId);
      const batch = await findOwned(m, userId, id, true);
      if (!batch) {
        throw new NotFoundException(NOT_FOUND);
      }
      if (isExpired(batch, now)) {
        return { expired: true as const };
      }
      if (batch.status !== "staged") {
        throw new ConflictException("Import is not open");
      }
      assertSeenWhole(batch, input?.version, now);
      const parts = partsOf(batch);
      assertPartsShown(parts, input?.parts);
      assertInputIsFor(parts, input);
      return { batch: await this.save(m, userId, batch, parts, input, currency, now) };
    });

    if ("expired" in result) {
      await expireStale(this.dataSource.manager, userId, now);
      throw new ConflictException("Import has expired");
    }
    return this.withUndoWarning(
      this.dataSource.manager,
      userId,
      result.batch,
      toView(result.batch, now),
    );
  }

  private async save(
    m: EntityManager,
    userId: string,
    batch: ImportBatch,
    parts: ReadonlyArray<ImportPart>,
    input: CommitImportInput,
    currency: string,
    now: Date,
  ): Promise<ImportBatch> {
    const holdsAccounts = parts.includes("accounts");
    const holdsChanges = parts.includes("changes");
    const staged = batch.payload.changes ?? [];
    const accountMap = parseAccountMap(input.accountMap);
    const ticked = holdsChanges
      ? await this.tickedChanges(m, userId, staged, input, holdsAccounts)
      : [];

    const sent = input.matches;
    const readMatches = async () => {
      if (!sent) {
        return { matches: [], choices: new Map<string, ImportMatchChoice>() };
      }
      const matches = await findMatches(m, userId, {
        ...batch.payload,
        changes: staged,
        accountMap,
      });
      assertAllSent(matches, sent);
      return { matches, choices: choicesFor(matches, sent) };
    };
    const { matches, choices } = await readMatches();
    const leftOut = parseKeys(input.leaveOutAccounts, "leaveOutAccounts");
    const tickedRefs = new Set(ticked.map((c) => c.ref));
    const effects = effectsOf(matches, choices, (row) =>
      row.part === "accounts" ? !leftOut.has(row.ref) : tickedRefs.has(row.ref),
    );
    if (effects.replaced.some((match) => match.deletes) && input.confirmDeletes !== true) {
      throw deletesUnconfirmed();
    }
    const leaveOutAccounts = [...leftOut, ...effects.leaveAccounts];
    const chosenChanges = ticked.filter((c) => !effects.leaveChanges.has(c.ref));

    const limits = Object.values(this.handlers).flatMap(({ planLimit }) => {
      const adding = planLimit ? chosenChanges.filter((c) => planLimit.counts(c)).length : 0;
      return planLimit && adding > 0 ? [{ planLimit, adding }] : [];
    });
    for (const { planLimit } of limits) {
      await planLimit.lock(m, userId);
    }

    const fullMap = new Map([...accountMap, ...effects.onto]);
    if (holdsAccounts) {
      await lockAccountsTogether(this.handlers, m, userId, { changes: chosenChanges }, [
        ...[...fullMap.values()].filter((v) => v !== null),
        ...effects.replaced.flatMap((match) => (match.area === "accounts" ? [match.targetId] : [])),
      ]);
    }
    if (effects.replaced.length > 0) {
      await lockLines(
        m,
        userId,
        effects.replaced.flatMap((match) => (match.area === "budget" ? [match.targetId] : [])),
      );
      await readMatches();
    }
    const saved = holdsAccounts
      ? await this.saveAccounts(m, userId, batch, {
          accountMap: fullMap,
          input: { ...input, leaveOutAccounts },
          onto: effects.onto,
          currency,
          now,
        })
      : null;

    const refByNewId = refsByNewId(batch.payload.accounts);
    const leftRefs = new Set(leaveOutAccounts);
    const lacking = chosenChanges.filter((c) =>
      accountRefsOf(this.handlers, c, refByNewId).some((ref) => leftRefs.has(ref)),
    );
    const matched = saved?.accountByRef ?? new Map<string, RefAccount>();
    const changes = chosenChanges
      .map((c) =>
        withMatchedAccounts(this.handlers, c, matchedIds(batch.payload.accounts, matched)),
      )
      .map((c) => atSavedVersion(c, saved?.moved ?? new Map()));
    const clashes = accountClashes(
      changes,
      saved?.mappedIds ?? new Set(),
      saved?.written ?? new Set(),
    );
    if (lacking.length + clashes.size > 0) {
      throw importConflict([
        ...lacking.map(({ ref }) => ({ ref, code: "requires_change" as const })),
        ...[...clashes].map(([ref, code]) => ({ ref, code })),
      ]);
    }
    const byMatch = await matchChanges(
      this.handlers,
      m,
      userId,
      effects.replaced,
      { ...batch.payload, batchId: batch.id },
      changes,
    );
    const applied = [...byMatch.ticked, ...byMatch.made];
    const undo =
      applied.length > 0
        ? await applyWithMatches(() =>
            applyChanges(
              this.handlers,
              m,
              userId,
              applied,
              [...staged, ...byMatch.made],
              async () => {
                for (const { planLimit, adding } of limits) {
                  await this.plan.assertWithinLimit(userId, planLimit.limit, {
                    manager: m,
                    adding,
                  });
                }
              },
            ),
          )
        : [];

    if (saved?.hasWritten || applied.some((c) => c.action === "add")) {
      await finishSetUpIn(m, userId);
    }

    const { counts } = batch;
    const inPlace = effects.replaced.filter(({ id }) => id === "housing").length;
    batch.status = "committed";
    batch.committedAt = now;
    batch.counts = {
      ...counts,
      ...saved?.counts,
      ...(counts.changes && {
        changes: {
          ...counts.changes,
          saved: undo.filter(({ ref }) => !isMatchRef(ref)).length + inPlace,
          skipped: staged.length - changes.length - inPlace,
          conflicts: 0,
        },
      }),
    };
    batch.revertData = {
      ...(saved?.revertData ?? {
        rows: [],
        createdAccountIds: [],
        balances: [],
        skippedManual: [],
      }),
      ...((holdsChanges || undo.length > 0) && { changes: undo }),
    };
    await m.save(batch);
    await m.query(
      `UPDATE "import_batches" SET ${BLANK_STAGED_PAYLOAD_SQL} WHERE "id" = $1 AND "user_id" = $2`,
      [batch.id, userId],
    );
    if (undo.length > 0) {
      await recordAuditEvent(m, { userId, action: "change_set.committed", targetId: batch.id });
    }
    return m.findOneByOrFail(ImportBatchEntity, { id: batch.id });
  }

  private async saveAccounts(
    m: EntityManager,
    userId: string,
    batch: ImportBatch,
    how: {
      accountMap: Map<string, string | null>;
      input: CommitImportInput;
      onto: ReadonlyMap<string, string>;
      currency: string;
      now: Date;
    },
  ) {
    const { accountMap, input, onto, currency, now } = how;
    const ticked = parseKeys(input.overwriteManual, "overwriteManual");
    const chosen = parseChoices(batch, input, accountMap);
    const { mappedIds, ownedById, bankMonths } = await resolveAccountMap(
      m,
      userId,
      batch,
      accountMap,
      true,
    );

    const latestByRef = latestBalances(chosen.balances);
    const accountByRef = new Map<string, RefAccount>();
    const toCreate: Array<{ ref: string; account: Account }> = [];
    for (const staged of chosen.accounts) {
      const mapped = accountMap.get(staged.ref);
      if (mapped) {
        accountByRef.set(staged.ref, refAccountOf(staged, ownedById.get(mapped), bankMonths));
        continue;
      }
      const balance = latestByRef.get(staged.ref)?.value ?? 0;
      const account = await newAccountOf(
        m,
        userId,
        staged,
        balance,
        currency,
        heldBeforeImport(staged.ref, chosen.balances),
      );
      toCreate.push({ ref: staged.ref, account });
    }
    linkProperties(
      toCreate,
      chosen.accounts,
      new Map<string, { id: string; type: string }>([
        ...accountByRef,
        ...toCreate.map(({ ref, account }) => [ref, account] as const),
      ]),
    );
    // One insert for every new account instead of one per account (audit L13); the saved
    // entities come back in input order, so each ref keeps its own id.
    const createdAccounts = toCreate.length
      ? await m.save(
          Account,
          toCreate.map((c) => c.account),
        )
      : [];
    const createdAccountIds = createdAccounts.map((a) => a.id);
    for (const [i, created] of createdAccounts.entries()) {
      const entry = toCreate[i];
      if (!entry) {
        throw new Error("saved accounts out of step with the accounts to create");
      }
      accountByRef.set(entry.ref, { id: created.id, type: created.type, connected: false });
    }

    const plans = await this.givePlanToProfile(m, userId, createdAccounts);

    // Existing values for the mapped accounts, locked for the rest of the transaction. Rows
    // inserted after this read are protected by the conditional upsert instead.
    const existing = await readExisting(m, mappedIds, true);

    const current = londonYearMonth(now);
    let errors = batch.counts.errors;
    let unchanged = 0;
    const skippedManual: Array<string> = [];
    const planned: Array<{
      write: SnapshotRowWrite;
      key: string;
      month: string;
      prior: RevertRow["prior"];
    }> = [];
    const force: Array<{ accountId: string; year: number; month: number }> = [];
    for (const row of classifyRows(chosen.balances, accountByRef, existing, now)) {
      if (row.status === "error") {
        errors++;
        continue;
      }
      if (row.status === "unchanged") {
        unchanged++;
        continue;
      }
      const isTicked = ticked.has(row.key) || onto.has(row.ref);
      if (!isTicked && row.needsTick) {
        skippedManual.push(row.key);
        continue;
      }
      const w = row.write;
      if (isTicked) {
        force.push({ accountId: w.accountId, year: w.year, month: w.month });
      }
      planned.push({ key: row.key, month: row.month, prior: row.prior, write: w });
    }

    // Rows left out are counted as the review counted them: one that could not have been saved
    // is an error, not a skip.
    const asReviewed = new Map(
      batch.payload.accounts.map((a) => [
        a.ref,
        refAccountOf(a, ownedById.get(accountMap.get(a.ref) ?? ""), bankMonths),
      ]),
    );
    const leftOut = classifyRows(chosen.leftOutBalances, asReviewed, existing, now);
    const leftOutErrors = leftOut.filter((row) => row.status === "error").length;
    errors += leftOutErrors;

    const versionsBefore = await accountVersions(m, userId, mappedIds);
    const written = await writeSnapshotRows(
      m,
      userId,
      planned.map((p) => p.write),
      { source: "agent", importBatchId: batch.id, current, forceOverwrite: force },
    );
    const writtenKeys = new Set(written.map((w) => cellKey(w.accountId, w.year, w.month)));

    let created = 0;
    let overwritten = 0;
    const revertRows: Array<RevertRow> = [];
    const balances: RevertData["balances"] = [];
    const writtenMonths = new Set<string>();
    for (const p of planned) {
      const w = p.write;
      if (!writtenKeys.has(cellKey(w.accountId, w.year, w.month))) {
        // A protected value appeared after the read: the database kept it.
        skippedManual.push(p.key);
        continue;
      }
      writtenMonths.add(monthOf(w.accountId, p.month));
      if (p.prior) {
        overwritten++;
      } else {
        created++;
      }
      revertRows.push({
        accountId: w.accountId,
        year: w.year,
        month: w.month,
        written: w.value,
        prior: p.prior,
      });
      const a = ownedById.get(w.accountId);
      if (a && w.year === current.year && w.month === current.month) {
        balances.push({
          accountId: a.id,
          year: w.year,
          month: w.month,
          prior: Number(a.balance),
          written: w.value,
        });
      }
    }

    const versionsAfter = await accountVersions(m, userId, mappedIds);
    return {
      accountByRef,
      mappedIds: new Set(mappedIds),
      written: writtenMonths,
      hasWritten: createdAccountIds.length > 0 || written.length > 0,
      moved: new Map([
        ...[...versionsBefore].map(
          ([accountId, from]) =>
            [accountId, { from, to: versionsAfter.get(accountId) ?? from }] as const,
        ),
        ...(plans ? [[userId, plans.version] as const] : []),
      ]),
      counts: {
        accounts: createdAccountIds.length,
        new: created,
        overwrite: overwritten,
        unchanged,
        skipped: skippedManual.length + leftOut.length - leftOutErrors,
        errors,
      },
      revertData: {
        rows: revertRows,
        createdAccountIds,
        balances,
        skippedManual,
        ...(plans && { profilePlans: plans.undo }),
      },
    };
  }

  private async givePlanToProfile(
    m: EntityManager,
    userId: string,
    created: ReadonlyArray<Account>,
  ) {
    const loan = created.find((a) => a.type === "Student Loan" && a.studentLoanPlan);
    const before = loan && (await storedProfilePlans(m, userId));
    if (!before) {
      return null;
    }
    await writeStudentLoanPlanToProfile(m, userId, loan);
    const after = await storedProfilePlans(m, userId);
    return after && after.plans !== before.plans
      ? {
          undo: { accountId: loan.id, before: before.plans, after: after.plans },
          version: { from: etagFor(before.version), to: etagFor(after.version) },
        }
      : null;
  }

  /**
   * The person drops an open set without saving it: its names and values are cleared as expiry
   * clears them, and parts still to come are refused. Doing it again changes nothing.
   */
  async discard(userId: string, id: string, now: Date = new Date()): Promise<ImportBatchView> {
    return this.dataSource.transaction(async (m) => {
      await lockUser(m, userId);
      await expireStale(m, userId, now);
      const batch = await findOwned(m, userId, id, true);
      if (!batch) {
        throw new NotFoundException(NOT_FOUND);
      }
      if (batch.status === "expired") {
        return toView(batch, now);
      }
      if (batch.status !== "staged") {
        throw new ConflictException("Import is not open");
      }
      await m.query(
        `UPDATE "import_batches" SET ${BLANK_STAGED_PAYLOAD_SQL} WHERE "id" = $1 AND "user_id" = $2`,
        [batch.id, userId],
      );
      await m.query(
        `UPDATE "import_batches"
         SET "status" = 'expired', "updated_at" = now(), "validation_errors" = '{}',
             "payload" = jsonb_set("payload", '{discardedAt}', to_jsonb($3::text))
         WHERE "id" = $1 AND "user_id" = $2`,
        [batch.id, userId, now.toISOString()],
      );
      return toView(await m.findOneByOrFail(ImportBatchEntity, { id: batch.id }), now);
    });
  }

  /**
   * Batch-level undo. Only rows still owned by the batch (stamped with it, source `agent` and
   * the value it wrote) are touched: a row with a prior value gets it back, a row the batch
   * created is removed. A current-month balance goes back only with its row. Accounts the batch
   * created are removed when nothing else refers to them.
   */
  async revert(userId: string, id: string, now: Date = new Date()): Promise<ImportBatchView> {
    return this.dataSource.transaction(async (m) => {
      await lockUser(m, userId);
      // Before any account or budget line goes, with its share: the other member may be leaving.
      await keepHouseholdOpen(m, userId);
      // The profile before any account, as in commit: an undo can put accounts back.
      await lockPersonCurrency(m.getRepository(UserProfile), userId);
      const batch = await findOwned(m, userId, id, true);
      if (!batch) {
        throw new NotFoundException(NOT_FOUND);
      }
      if (batch.status !== "committed" || !batch.revertData) {
        throw new ConflictException("Only a committed import can be reverted");
      }
      const data = batch.revertData;
      const entries = data.changes ?? [];
      const committedAt = batch.committedAt?.getTime() ?? 0;
      if (data.changes && committedAt + CHANGE_UNDO_MS <= now.getTime()) {
        throw new ConflictException("Changes can be undone for 30 days after they are saved");
      }
      const ownIds = [...data.rows.map((r) => r.accountId), ...data.createdAccountIds];
      if (ownIds.length > 0 && entries.length > 0) {
        await lockAccountsTogether(this.handlers, m, userId, { entries }, ownIds);
      }
      const undoneChanges = await revertChanges(this.handlers, m, userId, entries);
      if (data.changes) {
        await recordAuditEvent(m, { userId, action: "change_set.reverted", targetId: batch.id });
      }

      const stamped = parseRows(
        "imports.revert.stamped",
        StampedRow,
        await m.query(
          `SELECT "id", "account_id", "year", "month", "value"::text AS "value"
           FROM "account_details"
           WHERE "import_batch_id" = $1 AND "source" = 'agent' AND "user_id" = $2
           ORDER BY "account_id", "year", "month" FOR UPDATE`,
          [batch.id, userId],
        ),
      );
      const stampedByKey = new Map(stamped.map((r) => [cellKey(r.account_id, r.year, r.month), r]));
      // A prior value recorded before the BE-05 backfill can carry a liability's old positive
      // sign: restore it through the same sign rule as every other write (audit H6).
      const typeIds = [
        ...new Set([
          ...data.rows.map((r) => r.accountId),
          ...data.balances.map((b) => b.accountId),
        ]),
      ];
      const typeRows = typeIds.length
        ? parseRows(
            "imports.revert.account-types",
            AccountTypeRow,
            await m.query(
              `SELECT "id"::text AS "id", "type" FROM "accounts" WHERE "id" = ANY($1::uuid[]) AND "user_id" = $2`,
              [typeIds, userId],
            ),
          )
        : [];
      const typeById = new Map(typeRows.map((t) => [t.id, t.type]));

      const removeIds: Array<number> = [];
      const undone = new Set<string>();
      // Each restored cell's prior value, applied in one statement below (audit L13).
      const restore = {
        ids: [] as Array<number>,
        values: [] as Array<number>,
        asOf: [] as Array<string>,
      };
      const restoreMeta = { sources: [] as Array<string>, batchIds: [] as Array<string | null> };
      for (const r of data.rows) {
        const k = cellKey(r.accountId, r.year, r.month);
        const cur = stampedByKey.get(k);
        if (!cur || Number(cur.value) !== r.written) {
          continue;
        }
        undone.add(k);
        if (r.prior === null) {
          removeIds.push(cur.id);
          continue;
        }
        restore.ids.push(cur.id);
        restore.values.push(storedBalance(typeById.get(r.accountId), Number(r.prior.value)));
        restore.asOf.push(r.prior.asOfDate);
        restoreMeta.sources.push(r.prior.source);
        restoreMeta.batchIds.push(r.prior.importBatchId);
      }
      const restored = restore.ids.length;
      if (restored > 0) {
        await m.query(
          `UPDATE "account_details" d
           SET "value" = v."value", "as_of_date" = v."as_of_date", "source" = v."source",
               "import_batch_id" = (SELECT b."id" FROM "import_batches" b
                                     WHERE b."id" = v."import_batch_id"),
               "updated_at" = now()
           FROM unnest($1::int[], $2::numeric[], $3::date[], $4::varchar[], $5::uuid[])
             AS v("id", "value", "as_of_date", "source", "import_batch_id")
           WHERE d."id" = v."id"`,
          [restore.ids, restore.values, restore.asOf, restoreMeta.sources, restoreMeta.batchIds],
        );
      }
      if (removeIds.length > 0) {
        await m.query(`DELETE FROM "account_details" WHERE "id" = ANY($1::int[])`, [removeIds]);
      }
      // A current-month balance goes back only with its row, and only if nothing changed it since.
      const balances = data.balances.filter((b) =>
        undone.has(cellKey(b.accountId, b.year, b.month)),
      );
      if (balances.length > 0) {
        await m.query(
          `UPDATE "accounts" a SET "balance" = v."balance", "updated_at" = now()
           FROM unnest($2::uuid[], $3::numeric[], $4::numeric[]) AS v("id", "balance", "written")
           WHERE a."id" = v."id" AND a."user_id" = $1 AND a."closed_on" IS NULL
             AND a."balance" = v."written"`,
          [
            userId,
            balances.map((b) => b.accountId),
            balances.map((b) => storedBalance(typeById.get(b.accountId), b.prior)),
            balances.map((b) => b.written),
          ],
        );
      }
      // Today's balance follows the newest month still recorded (decision 8 option A), so
      // undoing a past month that was the newest moves it back too.
      await syncBalancesToNewestRecord(
        m,
        userId,
        data.rows
          .filter((r) => undone.has(cellKey(r.accountId, r.year, r.month)))
          .map((r) => r.accountId),
      );
      if (data.createdAccountIds.length > 0) {
        // Wrapped in a CTE so the removed ids come back as plain rows.
        const deleted = parseRows(
          "imports.revert.delete-created-accounts",
          IdRow,
          await m.query(
            `WITH "gone" AS (
             DELETE FROM "accounts" a
             WHERE a."id" = ANY($1::uuid[]) AND a."user_id" = $2 AND a."connection_id" IS NULL
               AND NOT EXISTS (SELECT 1 FROM "account_details" d WHERE d."account_id" = a."id")
               AND NOT EXISTS (SELECT 1 FROM "transactions" t WHERE t."account_id" = a."id")
               AND NOT EXISTS (SELECT 1 FROM "account_goals" g WHERE g."account_id" = a."id")
             RETURNING a."id"
           )
           SELECT "id"::text AS "id" FROM "gone"`,
            [data.createdAccountIds, userId],
          ),
        );
        // The same audit record as a delete from Accounts (AI-10), in this transaction.
        for (const { id: accountId } of deleted) {
          await recordAuditEvent(m, { userId, action: "account.deleted", targetId: accountId });
        }
        const plans = data.profilePlans;
        if (plans && deleted.some(({ id: accountId }) => accountId === plans.accountId)) {
          await takeBackProfilePlans(m, userId, plans);
        }
      }

      const removed = removeIds.length;
      batch.status = "reverted";
      batch.revertedAt = data.changes ? now : new Date();
      // Prior values are not kept after the undo; only the outcome is.
      batch.revertData = {
        rows: [],
        createdAccountIds: [],
        balances: [],
        skippedManual: data.skippedManual,
        ...(data.changes && { changes: [] }),
        result: {
          restored: restored + undoneChanges.restored,
          removed: removed + undoneChanges.removed,
          kept: data.rows.length - restored - removed + undoneChanges.kept,
        },
      };
      return toView(await m.save(batch), now);
    });
  }

  private async tickedChanges(
    m: EntityManager,
    userId: string,
    changes: ReadonlyArray<StagedChange>,
    input: CommitImportInput,
    mayBeEmpty: boolean,
  ): Promise<Array<StagedChange>> {
    const refs = parseTickedRefs(input?.rows, mayBeEmpty);
    const known = new Set(changes.map((c) => c.ref));
    if ([...refs].some((ref) => !known.has(ref))) {
      throw new BadRequestException("rows names a ref not in the import");
    }
    const ticked = changes.filter((c) => refs.has(c.ref));
    // Staging refuses more, but a set staged under an older limit can still be open (for up to
    // IMPORT_EXPIRY_MS): the caps hold at commit too, before anything is written.
    if (ticked.filter((c) => c.kind === "account").length > MAX_ACCOUNT_CHANGES) {
      throw new BadRequestException(ACCOUNT_CHANGES_CAP);
    }
    // The months bound too (MAX_ACCOUNT_CHANGE_MONTHS), on the ticked changes, read as they are now.
    await assertAccountMonthsBound(m, userId, ticked);
    // Rollout flags: checked again at commit, since an area may have been switched off since.
    await assertChangeAreasOn(this.features, userId, ticked.flatMap(kindsWritten));
    await assertAreasOn(this.features, userId, areasSet(this.handlers, ticked));
    if (ticked.some((c) => handlerFor(this.handlers, c.kind)?.needsPlus?.(c) === true)) {
      await this.plan.requirePlus(userId, new Date(), m);
    }
    if (ticked.some((c) => c.action === "delete") && input?.confirmDeletes !== true) {
      throw deletesUnconfirmed();
    }
    for (const c of ticked) {
      const handler = handlerFor(this.handlers, c.kind);
      const confirm = handler === undefined ? null : confirmationOf(handler, c);
      if (confirm === null) {
        continue;
      }
      // A confirmation with no entry here (one added to the contract without its flag) is
      // refused too: the lookup finds nothing, so nothing is saved without a warning.
      const rule: ConfirmationRule | undefined = Object.hasOwn(CONFIRMATION_FLAGS, confirm)
        ? CONFIRMATION_FLAGS[confirm]
        : undefined;
      if (rule === undefined || input?.[rule.flag] !== true) {
        throw new BadRequestException({
          code: rule?.code ?? "validation_failed",
          message: rule?.message ?? `Confirm these changes in ${PRODUCT.name} before saving them.`,
        });
      }
    }
    return ticked;
  }
}
