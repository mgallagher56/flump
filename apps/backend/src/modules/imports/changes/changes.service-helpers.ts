import { etagFor, parseEtag, StageChangesRequest } from "@flump/api-contract";
import type { ChangeValidationCode } from "@flump/api-contract";
import {
  BadRequestException,
  ConflictException,
  HttpException,
  NotFoundException,
  PreconditionFailedException,
} from "@nestjs/common";
import { QueryFailedError } from "typeorm";
import type { EntityManager } from "typeorm";
import { z, ZodError } from "zod";
import type { ChangeHandler } from "../../../changes/change-handler";
import { handlerFor } from "../../../changes/change-registry";
import type { ChangeHandlers } from "../../../changes/change-registry";
import type {
  JsonObject,
  JsonValue,
  StagedChange,
  UndoEntry,
} from "../../../entities/import-batch.entity";
import { UUID } from "../../snapshots/snapshot-rules";
import { NOT_FOUND } from "../import-helpers";
import { MAX_IMPORT_ROWS } from "../imports.types";
import type { ChangeError, ChangePreview, StageChangesInput } from "../imports.types";

/** Staging, review, commit and undo of change sets, behind ImportsService (spec sections 1, 4). */

export interface ParsedStageChanges {
  key: string;
  batchId?: string;
  changes: StageChangesRequest["changes"];
}

/**
 * Re-validates the staging input (the adapter parses it too). The row cap comes first, with the
 * cap message the adapter maps to LIMIT_EXCEEDED. Messages name a path, never a value.
 */
export function parseStageChanges(input: StageChangesInput): ParsedStageChanges {
  const raw: unknown = input;
  if (
    typeof raw === "object" &&
    raw !== null &&
    "changes" in raw &&
    Array.isArray(raw.changes) &&
    raw.changes.length > MAX_IMPORT_ROWS
  ) {
    throw new BadRequestException(`At most ${MAX_IMPORT_ROWS} rows per import`);
  }
  if (
    typeof raw === "object" &&
    raw !== null &&
    "batchId" in raw &&
    raw.batchId !== undefined &&
    (typeof raw.batchId !== "string" || !UUID.test(raw.batchId))
  ) {
    throw new NotFoundException(NOT_FOUND);
  }
  const parsed = StageChangesRequest.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue?.path.join(".") ?? "";
    throw new BadRequestException(`Invalid change set input${path ? ` at ${path}` : ""}`);
  }
  return {
    key: parsed.data.idempotencyKey,
    ...(parsed.data.batchId && { batchId: parsed.data.batchId.toLowerCase() }),
    changes: parsed.data.changes,
  };
}

/**
 * The part of an issue path made of the schema's own object keys: it stops at the first segment
 * that is not a key of an object shape (a record's key, an array index), so a key the caller chose
 * is never echoed back. Null when not even the first segment is a schema key.
 */
function schemaKeyPath(schema: z.ZodType, path: ReadonlyArray<PropertyKey>): string | null {
  const keys: Array<string> = [];
  let node: unknown = schema;
  for (const segment of path) {
    while (node instanceof z.ZodOptional || node instanceof z.ZodNullable) {
      node = node.unwrap();
    }
    if (
      !(node instanceof z.ZodObject) ||
      typeof segment !== "string" ||
      !Object.hasOwn(node.shape, segment)
    ) {
      break;
    }
    keys.push(segment);
    node = node.shape[segment];
  }
  return keys.length > 0 ? keys.join(".") : null;
}

/** The first schema problem of a row's fields as a change error: a schema key path, never a value. */
function fieldsError(ref: string, schema: z.ZodType, error: ZodError): ChangeError {
  const issue = error.issues[0];
  // An unknown key is the caller's text, not a schema key: it is never echoed back.
  if (issue?.code === "unrecognized_keys") {
    return { ref, code: "unknown_field" };
  }
  const field = issue ? schemaKeyPath(schema, issue.path) : null;
  return { ref, code: "invalid_fields", ...(field !== null && { field }) };
}

/** A field value as the form would store it: text trimmed, empty text and absence as null. */
const normalise = (value: JsonValue | undefined): JsonValue => {
  if (value === undefined) {
    return null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  }
  return value;
};

/** True when every field of the edit already holds that value (as the form would store it). */
const isNoChange = (fields: JsonObject, prior: JsonObject): boolean =>
  Object.entries(fields).every(([k, v]) => normalise(v) === normalise(prior[k]));

