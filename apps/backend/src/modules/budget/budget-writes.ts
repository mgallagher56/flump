import {
  ACCOUNT_OWNERSHIPS,
  BUDGET_BILL_PROBLEM,
  BUDGET_DATES_PROBLEM,
  BUDGET_PAYMENT_DAY_PROBLEM,
} from "@flump/api-contract";
import type {
  AccountOwnership,
  CreateBudgetEntryRequest,
  FeatureKey,
  UpdateBudgetEntryRequest,
} from "@flump/api-contract";
import {
  accountFitsBudgetLink,
  BUDGET_ACCOUNT_LINK_CATEGORY,
  BUDGET_HOUSING_CATEGORY,
  budgetBillProblem,
  budgetDatesProblem,
  defaultIsEssential,
  isBudgetAccountLink,
  MAX_BUDGET_NAME_LENGTH,
  sortedAmountChanges,
  takesBudgetPaymentDay,
} from "@flump/finance-engine";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import type { EntityManager, Repository } from "typeorm";
import { distinctIds, insertRowsIn, removableAdds, versionSql } from "../../changes/batch-writes";
import type { AddedRow } from "../../changes/batch-writes";
import { claimVersion, preconditionFailed } from "../../contract/etag";
import { Account } from "../../entities/account.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import {
  DUE_MONTHS_YEARLY_CHECK,
  ONE_OFF_CHECK,
} from "../../migrations/AddBudgetEntryBills1798615000000";
import {
  BUDGET_MONTHS_CHECK,
  LINKED_NO_CHANGES_CHECK,
} from "../../migrations/AddBudgetEntryDates1798100000000";
import { LINK_KIND_UNIQUE_INDEX } from "../../migrations/AddBudgetEntryLinkKind1795440000000";
import {
  LINK_ACCOUNT_FOREIGN_KEY,
  LINK_ACCOUNT_UNIQUE_INDEX,
} from "../../migrations/LinkBudgetLinesToAccounts1795490000000";

/**
 * The budget entry rules and writes. BudgetService wraps each write as its routes always ran it; a
 * change-set commit calls the `*In(em)` forms inside its one transaction, so a change saved from
 * a change set obeys exactly the rules of the form.
 */

/** The repositories a budget entry write uses. */
export interface BudgetWriteRepos {
  entries: Repository<BudgetEntry>;
  accounts: Repository<Account>;
}

export const budgetReposOf = (em: EntityManager): BudgetWriteRepos => ({
  entries: em.getRepository(BudgetEntry),
  accounts: em.getRepository(Account),
});

/** The entry name from `name`, or its `title` alias; undefined when neither is a non-blank string. */
function resolveEntryName(body: { name?: unknown; title?: unknown }): string | undefined {
  for (const candidate of [body.name, body.title]) {
    if (typeof candidate === "string" && candidate.trim() !== "") {
      return candidate.trim();
    }
  }
  return undefined;
}

interface BudgetUpdateOptions {
  /** True when an undo puts saved values back, which may hold a name longer than the limit. */
  restoring?: boolean;
}

/** Refuses a new name over the limit. A longer one saved before the limit may stay as it is. */
function assertNameFits(name: string, saved: string | null): void {
  if (name.length > MAX_BUDGET_NAME_LENGTH && name !== saved) {
    throw new BadRequestException(
      `Budget entry name may be at most ${MAX_BUDGET_NAME_LENGTH} characters`,
    );
  }
}

/** Default share of a joint entry saved without one, as on accounts (E34). */
const DEFAULT_JOINT_SHARE_PERCENT = 50;

function validateOwnership(value: unknown): AccountOwnership | undefined {
  if (value === undefined) {
    return undefined;
  }
  const match = typeof value === "string" ? ACCOUNT_OWNERSHIPS.find((t) => t === value) : undefined;
  if (match !== undefined) {
    return match;
  }
  throw new BadRequestException(`ownership must be one of ${ACCOUNT_OWNERSHIPS.join(", ")}`);
}

/**
 * A share as sent: a whole number from 0 to 100, or null. 0 and 100 pass here so the reply can say
 * what they mean (storedShare refuses them on a joint line); a sole line drops whatever share it
 * is sent.
 */
