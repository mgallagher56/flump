import type {
  ChangeAction,
  ChangeConfirmation,
  ChangeKind,
  FeatureKey,
  PlanLimitKind,
} from "@flump/api-contract";
import type { ShortIdKind } from "@flump/mcp";
import type { EntityManager } from "typeorm";
import type { z } from "zod";
import type {
  JsonObject,
  JsonValue,
  StagedChange,
  UndoEntry,
} from "../entities/import-batch.entity";

/**
 * Marks an id in an id field (see `ChangeHandler.idFields`) that the MCP adapter could not resolve
 * but that matches a ref, so staging can swap in the id a record staged as an add in the same
 * change set will be saved at. It is never a UUID, so the kind's schema refuses one left as it is.
 */
export const STAGED_REF_PREFIX = "ref:";

/**
 * The version of a singleton record not saved yet (invoicing settings, a retirement plan): the
 * epoch, which no saved row's updated_at can be. A commit at this version creates the row only
 * while there is still none.
 */
export const ABSENT_VERSION = new Date(0);

/** What staging and review read about a change's target. */
export interface StageLoad {
  /** etagFor(updatedAt) of the target as it is now. */
  etag: string;
  /** The target's fields as the review page shows them (and as an edit's undo restores them). */
  prior: JsonObject;
  /** A domain rule refuses any change to it now (for example a work log entry on a live invoice). */
  blocked?: "locked";
  /** Whether a rule refuses an edit of these fields now, though another edit may go ahead. */
  locksEdit?: (fields: JsonObject) => boolean;
  /**
   * A rule refuses a delete of it now, though an edit may go ahead (for example a Self Assessment
   * record with a receipt attached, which an agent may not delete).
   */
  refusesDelete?:
    | "locked"
    | "has_receipt"
    | "bank_connected"
    | "has_mortgage"
    | "too_large_to_undo";
}

/** The refusal codes a domain write can name itself (see withChangeRefusal). */
export type DomainRefusalCode =
  | "entry_linked"
  | "number_taken"
  | "bank_connected"
  | "has_mortgage"
  | "month_recorded"
  | "bank_month_locked"
  | "too_large_to_undo";

/** The errors marked by withChangeRefusal, with their codes. */
const changeRefusals = new WeakMap<Error, DomainRefusalCode>();

/**
 * Marks a domain error with the change-set refusal code it means, so a commit can tell the user
 * why (a work log entry another invoice holds) instead of the generic `locked`. The error stays
 * the same class with the same HTTP body: the route's answer does not change.
 */
export function withChangeRefusal<E extends Error>(error: E, code: DomainRefusalCode): E {
  changeRefusals.set(error, code);
  return error;
}

/** The refusal code withChangeRefusal put on an error, or null. */
export function changeRefusalOf(error: unknown): DomainRefusalCode | null {
  return error instanceof Error ? (changeRefusals.get(error) ?? null) : null;
}

/**
 * A domain rule that refuses an add's or an edit's fields; `field` is a schema key, never a value.
 * `code` is the row error when it is not `invalid_fields`: the record moved on (stale_target), a
 * rule holds it now (locked), or a work log entry it names is on another invoice (entry_linked).
 */
export interface FieldsRefusal {
  field?: string;
  code?:
    | "stale_target"
    | "locked"
    | "home_pair_type"
    | "no_change"
    | "kind_not_available"
    | "retyped_in_set"
    | "account_not_countable"
    | "balances_missing"
    | "target_not_found"
    | DomainRefusalCode;
}

/**
 * What review and commit share across the rows of one call: every change being reviewed (or
 * committed). Built afresh for each call and used only before anything is written, so a handler
 * may key reads its rows share on the scope object (the invoicing settings read once, every work
 * log entry the invoices name read in one query).
 */