const JsonFields = z.record(z.string(), z.json());

/** A schema's parsed output as stored JSON: the kinds' schemas hold JSON values only. */
const toJsonObject = (value: unknown): JsonObject => JsonFields.parse(value);

const targetKey = (kind: string, id: string) => `${kind}:${id}`;

/**
 * Checks each incoming change against its kind's handler and the user's live records, in input
 * order. Accepted changes carry the parsed fields, the target's version and its prior values.
 * Every refusal is a row error; nothing here throws for one bad row.
 */
export async function validateChanges(
  handlers: ChangeHandlers,
  m: EntityManager,
  userId: string,
  existing: ReadonlyArray<StagedChange>,
  incoming: ParsedStageChanges["changes"],
): Promise<{ accepted: Array<StagedChange>; errors: Array<ChangeError> }> {
  const refs = new Set(existing.map((c) => c.ref));
  const targets = new Set(
    existing.flatMap((c) => (c.targetId ? [targetKey(c.kind, c.targetId)] : [])),
  );
  const accepted: Array<StagedChange> = [];
  const errors: Array<ChangeError> = [];
  for (const row of incoming) {
    const result = await validateOne(handlers, m, userId, row, refs, targets);
    if ("code" in result) {
      errors.push(result);
      continue;
    }
    refs.add(result.ref);
    if (result.targetId) {
      targets.add(targetKey(result.kind, result.targetId));
    }
    accepted.push(result);
  }
  return { accepted, errors };
}

async function validateOne(
  handlers: ChangeHandlers,
  m: EntityManager,
  userId: string,
  row: ParsedStageChanges["changes"][number],
  refs: Set<string>,
  targets: Set<string>,
): Promise<StagedChange | ChangeError> {
  const { ref, action } = row;
  if (refs.has(ref)) {
    return { ref, code: "duplicate_ref" };
  }
  const handler = handlerFor(handlers, row.kind);
  if (!handler || !handler.actions.includes(action)) {
    return { ref, code: "kind_not_available" };
  }
  const kind = handler.kind;
  if (action === "delete" && row.fields !== undefined) {
    return { ref, code: "fields_on_delete" };
  }

  if (action === "add") {
    if (row.targetId !== undefined || row.version !== undefined) {
      return { ref, code: "unknown_field" };
    }
    if (!handler.addSchema) {
      return { ref, code: "kind_not_available" };
    }
    const parsed = handler.addSchema.safeParse(row.fields ?? {});
    if (!parsed.success) {
      return fieldsError(ref, handler.addSchema, parsed.error);
    }
    const refused = await handler.checkFields?.(m, userId, { action, fields: parsed.data });
    if (refused) {
      return { ref, code: "invalid_fields", ...(refused.field && { field: refused.field }) };
    }
    return { ref, kind, action, fields: toJsonObject(parsed.data) };
  }

  if (row.targetId === undefined) {
    return { ref, code: "missing_target" };
  }
  // Not a UUID, missing, or another user's: the same answer, so ids cannot be probed.
  const targetId = row.targetId.toLowerCase();
  const load = UUID.test(targetId) ? await handler.loadForStage(m, userId, targetId) : null;
  if (!load) {
    return { ref, code: "target_not_found" };
  }
  if (targets.has(targetKey(kind, targetId))) {
    return { ref, code: "duplicate_target" };
  }
  if (row.version !== undefined) {
    const sent = parseEtag(row.version);
    const current = parseEtag(load.etag);
    if (!sent || !current || sent.getTime() !== current.getTime()) {
      return { ref, code: "stale_target" };
    }
  }
  if (load.blocked) {
    return { ref, code: load.blocked };
  }

  if (action === "delete") {
    if (load.refusesDelete) {
      return { ref, code: load.refusesDelete };
    }
    return { ref, kind, action, targetId, baseEtag: load.etag, prior: load.prior };
  }
  if (!handler.editSchema) {
    return { ref, code: "kind_not_available" };
  }
  const parsed = handler.editSchema.safeParse(row.fields ?? {});
  if (!parsed.success) {
    return fieldsError(ref, handler.editSchema, parsed.error);
  }
  const fields = toJsonObject(parsed.data);
  if (Object.keys(fields).length === 0 || isNoChange(fields, load.prior)) {
    return { ref, code: "no_change" };
  }
  const expected = parseEtag(load.etag);
  const refused =
    expected &&
    (await handler.checkFields?.(m, userId, {
      action,
      targetId,
      fields: parsed.data,
      expected,
    }));
  if (refused) {
    return { ref, code: "invalid_fields", ...(refused.field && { field: refused.field }) };
  }
  return { ref, kind, action, targetId, baseEtag: load.etag, fields, prior: load.prior };
}

