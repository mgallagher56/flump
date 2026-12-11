import type { ChangeAction, ChangeKind } from "@flump/api-contract";
import type { ShortIdKind } from "@flump/mcp";
import type { EntityManager } from "typeorm";
import type { z } from "zod";
import type { JsonObject, JsonValue, StagedChange } from "../entities/import-batch.entity";

/**
 * Marks an id in an id field (see `ChangeHandler.idFields`) that the MCP adapter could not resolve
 * but that matches a ref, so staging can tell a record staged as an add in the same change set
 * from an id that names nothing. It is never a UUID, so the kind's schema refuses it either way.
 */
export const STAGED_REF_PREFIX = "ref:";

/** What staging and review read about a change's target. */
export interface StageLoad {
  /** etagFor(updatedAt) of the target as it is now. */
  etag: string;
  /** The target's fields as the review page shows them (and as an edit's undo restores them). */
  prior: JsonObject;
  /** A domain rule refuses any change to it now (for example a work log entry on a live invoice). */
  blocked?: "locked";
  /**
   * A rule refuses a delete of it now, though an edit may go ahead (for example a Self Assessment
   * record with a receipt attached, which an agent may not delete).
   */
  refusesDelete?: "has_receipt";
}

/**
 * A domain rule that refuses an add's or an edit's fields; `field` is a schema key, never a value.
 * `code` is the row error when it is not `invalid_fields`: the record moved on (stale_target) or a
 * rule holds it now (locked).
 */
export interface FieldsRefusal {
  field?: string;
  code?: "stale_target" | "locked";
}

export type ReviewValue = string | number | boolean | null;

export interface ReviewField {
  name: string;
  before: ReviewValue;
  after: ReviewValue;
  format: "text" | "money" | "date" | "number";
}

interface ReviewProjection {
  title: string;
  fields: Array<ReviewField>;
}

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
   * as lists. The MCP adapter resolves the agent's short ids in them over the user's own records;
   * an id that names a record staged as an add in the same change set is refused
   * (`references_staged_add`), since it has no id until the commit.
   */
  idFields?: Readonly<Record<string, ChangeKind>>;
  actions: ReadonlyArray<ChangeAction>;
  addSchema: z.ZodType<Add> | null;
  editSchema: z.ZodType<Edit> | null;
  snapshotSchema: z.ZodType<Snap>;
  /** The ids of the user's records of this kind (for resolving the agent's short ids). */
  listIds(em: EntityManager, userId: string): Promise<Array<{ id: string }>>;
  /** The user's record as it is now, or null when it does not exist or is another user's. */
  loadForStage(em: EntityManager, userId: string, targetId: string): Promise<StageLoad | null>;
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
  ): Promise<FieldsRefusal | null>;
  /** True when the user already has a record that looks like this add. */
  findDuplicate(em: EntityManager, userId: string, fields: Add): Promise<boolean>;
  applyAdd(
    em: EntityManager,
    userId: string,
    fields: Add,
  ): Promise<{ id: string; updatedAt: Date }>;
  /** Writes at `expected` only; a 412, 404 or 409 from the domain means the change cannot apply. */
  applyEdit(
    em: EntityManager,
    userId: string,
    id: string,
    fields: Edit,
    expected: Date,
  ): Promise<{ updatedAt: Date }>;
  /**
   * What an edit's undo keeps, from the target's prior values: at least the edited fields, plus
   * any value the domain write derives from them (the work log's amount), so the undo can put the
   * record back exactly as it was.
   */
  editSnapshot(prior: JsonObject, edited: Edit): JsonObject;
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
  ): Promise<{ updatedAt: Date }>;
  applyDelete(
    em: EntityManager,
    userId: string,
    id: string,
    expected: Date,
  ): Promise<{ snapshot: Snap }>;
  /** Puts a deleted record back with its id and creation time; `kept` when the id exists again. */
  restore(em: EntityManager, userId: string, snapshot: Snap): Promise<"restored" | "kept">;
  /**
   * Optional: figures the review page shows that the staged fields alone cannot give (an invoice's
   * totals from the work log entries it names). Reads the user's own records only; never writes.
   * Called for adds and edits when the review page is built, and passed to `project`.
   */
  reviewContext?(
    em: EntityManager,
    userId: string,
    change: StagedChange,
    current: JsonObject | null,
  ): Promise<JsonObject | null>;
  /** The review page's view of a change; a delete's title comes from the live record. */
  project(
    change: StagedChange,
    current: JsonObject | null,
    context?: JsonObject | null,
  ): ReviewProjection;
}
