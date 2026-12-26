import { randomUUID } from "node:crypto";
import type { StageChangesRequest } from "@flump/api-contract";
import { BadRequestException, HttpException } from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { STAGED_REF_PREFIX } from "../../changes/change-handler";
import type { ChangeHandler } from "../../changes/change-handler";
import { handlerFor } from "../../changes/change-registry";
import type { ChangeHandlers } from "../../changes/change-registry";
import { Account } from "../../entities/account.entity";
import type {
  JsonValue,
  StagedAccount,
  StagedBalance,
  StagedChange,
} from "../../entities/import-batch.entity";
import { newAccountFields } from "../finance/account-writes";

export type IdentifiedAccount = StagedAccount & { newId: string };

export function withNewIds(
  accounts: Iterable<StagedAccount>,
  before: ReadonlyArray<StagedAccount> = [],
): Array<IdentifiedAccount> {
  const known = new Map(before.map((a) => [a.ref, a.newId]));
  return [...accounts].map((a) => ({ ...a, newId: a.newId ?? known.get(a.ref) ?? randomUUID() }));
}

export function latestBalances(balances: ReadonlyArray<StagedBalance>): Map<string, StagedBalance> {
  const latest = new Map<string, StagedBalance>();
  for (const b of balances) {
    const prev = latest.get(b.accountRef);
    if (!prev || b.month > prev.month) {
      latest.set(b.accountRef, b);
    }
  }
  return latest;
}

/**
 * Whether a new account's own imported months leave what came before unsaid, so it counts as one
 * the person already had. One with several months says itself when its money arrived.
 */
export function heldBeforeImport(ref: string, balances: ReadonlyArray<StagedBalance>): boolean {
  const months = new Set(balances.flatMap((b) => (b.accountRef === ref ? [b.month] : [])));
  return months.size <= 1;
}

export async function newAccountOf(
  m: EntityManager,
  userId: string,
  staged: StagedAccount,
  balance: number,
  currency: string,
  heldBefore: boolean,
): Promise<Account> {
  const { propertyRef: _ref, ...details } = staged.details ?? {};
  try {
    const fields = await newAccountFields(
      m.getRepository(Account),
      userId,
      {
        ...details,
        name: staged.name,
        type: staged.type,
        balance,
        heldBefore: details.heldBefore ?? heldBefore,
        isCurrent: true,
      },
      currency,
    );
    return m.create(Account, { ...fields, userId, ...(staged.newId && { id: staged.newId }) });
  } catch (error) {
    if (error instanceof BadRequestException) {
      throw new BadRequestException(`Imported account in row ${staged.ref}: ${error.message}`);
    }
    throw error;
  }
}

export function linkProperties(
  created: ReadonlyArray<{ ref: string; account: Account }>,
  staged: ReadonlyArray<StagedAccount>,
  properties: ReadonlyMap<string, { id: string; type: string }>,
): void {
  const refs = new Map(staged.map((a) => [a.ref, a.details?.propertyRef]));
  for (const { ref, account } of created) {
    const property = properties.get(refs.get(ref) ?? "");
    if (property?.type === "Property") {
      account.linkedAccountId = property.id;
    }
  }
}

const accountFieldsOf = (handler: ChangeHandler | undefined): Array<string> =>
  handler?.takesStagedAdds
    ? Object.entries(handler.refFields ?? {}).flatMap(([field, kind]) =>
        kind === "account" ? [field] : [],
      )
    : [];

const idsIn = (value: unknown): Array<string> =>
  (Array.isArray(value) ? value : [value]).filter((id): id is string => typeof id === "string");

export function accountRefsOf(
  handlers: ChangeHandlers,
  change: StagedChange,
  refByNewId: ReadonlyMap<string, string>,
): Array<string> {
  const refs = accountFieldsOf(handlerFor(handlers, change.kind)).flatMap((field) =>
    idsIn(change.fields?.[field]).flatMap((id) => refByNewId.get(id) ?? []),
  );
  return [...new Set(refs)];
}

export function namedAccounts(
  handlers: ChangeHandlers,
  accounts: ReadonlyArray<StagedAccount>,
  staged: ReadonlyArray<StagedChange>,
  arriving: StageChangesRequest["changes"] = [],
): Array<StagedAccount> {
  if (accounts.length === 0) {
    return [];
  }
  const named = new Set(
    [...staged, ...arriving].flatMap((change) =>
      accountFieldsOf(handlerFor(handlers, change.kind)).flatMap((field) =>
        idsIn(change.fields?.[field]),
      ),
    ),
  );
  return accounts.filter(
    (a) => (a.newId && named.has(a.newId)) || named.has(`${STAGED_REF_PREFIX}${a.ref}`),
  );
}

export function withMatchedAccounts(
  handlers: ChangeHandlers,
  change: StagedChange,
  matched: ReadonlyMap<string, string>,
): StagedChange {
  const names = accountFieldsOf(handlerFor(handlers, change.kind));
  if (!change.fields || names.length === 0 || matched.size === 0) {
    return change;
  }
  const swap = (id: JsonValue): JsonValue =>
    typeof id === "string" ? (matched.get(id) ?? id) : id;
  const fields = { ...change.fields };
  for (const name of names) {
    const value = fields[name];
    if (value !== undefined) {
      fields[name] = Array.isArray(value) ? value.map(swap) : swap(value);
    }
  }
  return { ...change, fields };
}

class TrialRolledBack extends Error {}

export async function withTrialAccounts<T>(
  m: EntityManager,
  userId: string,
  trial: {
    accounts: ReadonlyArray<StagedAccount>;
    balances: ReadonlyArray<StagedBalance>;
    currency: string;
  },
  read: (m: EntityManager) => Promise<T>,
): Promise<T> {
  if (trial.accounts.length === 0) {
    return read(m);
  }
  const latest = latestBalances(trial.balances);
  let result: { value: T } | undefined;
  try {
    await m.transaction(async (tx) => {
      const accounts: Array<Account> = [];
      for (const staged of trial.accounts) {
        const balance = latest.get(staged.ref)?.value ?? 0;
        try {
          accounts.push(await newAccountOf(tx, userId, staged, balance, trial.currency, true));
        } catch (error) {
          if (!(error instanceof HttpException)) {
            throw error;
          }
        }
      }
      await tx.save(Account, accounts);
      result = { value: await read(tx) };
      throw new TrialRolledBack();
    });
  } catch (error) {
    if (!(error instanceof TrialRolledBack) || result === undefined) {
      throw error;
    }
  }
  if (result === undefined) {
    throw new Error("The trial ended without a result");
  }
  return result.value;
}