type ChangeStatus =
  | { status: "ready"; current: JsonObject | null }
  | {
      status: "conflict" | "blocked";
      code: ChangeValidationCode;
      current: JsonObject | null;
    };

/**
 * Whether a staged change can still be saved: its target must exist at the version read at
 * staging, and no domain rule may refuse it now. The one check behind review and commit.
 */
async function checkChange(
  m: EntityManager,
  userId: string,
  handler: ChangeHandler,
  change: StagedChange,
): Promise<ChangeStatus> {
  if (change.action === "add" || !change.targetId) {
    return { status: "ready", current: null };
  }
  const load = await handler.loadForStage(m, userId, change.targetId);
  if (!load) {
    return { status: "conflict", code: "target_not_found", current: null };
  }
  if (load.etag !== change.baseEtag) {
    return { status: "conflict", code: "stale_target", current: load.prior };
  }
  if (load.blocked) {
    return { status: "blocked", code: load.blocked, current: load.prior };
  }
  if (change.action === "delete" && load.refusesDelete) {
    return { status: "blocked", code: load.refusesDelete, current: load.prior };
  }
  return { status: "ready", current: load.prior };
}

const requireHandler = (handlers: ChangeHandlers, kind: string): ChangeHandler => {
  const handler = handlerFor(handlers, kind);
  if (!handler) {
    // A staged kind always had a handler when it was staged; a release never removes one.
    throw new Error(`No change handler for kind ${kind}`);
  }
  return handler;
};

/** The review page's rows, in staged order. Reads only. */
export async function previewChanges(
  handlers: ChangeHandlers,
  m: EntityManager,
  userId: string,
  changes: ReadonlyArray<StagedChange>,
): Promise<Array<ChangePreview>> {
  const out: Array<ChangePreview> = [];
  for (const change of changes) {
    const handler = requireHandler(handlers, change.kind);
    const check = await checkChange(m, userId, handler, change);
    // An add whose fields no longer parse is refused at commit (invalid_fields), not here.
    const parsedAdd = change.action === "add" ? handler.addSchema?.safeParse(change.fields) : null;
    const possibleDuplicate = parsedAdd?.success
      ? await handler.findDuplicate(m, userId, parsedAdd.data)
      : false;
    const projection = handler.project(change, check.current);
    out.push({
      ref: change.ref,
      kind: change.kind,
      action: change.action,
      status: check.status,
      ...(check.status !== "ready" && { code: check.code }),
      possibleDuplicate,
      title: projection.title,
      fields: projection.fields,
    });
  }
  return out;
}

const ACTION_ORDER = { add: 0, edit: 1, delete: 2 } as const;

/** 409 `import_conflict`: the commit rolls back whole and names each refused ref. */
const importConflict = (conflicts: Array<{ ref: string; code: ChangeValidationCode }>) =>
  new ConflictException({
    code: "import_conflict",
    message: "Some changes can no longer be saved. Nothing was saved. Review the changes again.",
    conflicts,
  });

/** The change code for a domain refusal at apply time, or null for an unexpected error. */
function refusalCode(error: unknown): ChangeValidationCode | null {
  if (error instanceof PreconditionFailedException) {
    return "stale_target";
  }
  if (error instanceof NotFoundException) {
    return "target_not_found";
  }
  if (error instanceof ConflictException) {
    return "locked";
  }
  // A domain rule the staging check passed refuses the fields now (another line took the link).
  if (error instanceof ZodError || error instanceof BadRequestException) {
    return "invalid_fields";
  }
  return null;
}