export interface ChangeScope {
  readonly changes: ReadonlyArray<StagedChange>;
  /**
   * At review, the refs of the rows that can be saved now (status `ready`), filled before any
   * `reviewContext` is called: a row's figures use another row's staged values only when that row
   * is ready. Empty at commit, where every ticked row is checked before anything is written.
   */
  readonly ready: ReadonlySet<string>;
  /**
   * One object per staging, review or commit call, shared by every scope that call builds
   * (staging builds one scope per row for checkSet). A handler keys reads of rows the call does
   * not write on it (an account's type and bank connection, read once for all its balances).
   */
  readonly call: ChangeCall;
}

/** The identity of one staging, review or commit call (see ChangeScope.call). */
export interface ChangeCall {
  readonly id: symbol;
}

const newChangeCall = (): ChangeCall => ({ id: Symbol("change-call") });

export const newChangeScope = (
  changes: ReadonlyArray<StagedChange>,
  ready: ReadonlySet<string> = new Set(),
  call: ChangeCall = newChangeCall(),
): ChangeScope => ({ changes, ready, call });

/**
 * A record a write saved again besides its own target (removing a draft unlinks its work log
 * entries; an account's type change re-signs its month-end values), with the version it had and
 * the one the write made. A later step of the same commit, or of the same undo, compares with the
 * version written here, so it does not read the set's own write as a change made outside it; a
 * record changed outside it still had another version, and stays a conflict (or kept).
 */
export interface MovedRecord {
  kind: ChangeKind;
  id: string;
  from: Date;
  to: Date;
}

/**
 * A refusal inside a batch hook (see ChangeHandler.applyEdits): the place of the change, in the
 * list the hook was given, that the one-record write would have refused first, and the error that
 * write would have thrown. The commit names that change's ref with the error's code, as for a
 * refusal of applyEdit; nothing is saved either way.
 */
export class ChangeBatchRefusal extends Error {
  constructor(
    readonly at: number,
    readonly refusal: unknown,
  ) {
    super("A change of the batch was refused");
  }
}

/**
 * A batch undo that met something only the one-entry undo decides (a value changed while the
 * batch ran, so a statement wrote fewer values than it planned; an undo entry that names another
 * month than its value). The undo rolls the batch back and undoes its entries one at a time (see
 * ChangeHandler.revertBatch). Any other error from a batch is a fault and is thrown on.
 */
export class ChangeBatchFallback extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ChangeBatchFallback";
  }
}

/** What a commit hands every batch hook: the one clock reading its rules and writes use. */
export interface BatchContext {
  now: Date;
}

/** An add as a batch hook takes it. */
interface BatchAdd<Add> {
  fields: Add;
  /** The id to save it at (see ChangeHandler.savesAtNewId). */
  id?: string;
}

/** An edit as a batch hook takes it: the target, its fields and the version to claim. */
interface BatchEdit<Edit> {
  id: string;
  fields: Edit;
  expected: Date;
}

/** A delete as a batch hook takes it. */
interface BatchDelete {
  id: string;
  expected: Date;
}

/** An undo entry as revertBatch takes it, with its written version parsed (null: none). */
export interface BatchRevert {
  entry: UndoEntry;
  written: Date | null;
}

/** What one undo step did (see ChangeHandler.revertBatch). */
export interface RevertOutcome {
  outcome: "restored" | "removed" | "kept";
  moved: ReadonlyArray<MovedRecord>;
}

export type ReviewValue = string | number | boolean | null;

export interface ReviewField {
  name: string;
  before: ReviewValue;
  after: ReviewValue;
  format: "text" | "money" | "date" | "number" | "entries";
}

interface ReviewProjection {
  title: string;
  fields: Array<ReviewField>;
}

export type NestedRef =
  | {
      readonly field: string;
      readonly list: string;
      readonly key: string;
      readonly kind: ChangeKind;
    }
  | {
      readonly field: string;
      readonly key: string;
      readonly kindKey: string;
      readonly kinds: Readonly<Record<string, ChangeKind>>;
    };