function validateSharePercent(value: unknown): number | null | undefined {
  if (value === undefined || value === null) {
    return value;
  }
  if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100) {
    return value;
  }
  throw new BadRequestException("sharePercent must be an integer between 1 and 99, or null");
}

/** The 400 for a share sent on a line that takes its share from its link (E34 C1, one home). */
export const LINKED_LINE_SHARE_MESSAGE =
  "A line linked to your take-home pay or to an account takes its share from there, so it cannot have its own share";
/** The 400 for a joint line at 0%. */
export const ZERO_SHARE_MESSAGE =
  "A share of 0% means none of this line is yours, so leave it out of your budget instead";
/** The 400 for a joint line at 100%. */
export const FULL_SHARE_MESSAGE =
  "A share of 100% means all of this line is yours, so mark it sole instead";

/**
 * True for a line whose share lives elsewhere (E34 C1, one home per value): take-home pay is the
 * person's own, and a savings or debt line reads its account's monthly amount already at the
 * account's share. A housing line keeps its own share (it is the home of a shared rent's share,
 * audit JO-8), and so does an unlinked line.
 */
function takesShareFromLink(linkKind: BudgetEntry["linkKind"] | undefined): boolean {
  return linkKind === "take_home" || linkKind === "savings" || linkKind === "debt";
}

/**
 * The stored pair for an entry (E34 C1). A line that takes its share from its link stores sole
 * with no share, and refuses one sent with it. Otherwise joint keeps its share (1 to 99), or 50
 * when none is given, and sole never keeps a share.
 */
interface StoredShare {
  ownership: AccountOwnership;
  sharePercent: number | null;
}

function storedShare(
  linkKind: BudgetEntry["linkKind"] | undefined,
  ownership: AccountOwnership,
  sharePercent: number | null | undefined,
  sent: { ownership: AccountOwnership | undefined; sharePercent: number | null | undefined },
): StoredShare {
  if (takesShareFromLink(linkKind)) {
    if (
      sent.ownership === "joint" ||
      (sent.sharePercent !== undefined && sent.sharePercent !== null)
    ) {
      throw new BadRequestException(LINKED_LINE_SHARE_MESSAGE);
    }
    return { ownership: "sole", sharePercent: null };
  }
  if (ownership !== "joint") {
    return { ownership: "sole", sharePercent: null };
  }
  const share = sharePercent ?? DEFAULT_JOINT_SHARE_PERCENT;
  if (share === 0) {
    throw new BadRequestException(ZERO_SHARE_MESSAGE);
  }
  if (share === 100) {
    throw new BadRequestException(FULL_SHARE_MESSAGE);
  }
  return { ownership: "joint", sharePercent: share };
}

/** What a line holds before an add (nothing) or an update (its saved link and share). */
interface SavedShare {
  linkKind: BudgetEntry["linkKind"];
  ownership: AccountOwnership;
  sharePercent: number | null;
}

const NEW_LINE: SavedShare = { linkKind: null, ownership: "sole", sharePercent: null };

/**
 * The stored ownership and share of an add (`saved` null) or an update, from the body merged over
 * the saved line, refusing what the form refuses. It reads no other row, so a change set's staging
 * check runs it in memory. Omitted ownership and share stay as saved; an explicit null share on a
 * joint line is 50; linking a joint line to take-home pay or an account clears its share.
 */
function budgetShareFor(
  saved: SavedShare | null,
  body: Pick<UpdateBudgetEntryRequest, "linkKind" | "ownership" | "sharePercent">,
): StoredShare {
  const line = saved ?? NEW_LINE;
  const ownership = validateOwnership(body.ownership);
  const sharePercent = validateSharePercent(body.sharePercent);
  return storedShare(
    body.linkKind !== undefined ? body.linkKind : line.linkKind,
    (ownership ?? line.ownership) === "joint" ? "joint" : "sole",
    sharePercent !== undefined ? sharePercent : line.sharePercent,
    { ownership, sharePercent },
  );
}

type StoredDates = Pick<BudgetEntry, "startMonth" | "endMonth" | "amountChanges">;

const NO_DATES: StoredDates = { startMonth: null, endMonth: null, amountChanges: [] };

type StoredBill = Pick<BudgetEntry, "dueMonths" | "oneOff">;

const NO_BILL: StoredBill = { dueMonths: [], oneOff: false };