async function applyOne(
  m: EntityManager,
  userId: string,
  handler: ChangeHandler,
  change: StagedChange,
): Promise<UndoEntry> {
  const base = { ref: change.ref, kind: change.kind, action: change.action };
  if (change.action === "add") {
    if (!handler.addSchema) {
      throw new Error(`Kind ${change.kind} has no add schema`);
    }
    const added = await handler.applyAdd(m, userId, handler.addSchema.parse(change.fields));
    return { ...base, targetId: added.id, writtenEtag: etagFor(added.updatedAt), snapshot: null };
  }
  const targetId = change.targetId;
  const expected = parseEtag(change.baseEtag ?? "");
  if (!targetId || !expected) {
    throw new PreconditionFailedException();
  }
  if (change.action === "edit") {
    if (!handler.editSchema) {
      throw new Error(`Kind ${change.kind} has no edit schema`);
    }
    const fields = handler.editSchema.parse(change.fields);
    const edited = await handler.applyEdit(m, userId, targetId, fields, expected);
    // The handler keeps the edited fields' prior values and any value derived from them.
    const snapshot = handler.editSnapshot(change.prior ?? {}, fields);
    return { ...base, targetId, writtenEtag: etagFor(edited.updatedAt), snapshot };
  }
  const deleted = await handler.applyDelete(m, userId, targetId, expected);
  return { ...base, targetId, writtenEtag: null, snapshot: deleted.snapshot };
}

/**
 * Applies the ticked changes in one transaction (the caller's): every one is checked first, so a
 * conflict refuses the commit before anything is written; then adds, edits and deletes, each
 * through its domain write at the version read at staging. A refusal at apply time (a race) is a
 * conflict too, and the caller's transaction rolls back whole.
 */
export async function applyChanges(
  handlers: ChangeHandlers,
  m: EntityManager,
  userId: string,
  ticked: ReadonlyArray<StagedChange>,
): Promise<Array<UndoEntry>> {
  const conflicts: Array<{ ref: string; code: ChangeValidationCode }> = [];
  for (const change of ticked) {
    const check = await checkChange(m, userId, requireHandler(handlers, change.kind), change);
    if (check.status !== "ready") {
      conflicts.push({ ref: change.ref, code: check.code });
    }
  }
  if (conflicts.length > 0) {
    throw importConflict(conflicts);
  }
  const ordered = [...ticked].sort((a, b) => ACTION_ORDER[a.action] - ACTION_ORDER[b.action]);
  const undo: Array<UndoEntry> = [];
  for (const change of ordered) {
    try {
      undo.push(await applyOne(m, userId, requireHandler(handlers, change.kind), change));
    } catch (error) {
      const code = refusalCode(error);
      if (code === null) {
        throw error;
      }
      throw importConflict([{ ref: change.ref, code }]);
    }
  }
  return undo;
}

/** A Postgres integrity constraint violation (SQLSTATE class 23: foreign key, unique, check). */
const isIntegrityViolation = (error: unknown): boolean => {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }
  const driverError: unknown = error.driverError;
  return (
    typeof driverError === "object" &&
    driverError !== null &&
    "code" in driverError &&
    typeof driverError.code === "string" &&
    driverError.code.startsWith("23")
  );
};

/**
 * Undoes a committed change set, last change first. Each change is undone only while its record is
 * still as the commit left it (its version is the one written), each in a savepoint, so a record
 * changed since, a domain refusal, or a database integrity error (a link that no longer holds)
 * keeps it and leaves no trace. An add is deleted, an edit gets
 * its prior fields back, and a delete is restored with its id and creation time.
 */
export async function revertChanges(
  handlers: ChangeHandlers,
  m: EntityManager,
  userId: string,
  entries: ReadonlyArray<UndoEntry>,
): Promise<{ restored: number; removed: number; kept: number }> {
  const result = { restored: 0, removed: 0, kept: 0 };
  for (const entry of [...entries].reverse()) {
    const handler = requireHandler(handlers, entry.kind);
    try {
      const outcome = await m.transaction((sp) => revertOne(sp, userId, handler, entry));
      result[outcome]++;
    } catch (error) {
      if (
        error instanceof HttpException ||
        error instanceof ZodError ||
        isIntegrityViolation(error)
      ) {
        result.kept++;
        continue;
      }
      throw error;
    }
  }
  return result;
}

async function revertOne(
  m: EntityManager,
  userId: string,
  handler: ChangeHandler,
  entry: UndoEntry,
): Promise<"restored" | "removed" | "kept"> {
  if (entry.action === "delete") {
    const restored = await handler.restore(m, userId, handler.snapshotSchema.parse(entry.snapshot));
    return restored === "restored" ? "restored" : "kept";
  }
  const written = parseEtag(entry.writtenEtag ?? "");
  if (!written) {
    return "kept";
  }
  if (entry.action === "add") {
    await handler.applyDelete(m, userId, entry.targetId, written);
    return "removed";
  }
  await handler.undoEdit(m, userId, entry.targetId, entry.snapshot, written);
  return "restored";
}