/**
 * One kind of record a change set can add, edit or delete. A handler holds no state and no Nest
 * dependencies: every method takes the caller's EntityManager, so staging, review, commit and undo
 * run in the caller's transaction (and under its per-user lock). The add and edit schemas are the
 * app's own strict request schemas, and every write goes through the domain's own write function,
 * so a change saved from a change set obeys exactly the rules of the form.
 */
export interface ChangeHandler<Add = unknown, Edit = unknown, Snap extends JsonValue = JsonValue> {
  kind: ChangeKind;
  /**
   * The prefix of the short ids the MCP list tool gives these records, which the MCP adapter
   * resolves over `listIds`; null for a kind with no list tool (or a singleton) yet.
   */
  shortIdKind: ShortIdKind | null;
  /**
   * True for a kind the user has at most one of (invoicing settings): an edit names no target,
   * and staging targets the user's own record, keyed by the user's id. Only `edit` applies.
   */
  singleton?: true;
  /**
   * Where the commit applies this kind's changes among the others: lower first, then adds, edits
   * and deletes. Default 0. Invoicing settings go first, because a new draft invoice takes its
   * number from them (and saving one moves the settings on, which an edit staged against the
   * earlier version would read as a conflict).
   */
  commitOrder?: number;
  /**
   * Fields that hold ids of the user's records of another kind (an invoice's work log entries),
   * as lists. The MCP adapter resolves the agent's short ids in them over the user's own records.
   * A ref that names a record staged as an add in the same change set becomes the id that add will
   * be saved at (`savesAtNewId`); one whose add was refused is refused too (`references_staged_add`).
   */
  idFields?: Readonly<Record<string, ChangeKind>>;
  /**
   * True for a kind whose adds get their id at staging (StagedChange.newId) and are saved at it, so
   * another change of the set can name one before it exists. Its writes take the id.
   */
  savesAtNewId?: true;
  /**
   * Optional: changes saved before the others of this kind, whatever their action: an invoice with
   * its own number, so a draft that takes the next number in the sequence steps over it.
   */
  commitsFirst?(change: StagedChange): boolean;
  /**
   * Fields that hold ids of the user's records of another kind, one id or a list (a balance's or
   * a goal's account, the accounts a retirement plan leaves out). The MCP adapter resolves the
   * agent's short ids in them as in `idFields`; unlike `idFields`, many changes may name the same
   * record. A ref that names a record staged as an add is refused, unless `takesStagedAdds`.
   */
  refFields?: Readonly<Record<string, ChangeKind>>;
  takesStagedAdds?: true;
  /**
   * Ids of the user's records of another kind held in a list inside a field, deeper than
   * `refFields` reach (a retirement plan's budget line target: `target.lineSettings[].budgetEntryId`
   * names budget entries), or in a field that is a list whose items say their own kind
   * (`goalOrder[]`). The MCP adapter resolves the agent's short ids there as in `refFields`.
   */
  nestedRefs?: ReadonlyArray<NestedRef>;
  /**
   * Optional: the record of another kind this change belongs to (a balance's account), from its
   * fields (an add) or its prior (an edit or delete). Staging refuses a change whose record the
   * same change set deletes, and the delete of a record another change of the set belongs to
   * (`deleted_in_set`), since the commit could save only one of them.
   */
  parentOf?(change: StagedChange): { kind: ChangeKind; id: string } | null;
  endsRecord?(change: StagedChange): boolean;
  /**
   * Optional: whether a target id has the shape of this kind's ids, checked before any read. The
   * default is a UUID; a kind keyed by an integer (a month-end balance) says so here.
   */
  isTargetId?(id: string): boolean;
  /**
   * Optional: fields whose edit needs the user to confirm a warning in Flump before it is saved
   * (the invoicing settings' business details, which every invoice prints), and the confirmation
   * it needs. Such a row starts unticked at review, and the commit refuses it ticked without the
   * matching confirm flag, before anything is written. An edit naming one of them names no other
   * field (`separate_change`), so the warning holds back nothing else.
   */
  confirmFields?: {
    readonly fields: ReadonlyArray<string>;
    readonly confirm: ChangeConfirmation | ((fields: JsonObject) => ChangeConfirmation);
  };
  /**
   * Optional: the plan limit a change counts against (an invoice issued), checked for every ticked
   * change together before anything is written, under `lock`, which the kind's own route holds too.
   */
  planLimit?: {
    readonly limit: PlanLimitKind;
    counts(change: StagedChange): boolean;
    lock(em: EntityManager, userId: string): Promise<void>;
  };
  /**
   * Optional: the numbers of the invoices an undo of these entries would put back to draft, for the
   * undo's own warning. Only those the undo would change; the person may have sent them since.
   */
  backToDraft?(
    em: EntityManager,
    userId: string,
    entries: ReadonlyArray<UndoEntry>,
  ): Promise<Array<string>>;
  /**
   * Optional: fields no MCP tool returns, so an agent cannot read them (the business details, an
   * invoice's client email, client address and notes). Staging never refuses an edit naming one
   * as `no_change`, since that answer would tell the agent its guess matches what is saved, and a
   * staged edit keeps one in its prior values only when it edits it.
   */
  unreadFields?: ReadonlyArray<string>;
  detailFields?: ReadonlyArray<string>;
  actions: ReadonlyArray<ChangeAction>;
  addSchema: z.ZodType<Add> | null;
  editSchema: z.ZodType<Edit> | null;
  snapshotSchema: z.ZodType<Snap>;
  /** The ids of the user's records of this kind (for resolving the agent's short ids). */
  listIds(em: EntityManager, userId: string): Promise<Array<{ id: string }>>;
  /**
   * The user's record as it is now, or null when it does not exist or is another user's. `scope`
   * (staging, review and commit checks, before anything is written) keys reads shared by rows.
   */
  loadForStage(
    em: EntityManager,
    userId: string,
    targetId: string,
    scope?: ChangeScope,
  ): Promise<StageLoad | null>;
  /**
   * Optional: reads in a few queries, for every change of this kind in `changes`, what
   * loadForStage, checkFields and recheck would read one row at a time, keyed on `scope.call`, so
   * the checks of a large change set cost no query a row. Called by staging, review and commit
   * before their checks, and never after anything is written. `changes` may hold rows staging has
   * not checked yet: anything that does not parse is left for the one-row reads.
   */
  preload?(
    em: EntityManager,
    userId: string,
    changes: ReadonlyArray<StagedChange>,
    scope: ChangeScope,
  ): Promise<void>;
  /**
   * Optional batch forms of applyAdd, applyEdit and applyDelete, for kinds a change set can hold
   * thousands of (month-end balances; work log, Self Assessment and budget adds). The commit hands every change of this kind
   * and action at its commitOrder as one run, in the order staged (it saves them together, before
   * the other kinds' changes of that order and action, or after every kind at that order or later
   * for a kind with locksLate: see `orderForCommit` in changes.service-helpers.ts),
   * and the hook returns, in the same order, exactly what the one-record write would have
   * returned for each, saved through the same domain rules, in a few statements, at `context.now`.
   * A change the one-record writes would have refused is refused with ChangeBatchRefusal: the
   * first such change in order, with the error its write would throw. Without a hook, the commit
   * calls the one-record write for each change.
   *
   * Because the commit moves these changes past other kinds' changes, a kind with a batch hook
   * must neither read nor write, in any write or undo, a record or column that a kind it passes
   * writes or reads (for balances: month-end values and the account's balance and version, which
   * no kind at order 0 or later touches; for work log entries, which only invoices, at order 1,
   * touch).
   */
  applyAdds?(
    em: EntityManager,
    userId: string,
    adds: ReadonlyArray<BatchAdd<Add>>,
    context: BatchContext,
  ): Promise<Array<{ id: string; updatedAt: Date; undo?: JsonObject }>>;
  applyEdits?(
    em: EntityManager,
    userId: string,
    edits: ReadonlyArray<BatchEdit<Edit>>,
    context: BatchContext,
  ): Promise<Array<{ updatedAt: Date; moved?: ReadonlyArray<MovedRecord>; undo?: JsonObject }>>;
  applyDeletes?(
    em: EntityManager,
    userId: string,
    deletes: ReadonlyArray<BatchDelete>,
    context: BatchContext,
  ): Promise<Array<{ snapshot: Snap; moved?: ReadonlyArray<MovedRecord> }>>;
  /**
   * Optional: the user's accounts that the writes of this kind's changes (`changes`, the commit's
   * ticked rows) or the undos of its entries (`entries`) will lock (FOR UPDATE or FOR SHARE): a
   * balance's account, an edited or deleted account, the property a restored mortgage links to, a
   * mortgage linked since to a property an edit's undo turns back to its earlier type.
   * Reads only. The commit and the undo lock the accounts of every kind with this hook together,
   * once, in id order (the order of the bank sync), just before the first run of any such kind
   * (LocksForWrites in changes.service-helpers.ts), so no later write locks a lower id after a
   * higher one, whichever order the agent staged them in. Until then no account is locked: the
   * runs of other kinds before it hold none.
   */
  lockedAccounts?(
    em: EntityManager,
    userId: string,
    records: { changes: ReadonlyArray<StagedChange> } | { entries: ReadonlyArray<UndoEntry> },
  ): Promise<ReadonlyArray<string>>;
  /**
   * Optional: true for a kind whose changes take their locks as late as they can (balances, whose
   * accounts the bank sync and the user's own writes wait on). Its changes go after every kind at
   * its commitOrder or later, at commit and at undo (`orderForCommit` and `orderForUndo` in
   * changes.service-helpers.ts), so when the set holds no change of a kind at a lower order that
   * locks accounts (account edits and deletes, at -1), its accounts stay unlocked while the other
   * kinds' one-row writes run. So its writes and undos must neither read nor write what those
   * kinds' writes and undos read or write.
   */
  locksLate?: boolean;
  apartFromImports?: true;
  areasSet?(change: StagedChange): ReadonlyArray<FeatureKey>;
  needsPlus?(change: StagedChange): boolean;
  /**
   * Optional batch form of an undo: a run of consecutive undo entries of this kind, in undo order
   * (last change first), each undone exactly as undoAdd, undoEdit or restore would undo it one
   * after another, or kept for the same reasons (changed since, a rule that refuses it now), in a
   * few statements. Returns each entry's outcome, in the same order. The undo runs it in a
   * savepoint. When the batch meets something only the one-entry undo decides, it throws
   * ChangeBatchFallback (or a refusal, a ZodError or an integrity violation from a statement):
   * the undo rolls the savepoint back, logs a warning and undoes the run one entry at a time. Any
   * other error is a fault and fails the undo.
   */
  revertBatch?(
    em: EntityManager,
    userId: string,
    entries: ReadonlyArray<BatchRevert>,
  ): Promise<Array<RevertOutcome>>;
  /**
   * Optional: the actions revertBatch takes (default: all three). A run of this kind's entries
   * holds only these; an entry of another action is undone one at a time, as without a hook.
   */
  revertsInBatch?: ReadonlyArray<ChangeAction>;
  /**
   * Optional: whether the domain write would refuse these parsed fields now, for a rule the schema
   * cannot see (one that reads other rows, or the merged record of an edit). Called at staging
   * only, inside the staging transaction, so a refusal is a row error and never a failed commit.
   * An edit carries the target's `prior` as loadForStage read it, so a rule on the merged record
   * alone runs in memory. Null when the write would go ahead.
   */
  checkFields?(
    em: EntityManager,
    userId: string,
    change:
      | { action: "add"; fields: Add }
      | { action: "edit"; targetId: string; fields: Edit; expected: Date; prior: JsonObject },
    scope?: ChangeScope,
  ): Promise<FieldsRefusal | null>;
  /**
   * Optional: a rule staging checked that can stop holding after it, because it reads other rows
   * (a work log entry put on another invoice since, or named by two invoices of the change set).
   * Review and commit call it for adds and edits, before anything is written, so review flags the
   * row and the commit refuses it up front rather than failing part way. Reads only.
   */
  recheck?(
    em: EntityManager,
    userId: string,
    change: StagedChange,
    scope: ChangeScope,
  ): Promise<FieldsRefusal | null>;
  /**
   * Optional: a rule over the change set as a whole, which no single row breaks alone (two balance
   * adds for the same month, goal adds that together pass a cap). `scope.changes` holds the set in
   * staged order; a row is refused only for the rows before it, so the first of a clashing pair
   * stays. Called at staging (the set staged so far, this row last), and at review and commit for
   * adds and edits. Reads only.
   */
  checkSet?(
    em: EntityManager,
    userId: string,
    change: StagedChange,
    scope: ChangeScope,
  ): Promise<FieldsRefusal | null>;
  /**
   * Optional: the refs of other rows of the change set whose staged values this row's review uses
   * (a draft's totals from a work log edit of an entry it names). The review lists those that are
   * ready (`requires`), and the commit refuses this row ticked without one of them that is ready
   * (`requires_change`), so what the review showed is what is saved.
   */
  uses?(change: StagedChange, staged: ReadonlyArray<StagedChange>): Array<string>;
  /** True when the user already has a record that looks like this add. */
  findDuplicate(em: EntityManager, userId: string, fields: Add): Promise<boolean>;
  /**
   * Optional batch form of findDuplicate, for kinds a change set can hold thousands of adds of:
   * for each add, in the same order, what findDuplicate would answer, in a few queries. The review
   * page calls it once for every add of the kind; without it, findDuplicate is called for each.
   */
  findDuplicates?(
    em: EntityManager,
    userId: string,
    adds: ReadonlyArray<Add>,
  ): Promise<Array<boolean>>;
  /**
   * `undo`: what the add's undo needs besides removing the record (the account balance a
   * month-end value replaced), kept as the undo entry's snapshot and handed to `undoAdd`.
   * `newId`: the id to save it at, for a kind with `savesAtNewId`.
   */
  applyAdd(
    em: EntityManager,
    userId: string,
    fields: Add,
    newId?: string,
  ): Promise<{ id: string; updatedAt: Date; undo?: JsonObject }>;
  /**
   * Optional: undoes an add at `expected` only (as applyDelete would), with the `undo` its
   * applyAdd returned (null when it returned none). Without it, an add's undo is applyDelete.
   */
  undoAdd?(
    em: EntityManager,
    userId: string,
    id: string,
    undo: JsonValue,
    expected: Date,
  ): Promise<{ moved?: ReadonlyArray<MovedRecord> }>;
  /**
   * Writes at `expected` only; a 412, 404 or 409 from the domain means the change cannot apply.
   * `moved`: other records the write saved again (an account's type change re-signs its month-end
   * values); a later change of the same commit staged against the version one had compares with
   * the version written here (see MovedRecord). `undo`: what the write changed outside the record
   * that its undo must put back (the student loan plan it gave the profile), passed to
   * editSnapshot.
   */
  applyEdit(
    em: EntityManager,
    userId: string,
    id: string,
    fields: Edit,
    expected: Date,
  ): Promise<{ updatedAt: Date; moved?: ReadonlyArray<MovedRecord>; undo?: JsonObject }>;
  /**
   * What an edit's undo keeps, from the target's prior values: at least the edited fields, plus
   * any value the domain write derives from them (the work log's amount), so the undo can put the
   * record back exactly as it was. `applied` is the `undo` applyEdit returned, if any.
   */
  editSnapshot(prior: JsonObject, edited: Edit, applied?: JsonObject): JsonObject;
  /**
   * Writes an edit's snapshot back at `expected` only (a 412, 404 or 409 keeps the record), with
   * every stored value as it was: a derived value comes from the snapshot, never recalculated.
   */
  undoEdit(
    em: EntityManager,
    userId: string,
    id: string,
    snapshot: JsonValue,
    expected: Date,
  ): Promise<{ updatedAt: Date; moved?: ReadonlyArray<MovedRecord> }>;
  /** `moved`: other records the delete saved again (see MovedRecord); the undo reads it. */
  applyDelete(
    em: EntityManager,
    userId: string,
    id: string,
    expected: Date,
  ): Promise<{ snapshot: Snap; moved?: ReadonlyArray<MovedRecord> }>;
  /**
   * Optional: called on each of this kind's undo entries once the commit's last write is done, in
   * the commit's transaction. A record that later changes of the same commit write again (saving
   * a new draft moves the invoicing settings on) takes its version from here, so its undo does not
   * read the commit's own writes as a change made since.
   */
  settleUndo?(em: EntityManager, userId: string, entry: UndoEntry): Promise<UndoEntry>;
  /**
   * Optional batch form of settleUndo for kinds a change set can hold thousands of: every one of
   * this kind's undo entries, in commit order, settled in a few queries exactly as settleUndo
   * settles each, returned in the same order.
   */
  settleUndos?(
    em: EntityManager,
    userId: string,
    entries: ReadonlyArray<UndoEntry>,
  ): Promise<Array<UndoEntry>>;
  /**
   * Puts a deleted record back with its id and creation time; `kept` when the id exists again.
   * `moved`: other records the restore saved again (see MovedRecord), as an undo step reports them.
   */
  restore(
    em: EntityManager,
    userId: string,
    snapshot: Snap,
  ): Promise<"restored" | "kept" | { outcome: "restored"; moved: ReadonlyArray<MovedRecord> }>;
  /**
   * Optional: figures the review page shows that the staged fields alone cannot give (an invoice's
   * totals from the work log entries it names). Reads the user's own records only; never writes.
   * Called for every change when the review page is built, and passed to `project`; reads shared
   * by the rows are keyed on the scope.
   */
  reviewContext?(
    em: EntityManager,
    userId: string,
    change: StagedChange,
    current: JsonObject | null,
    scope: ChangeScope,
  ): Promise<JsonObject | null>;
  /** The review page's view of a change; a delete's title comes from the live record. */
  project(
    change: StagedChange,
    current: JsonObject | null,
    context?: JsonObject | null,
  ): ReviewProjection;
}