type BillLine = StoredBill & Pick<BudgetEntry, "frequency" | "linkKind">;
type BillUpdate = Pick<UpdateBudgetEntryRequest, "frequency" | "linkKind" | "oneOff">;

const canBeBill = (line: BillLine | null, body: BillUpdate): boolean =>
  (body.frequency ?? line?.frequency) === "annual" &&
  !(body.linkKind !== undefined ? body.linkKind : line?.linkKind);

const staysOneOff = (saved: BillLine | null, body: BillUpdate): boolean =>
  body.oneOff ?? (canBeBill(saved, body) && saved?.oneOff === true);

const datesKept = (saved: (StoredDates & BillLine) | null, body: BillUpdate): StoredDates =>
  saved === null || (saved.oneOff && !staysOneOff(saved, body)) ? NO_DATES : saved;

/** The 400 for a change of amount sent on a linked line (one home per value). */
export const LINKED_LINE_CHANGES_MESSAGE =
  "A line linked to a saved figure takes its amount from there, so it cannot have its own changes of amount";

/**
 * The stored dates of an add (`saved` null) or an update, from the body merged over the saved line
 * and checked as one line by the engine's rule, so a new end month cannot leave a saved change of
 * amount beyond it. Omitted dates stay as saved. A linked line holds no changes of amount: linking
 * clears them, and sending some is refused. Changes are stored earliest first.
 */
function budgetDatesFor(
  saved: (StoredDates & BillLine) | null,
  body: BillUpdate & Pick<UpdateBudgetEntryRequest, "startMonth" | "endMonth" | "amountChanges">,
): StoredDates {
  const line = { linkKind: null, ...saved, ...datesKept(saved, body) };
  const linked = Boolean(body.linkKind !== undefined ? body.linkKind : line.linkKind);
  if (linked && body.amountChanges !== undefined && body.amountChanges.length > 0) {
    throw new BadRequestException(LINKED_LINE_CHANGES_MESSAGE);
  }
  const dates: StoredDates = {
    startMonth: body.startMonth !== undefined ? body.startMonth : line.startMonth,
    endMonth: body.endMonth !== undefined ? body.endMonth : line.endMonth,
    amountChanges: linked
      ? []
      : sortedAmountChanges(body.amountChanges ?? line.amountChanges).map(({ month, amount }) => ({
          month,
          amount,
        })),
  };
  const problem = budgetDatesProblem(dates);
  if (problem !== null) {
    throw new BadRequestException(BUDGET_DATES_PROBLEM[problem]);
  }
  return dates;
}

function budgetBillFor(
  saved: (BillLine & Pick<BudgetEntry, "isIncome">) | null,
  body: BillUpdate & Pick<UpdateBudgetEntryRequest, "dueMonths" | "isIncome">,
  dates: StoredDates,
): StoredBill {
  const line = saved ?? {
    ...NO_BILL,
    frequency: "monthly" as const,
    linkKind: null,
    isIncome: false,
  };
  const frequency = body.frequency ?? line.frequency;
  const linkKind = body.linkKind !== undefined ? body.linkKind : line.linkKind;
  const keeps = canBeBill(saved, body);
  const oneOff = staysOneOff(saved, body);
  const bill: StoredBill = {
    oneOff,
    dueMonths: [...(body.dueMonths ?? (keeps && !oneOff ? line.dueMonths : []))].sort(
      (a, b) => a - b,
    ),
  };
  const problem = budgetBillProblem({
    ...bill,
    ...dates,
    frequency,
    linkKind,
    isIncome: body.isIncome ?? line.isIncome,
  });
  if (problem !== null) {
    throw new BadRequestException(BUDGET_BILL_PROBLEM[problem]);
  }
  return bill;
}

function paymentDayFor(
  saved: Pick<BudgetEntry, "frequency" | "isIncome" | "linkKind" | "paymentDay"> | null,
  body: Pick<UpdateBudgetEntryRequest, "frequency" | "isIncome" | "linkKind" | "paymentDay">,
  bill: StoredBill,
): number | null {
  const fits = takesBudgetPaymentDay({
    ...bill,
    frequency: body.frequency ?? saved?.frequency ?? "monthly",
    isIncome: body.isIncome ?? saved?.isIncome ?? false,
    linkKind: body.linkKind === undefined ? saved?.linkKind : body.linkKind,
  });
  if (!fits && body.paymentDay) {
    throw new BadRequestException(BUDGET_PAYMENT_DAY_PROBLEM);
  }
  return fits
    ? body.paymentDay !== undefined
      ? body.paymentDay
      : (saved?.paymentDay ?? null)
    : null;
}

type SavedLine = SavedShare & StoredDates & BillLine & Pick<BudgetEntry, "isIncome" | "paymentDay">;

export function budgetLineRules(saved: SavedLine | null, body: UpdateBudgetEntryRequest) {
  const share = budgetShareFor(saved, body);
  const dates = budgetDatesFor(saved, body);
  const bill = budgetBillFor(saved, body, dates);
  return { ...share, ...dates, ...bill, paymentDay: paymentDayFor(saved, body, bill) };
}

function setsNewBudgetBill(
  saved: StoredBill | null,
  body: Pick<UpdateBudgetEntryRequest, "dueMonths" | "oneOff">,
): boolean {
  const line = saved ?? NO_BILL;
  return (
    (body.oneOff === true && !line.oneOff) ||
    (body.dueMonths ?? []).some((month) => !line.dueMonths.includes(month))
  );
}

/**
 * Whether a write sets a date the saved line does not hold (`saved` null for an add). Leaving the
 * dates out, clearing them, sending back the saved ones, removing some of the changes or giving a
 * saved change another amount sets none.
 */
function setsNewBudgetDates(
  saved: (StoredDates & BillLine) | null,
  body: BillUpdate & Pick<UpdateBudgetEntryRequest, "startMonth" | "endMonth" | "amountChanges">,
): boolean {
  const line = datesKept(saved, body);
  return (
    (body.startMonth ?? line.startMonth) !== line.startMonth ||
    (body.endMonth ?? line.endMonth) !== line.endMonth ||
    (body.amountChanges ?? []).some(
      (change) => !line.amountChanges.some((c) => c.month === change.month),
    )
  );
}

export function budgetAreasSet(
  saved: (StoredDates & BillLine) | null,
  body: UpdateBudgetEntryRequest,
): Array<FeatureKey> {
  const newDates = setsNewBudgetDates(saved, body);
  const datesOfOneOff = newDates && staysOneOff(saved, body);
  return [
    ...(setsNewBudgetBill(saved, body) || datesOfOneOff ? (["yearlyBills"] as const) : []),
    ...(newDates && !datesOfOneOff ? (["budgetDates"] as const) : []),
  ];
}

/**
 * The row an add saves for `body`, before its link is checked against other rows: the name, the
 * stored share and every default, by the form's own rules (which read no other row).
 */
function newBudgetEntryRow(userId: string, body: CreateBudgetEntryRequest) {
  const name = resolveEntryName(body);
  if (name === undefined) {
    throw new BadRequestException("Budget entry name is required");
  }
  assertNameFits(name, null);
  return {
    userId,
    category: body.category,
    name,
    amount: body.amount,
    frequency: body.frequency ?? "monthly",
    isIncome: body.isIncome ?? false,
    isPrimaryIncome: false,
    // Savings rows are off unless the person marks one (owner item 28); other rows stay on.
    isEssential: body.isEssential ?? defaultIsEssential(body.category, body.isIncome ?? false),
    notes: body.notes ?? null,
    isDefault: false,
    linkKind: body.linkKind ?? null,
    linkAccountId: body.linkAccountId ?? null,
    ...budgetLineRules(null, body),
  };
}

export async function createBudgetEntryWith(
  repos: BudgetWriteRepos,
  userId: string,
  body: CreateBudgetEntryRequest,
): Promise<BudgetEntry> {
  const entry = repos.entries.create(newBudgetEntryRow(userId, body));
  await assertLinkable(repos.entries, repos.accounts, userId, entry);
  if (entry.linkKind) {
    // A linked line stores no amount of its own: the stored 0 is never read.
    entry.amount = 0;
  }
  try {
    return await repos.entries.save(entry);
  } catch (error) {
    throwLinkWriteError(error);
  }
}

/**
 * The row createBudgetEntryIn saves for an add with no link, which reads no other row: every rule
 * of the form runs here, in memory. A body with a link is refused (the caller saves those one at
 * a time, as their checks read the user's other lines).
 */