/** Whether an edit names a field the agent may be unable to read (`unreadFields`, `detailFields`). */
export function namesUnreadField(
  handler: Pick<ChangeHandler, "unreadFields" | "detailFields">,
  fields: JsonObject,
): boolean {
  return [...(handler.unreadFields ?? []), ...(handler.detailFields ?? [])].some((name) =>
    Object.hasOwn(fields, name),
  );
}

/**
 * The prior values a staged edit keeps: the unread fields only when the edit names them (see
 * ChangeHandler.unreadFields), so a change set holds no more of the user's text than it changes.
 */
export function priorForEdit(
  handler: Pick<ChangeHandler, "unreadFields">,
  prior: JsonObject,
  fields: JsonObject,
): JsonObject {
  const unread = handler.unreadFields ?? [];
  return Object.fromEntries(
    Object.entries(prior).filter(([name]) => !unread.includes(name) || Object.hasOwn(fields, name)),
  );
}

/**
 * The confirmation a staged change needs before it is saved (see ChangeHandler.confirmFields), or
 * null: an edit that names any of the handler's confirm fields.
 */
export function confirmationOf(
  handler: Pick<ChangeHandler, "confirmFields">,
  change: Pick<StagedChange, "action" | "fields">,
): ChangeConfirmation | null {
  const rule = handler.confirmFields;
  if (!rule || change.action !== "edit" || !change.fields) {
    return null;
  }
  const fields = change.fields;
  if (!rule.fields.some((name) => Object.hasOwn(fields, name))) {
    return null;
  }
  return typeof rule.confirm === "function" ? rule.confirm(fields) : rule.confirm;
}