export function newUnlinkedBudgetEntryRow(userId: string, body: CreateBudgetEntryRequest) {
  const row = newBudgetEntryRow(userId, body);
  if (row.linkKind !== null) {
    throw new Error("A linked budget line is saved one at a time");
  }
  // assertLinkable's rule for a line with no link: it names no account.
  if (row.linkAccountId !== null) {
    throw new BadRequestException(ACCOUNT_LINK_ONLY_MESSAGE);
  }
  return row;
}

/**
 * Creates the lines, in order, each built by newUnlinkedBudgetEntryRow, in one INSERT a thousand
 * lines (insertRowsIn): the change-set commit's batch of budget adds. Returns each line's id and
 * version, in the same order.
 */
export function createBudgetEntriesIn(
  em: EntityManager,
  rows: ReadonlyArray<ReturnType<typeof newUnlinkedBudgetEntryRow>>,
): Promise<Array<{ id: string; updatedAt: Date }>> {
  return insertRowsIn(em, BudgetEntry, rows);
}

/**
 * Deletes, for the change-set undo of a batch of budget adds, each line still at `written`, as
 * deleteBudgetEntryIn would delete it one at a time with that version, and keeps the rest: a line
 * deleted since (404) or saved since (412). Locks the lines first. Returns, in order, whether each
 * was removed.
 */
export async function deleteAddedBudgetEntriesIn(
  em: EntityManager,
  userId: string,
  entries: ReadonlyArray<{ id: string; written: Date }>,
): Promise<Array<boolean>> {
  const ids = distinctIds(entries);
  const rows: Array<AddedRow> =
    ids.length === 0
      ? []
      : await em.query(
          `SELECT "b"."id", ${versionSql("b")} AS "version", false AS "locked"
             FROM "budget_entries" "b"
            WHERE "b"."user_id" = $1 AND "b"."id" = ANY($2::uuid[])
            ORDER BY "b"."id"
              FOR UPDATE`,
          [userId, ids],
        );
  const { removed, ids: removable } = removableAdds(entries, rows);
  if (removable.length > 0) {
    await em.query(`DELETE FROM "budget_entries" WHERE "user_id" = $1 AND "id" = ANY($2::uuid[])`, [
      userId,
      removable,
    ]);
  }
  return removed;
}

/**
 * Merges an update into the user's entry and saves it, as `PATCH budget-entries/:id` does (the
 * caller has claimed the version, when one was asked for).
 */
export async function writeBudgetEntryUpdate(
  repos: BudgetWriteRepos,
  userId: string,
  id: string,
  body: UpdateBudgetEntryRequest,
  { restoring = false }: BudgetUpdateOptions = {},
): Promise<BudgetEntry> {
  const repository = repos.entries;
  // Checked before the lookup so a bad value never reaches the row.
  validateOwnership(body.ownership);
  validateSharePercent(body.sharePercent);
  const entry = await repository.findOne({ where: { id, userId } });

  if (!entry) {
    throw new NotFoundException("Budget entry not found");
  }
  // Worked out before any field changes so a refused share or date never reaches the row.
  const rules = budgetLineRules(entry, body);

  if (body.category !== undefined) {
    entry.category = body.category;
  }
  if (body.name !== undefined || body.title !== undefined) {
    const name = resolveEntryName(body);
    if (name === undefined) {
      throw new BadRequestException("Budget entry name cannot be blank");
    }
    if (!restoring) {
      assertNameFits(name, entry.name);
    }
    entry.name = name;
  }
  if (body.amount !== undefined) {
    entry.amount = body.amount;
  }
  if (body.frequency !== undefined) {
    entry.frequency = body.frequency;
  }
  if (body.isIncome !== undefined) {
    entry.isIncome = body.isIncome;
  }
  if (body.isEssential !== undefined) {
    entry.isEssential = body.isEssential;
  }
  if (body.notes !== undefined) {
    entry.notes = body.notes ?? null;
  }
  if (body.linkKind !== undefined) {
    entry.linkKind = body.linkKind;
    // Unlinking, or linking to a profile fact, drops the account unless the body names one
    // (which assertLinkable then refuses): only a savings or debt line reads an account.
    if (!isBudgetAccountLink(body.linkKind) && body.linkAccountId === undefined) {
      entry.linkAccountId = null;
    }
  }
  if (body.linkAccountId !== undefined) {
    entry.linkAccountId = body.linkAccountId;
  }
  // A savings or debt line whose account was deleted or changed type reads "Not set". Editing
  // its name, notes or essential flag leaves the link as it is, so the account is checked only
  // when the link, the category or the income flag changes.
  const linkTouched =
    body.linkKind !== undefined ||
    body.linkAccountId !== undefined ||
    body.category !== undefined ||
    body.isIncome !== undefined;
  if (linkTouched || !isBudgetAccountLink(entry.linkKind)) {
    await assertLinkable(repository, repos.accounts, userId, entry);
  }
  if (entry.linkKind) {
    // A linked line stores no amount of its own: the stored 0 is never read.
    entry.amount = 0;
  }
  Object.assign(entry, rules);

  try {
    return await repository.save(entry);
  } catch (error) {
    throwLinkWriteError(error);
  }
}

const budgetEntryNotFound = () => new NotFoundException("Budget entry not found");

/** Claims `expected` on the user's entry: 404 when it is not theirs, 412 when it changed. */
async function claimBudgetEntry(
  em: EntityManager,
  userId: string,
  id: string,
  expected: Date,
): Promise<void> {
  const claim = await claimVersion(em.getRepository(BudgetEntry), { id, userId }, expected);
  if (claim === "missing") {
    throw budgetEntryNotFound();
  }
  if (claim === "stale") {
    throw preconditionFailed();
  }
}

export function createBudgetEntryIn(
  em: EntityManager,
  userId: string,
  body: CreateBudgetEntryRequest,
): Promise<BudgetEntry> {
  return createBudgetEntryWith(budgetReposOf(em), userId, body);
}

/** An update at `expected` only, inside the caller's transaction. */
export async function updateBudgetEntryIn(
  em: EntityManager,
  userId: string,
  id: string,
  body: UpdateBudgetEntryRequest,
  expected: Date,
  options?: BudgetUpdateOptions,
): Promise<BudgetEntry> {
  await claimBudgetEntry(em, userId, id, expected);
  return writeBudgetEntryUpdate(budgetReposOf(em), userId, id, body, options);
}

/** Deletes the entry at `expected` only (412 otherwise) and returns it as it was. */
export async function deleteBudgetEntryIn(
  em: EntityManager,
  userId: string,
  id: string,
  expected: Date,
): Promise<BudgetEntry> {
  await claimBudgetEntry(em, userId, id, expected);
  const repo = em.getRepository(BudgetEntry);
  const entry = await repo.findOne({ where: { id, userId }, lock: { mode: "pessimistic_write" } });
  if (!entry) {
    throw budgetEntryNotFound();
  }
  await repo.delete({ id, userId });
  return entry;
}

/**
 * A line may be linked only to a fact of its own kind (take-home pay on an income line, housing on
 * a spending line in the housing category, an account's monthly saving on a savings line, its
 * monthly payment on a debt line), and to a fact no other line of the user's is linked to: the
 * engine resolves one line per profile fact and one per account.
 *
 * A savings or debt line must name one of the caller's own accounts (audit slice 5). Another
 * user's account id is refused exactly as a missing one is (404), so the reply never says whether
 * the id exists. The account must be a savings or investment account for a savings line, and a
 * card, loan or overdraft for a debt line. No other line may name an account.
 */
async function assertLinkable(
  repository: Repository<BudgetEntry>,
  accounts: Repository<Account>,
  userId: string,
  entry: BudgetEntry,
): Promise<void> {
  const kind = entry.linkKind;
  if (!isBudgetAccountLink(kind)) {
    if (entry.linkAccountId !== null && entry.linkAccountId !== undefined) {
      throw new BadRequestException(ACCOUNT_LINK_ONLY_MESSAGE);
    }
    entry.linkAccountId = null;
    if (!kind) {
      return;
    }
    const fits =
      kind === "take_home"
        ? entry.isIncome
        : !entry.isIncome && entry.category === BUDGET_HOUSING_CATEGORY;
    if (!fits) {
      throw new BadRequestException(
        kind === "take_home"
          ? "Only an income line can use your take-home pay"
          : "Only a housing line can use your saved housing payment",
      );
    }
    const others = await repository.find({
      where: { userId, linkKind: kind },
      select: { id: true },
    });
    if (others.some((other) => other.id !== entry.id)) {
      throw new BadRequestException(LINK_TAKEN_MESSAGE);
    }
    return;
  }

  if (entry.isIncome || entry.category !== BUDGET_ACCOUNT_LINK_CATEGORY[kind]) {
    throw new BadRequestException(
      kind === "savings"
        ? "Only a line in Savings can use an account's monthly saving"
        : "Only a line in Debt can use an account's monthly payment",
    );
  }
  if (!entry.linkAccountId) {
    throw new BadRequestException("Choose the account this line uses");
  }
  // Scoped to the caller: another user's account is not found, never linked.
  const account = await accounts.findOne({
    where: { id: entry.linkAccountId, userId },
    select: { id: true, type: true, closedOn: true },
  });
  if (!account) {
    throw new NotFoundException("Account not found");
  }
  if (account.closedOn) {
    throw new BadRequestException("This account is closed, so a line cannot use it");
  }
  if (!accountFitsBudgetLink(kind, account.type)) {
    throw new BadRequestException(
      kind === "savings"
        ? "Only a savings or investment account can be used for a savings line"
        : "Only a card, loan or overdraft can be used for a debt line",
    );
  }
  const others = await repository.find({
    where: { userId, linkAccountId: entry.linkAccountId },
    select: { id: true },
  });
  if (others.some((other) => other.id !== entry.id)) {
    throw new BadRequestException(LINK_ACCOUNT_TAKEN_MESSAGE);
  }
}

const LINK_TAKEN_MESSAGE = "Another line already uses this saved figure";
const ACCOUNT_LINK_ONLY_MESSAGE = "Only a savings or debt line can be linked to an account";
const LINK_ACCOUNT_TAKEN_MESSAGE = "Another line already uses this account";

/** The Postgres error code and constraint of a failed write, from TypeORM's wrapper or the driver. */
interface PgErrorFields {
  code?: string;
  constraint?: string;
}

function pgError(err: unknown): PgErrorFields {
  if (!err || typeof err !== "object") {
    return {};
  }
  const e = err as {
    code?: string;
    constraint?: string;
    driverError?: { code?: string; constraint?: string };
  };
  return {
    code: e.code ?? e.driverError?.code,
    constraint: e.constraint ?? e.driverError?.constraint,
  };
}

/**
 * A write that raced past `assertLinkable` and hit the database's own guard: the one-line-per-fact
 * or one-line-per-account index (400), or the account foreign key, which fires when the account
 * was deleted in between or (never through the checks above) belongs to someone else (404, as
 * for any account the caller does not have). Or two saves of one line at once, each sound on its
 * own, whose dates or link contradict each other together (400). Any other error is thrown
 * unchanged.
 */
function throwLinkWriteError(err: unknown): never {
  const { code, constraint } = pgError(err);
  if (code === "23505" && constraint === LINK_KIND_UNIQUE_INDEX) {
    throw new BadRequestException(LINK_TAKEN_MESSAGE);
  }
  if (code === "23505" && constraint === LINK_ACCOUNT_UNIQUE_INDEX) {
    throw new BadRequestException(LINK_ACCOUNT_TAKEN_MESSAGE);
  }
  if (code === "23503" && constraint === LINK_ACCOUNT_FOREIGN_KEY) {
    throw new NotFoundException("Account not found");
  }
  if (code === "23514" && constraint === BUDGET_MONTHS_CHECK) {
    throw new BadRequestException(BUDGET_DATES_PROBLEM.order);
  }
  if (code === "23514" && constraint === LINKED_NO_CHANGES_CHECK) {
    throw new BadRequestException(LINKED_LINE_CHANGES_MESSAGE);
  }
  if (code === "23514" && constraint === DUE_MONTHS_YEARLY_CHECK) {
    throw new BadRequestException(BUDGET_BILL_PROBLEM.dueMonthsYearly);
  }
  if (code === "23514" && constraint === ONE_OFF_CHECK) {
    throw new BadRequestException(BUDGET_BILL_PROBLEM.oneOffPlain);
  }
  throw err;
}
