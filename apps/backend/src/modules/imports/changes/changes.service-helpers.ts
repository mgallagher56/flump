import { randomUUID } from "node:crypto";
import { ChangeKind, etagFor, parseEtag, StageChangesRequest } from "@flump/api-contract";
import type { ChangeValidationCode, FeatureKey } from "@flump/api-contract";
import {
  BadRequestException,
  ConflictException,
  HttpException,
  Logger,
  NotFoundException,
  PreconditionFailedException,
} from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { z, ZodError } from "zod";
import {
  ChangeBatchFallback,
  ChangeBatchRefusal,
  changeRefusalOf,
  confirmationOf,
  namesUnreadField,
  newChangeScope,
  priorForEdit,
  STAGED_REF_PREFIX,
} from "../../../changes/change-handler";
import type {
  BatchContext,
  ChangeCall,
  ChangeHandler,
  ChangeScope,
  FieldsRefusal,
  MovedRecord,
} from "../../../changes/change-handler";
import { handlerFor } from "../../../changes/change-registry";
import type { ChangeHandlers } from "../../../changes/change-registry";
import { isIntegrityViolation, isUniqueViolation } from "../../../changes/dry-run";
import type {
  JsonObject,
  JsonValue,
  StagedChange,
  UndoEntry,
} from "../../../entities/import-batch.entity";
import { UUID } from "../../snapshots/snapshot-rules";
import { NOT_FOUND } from "../import-helpers";
import { ACCOUNT_CHANGES_CAP, MAX_ACCOUNT_CHANGES, MAX_IMPORT_ROWS } from "../imports.types";
import type { ChangeError, ChangePreview, StageChangesInput } from "../imports.types";

/** Staging, review, commit and undo of change sets, behind ImportsService (spec sections 1, 4). */

export interface ParsedStageChanges {
  more?: boolean;
  key: string;
  batchId?: string;
  changes: StageChangesRequest["changes"];
}

/**
 * Re-validates the staging input (the adapter parses it too). The row cap comes first, with the
 * cap message the adapter maps to LIMIT_EXCEEDED, and the account change cap after the parse, with
 * its own. Messages name a path, never a value.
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
  if (parsed.data.changes.filter((c) => c.kind === "account").length > MAX_ACCOUNT_CHANGES) {
    throw new BadRequestException(ACCOUNT_CHANGES_CAP);
  }
  return {
    key: parsed.data.idempotencyKey,
    ...(parsed.data.batchId && { batchId: parsed.data.batchId.toLowerCase() }),
    ...(parsed.data.more !== undefined && { more: parsed.data.more }),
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

/**
 * A field value as the form would store it: text trimmed, empty text and absence as null, and a
 * list of ids (an invoice's work log entries) as the set it names, in any order. A list of records
 * (the order of the person's goals) keeps its order.
 */
const normalise = (value: JsonValue | undefined): JsonValue => {
  if (value === undefined) {
    return null;
  }
  if (Array.isArray(value)) {
    const items = value.map((item) => String(normalise(item)));
    const records = value.some((item) => typeof item === "object");
    return JSON.stringify(records ? items : [...new Set(items)].sort());
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  }
  if (typeof value === "object" && value !== null) {
    return JSON.stringify(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)));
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
 * Lets each kind of `changes` read in a few queries what the checks of its rows read (see
 * ChangeHandler.preload). Called before any check, never after a write.
 */
async function preloadChanges(
  handlers: ChangeHandlers,
  m: EntityManager,
  userId: string,
  changes: ReadonlyArray<StagedChange>,
  scope: ChangeScope,
): Promise<void> {
  for (const kind of new Set(changes.map((change) => change.kind))) {
    await handlerFor(handlers, kind)?.preload?.(m, userId, changes, scope);
  }
}

/**
 * The incoming rows of a staging call as preload reads them: the target id as staging reads it
 * (lower case), fields as sent. Rows staging will refuse are read too; preload skips what does
 * not parse. A singleton's target is the user, which preload never reads.
 */
function asPreloaded(incoming: ParsedStageChanges["changes"]): Array<StagedChange> {
  return incoming.flatMap((row) => {
    const kind = ChangeKind.safeParse(row.kind);
    if (!kind.success) {
      return [];
    }
    const fields = JsonFields.safeParse(row.fields);
    return {
      ref: row.ref,
      kind: kind.data,
      action: row.action,
      ...(row.targetId !== undefined && { targetId: row.targetId.toLowerCase() }),
      ...(fields.success && { fields: fields.data }),
    };
  });
}

/**
 * Checks each incoming change against its kind's handler and the user's live records. Accepted changes carry the parsed fields, the target's version and its prior values.
 * Every refusal is a row error; nothing here throws for one bad row. Both lists are in the order sent.
 */
export async function validateChanges(
  handlers: ChangeHandlers,
  m: EntityManager,
  userId: string,
  existing: ReadonlyArray<StagedChange>,
  incoming: ParsedStageChanges["changes"],
  stagedAccounts: ReadonlyArray<{ ref: string; newId: string }> = [],
): Promise<{ accepted: Array<StagedChange>; errors: Array<ChangeError> }> {
  const refs = new Set(existing.map((c) => c.ref));
  const targets = new Set(
    existing.flatMap((c) => (c.targetId ? [targetKey(c.kind, c.targetId)] : [])),
  );
  // Every add in the change set, staged before or in this call, which an id field can name by ref.
  const stagedAdds = new Set(
    [...existing, ...incoming].flatMap((c) =>
      c.action === "add" ? [targetKey(c.kind, c.ref)] : [],
    ),
  );
  for (const { ref } of stagedAccounts) {
    stagedAdds.add(targetKey("account", ref));
  }
  const links: Links = { claimed: new Set(), deleted: new Set(), parents: new Set() };
  // One staging call: the scopes it builds share reads keyed on it (see ChangeScope.call).
  const scope = newChangeScope(existing);
  await preloadChanges(handlers, m, userId, asPreloaded(incoming), scope);
  for (const change of existing) {
    noteLinks(handlers, change, links);
  }
  const accepted: Array<StagedChange> = [];
  const errors: Array<ChangeError> = [];
  const newIds: NewIds = new Map([
    ...existing.flatMap(newIdOf),
    ...stagedAccounts.map((a) => [targetKey("account", a.ref), a.newId] as const),
  ]);
  const naming = new Set(incoming.filter((row) => namesStagedRef(handlers, row)));
  // A row that names an add of the set is checked after the adds it can name.
  for (const row of [...incoming.filter((r) => !naming.has(r)), ...naming]) {
    const valid = await validateOne(
      handlers,
      m,
      userId,
      naming.has(row) ? withStagedIds(handlers, row, newIds) : row,
      refs,
      targets,
      stagedAdds,
      naming.has(row) ? newChangeScope([...existing, ...accepted], new Set(), scope.call) : scope,
    );
    const result =
      "code" in valid
        ? valid
        : (importError(handlers, valid, stagedAccounts.length > 0) ??
          linkError(handlers, valid, links) ??
          (await setError(handlers, m, userId, valid, [...existing, ...accepted], scope.call)) ??
          valid);
    if ("code" in result) {
      errors.push(result);
      continue;
    }
    refs.add(result.ref);
    if (result.targetId) {
      targets.add(targetKey(result.kind, result.targetId));
    }
    noteLinks(handlers, result, links);
    for (const [key, id] of newIdOf(result)) {
      newIds.set(key, id);
    }
    accepted.push(result);
  }
  // Back in the order sent: drafts take their numbers, and the review lists rows, in that order.
  return { accepted: inSentOrder(accepted, incoming), errors: inSentOrder(errors, incoming) };
}

export const areasSet = (
  handlers: ChangeHandlers,
  changes: ReadonlyArray<StagedChange>,
): ReadonlyArray<FeatureKey> =>
  changes.flatMap((change) => handlerFor(handlers, change.kind)?.areasSet?.(change) ?? []);

export const areasAsked = (
  handlers: ChangeHandlers,
  incoming: ParsedStageChanges["changes"],
): ReadonlyArray<FeatureKey> =>
  areasSet(
    handlers,
    asPreloaded(incoming).filter(({ kind }) => handlerFor(handlers, kind)?.singleton === true),
  );

const importError = (
  handlers: ChangeHandlers,
  change: StagedChange,
  importsAccounts: boolean,
): ChangeError | null =>
  importsAccounts && handlerFor(handlers, change.kind)?.apartFromImports
    ? { ref: change.ref, code: "separate_change" }
    : null;

function inSentOrder<T extends { ref: string }>(
  rows: ReadonlyArray<T>,
  incoming: ReadonlyArray<{ ref: string }>,
): Array<T> {
  const place = new Map<string, number>();
  incoming.forEach((row, at) => {
    if (!place.has(row.ref)) {
      place.set(row.ref, at);
    }
  });
  return [...rows].sort((a, b) => (place.get(a.ref) ?? 0) - (place.get(b.ref) ?? 0));
}

/**
 * The records the change set's id fields name (`work_log:<id>` for an invoice's entries) and the
 * records it deletes. A record is named by one change at most (an entry is on one invoice), and a
 * record the set deletes is never named, since the commit saves the delete first.
 */
interface Links {
  claimed: Set<string>;
  deleted: Set<string>;
  /** The records changes of the set belong to (see ChangeHandler.parentOf). */
  parents: Set<string>;
}

/** The `kind:id` key of the record a change belongs to, or null. */
function parentKey(handlers: ChangeHandlers, change: StagedChange): string | null {
  const parent = handlerFor(handlers, change.kind)?.parentOf?.(change);
  return parent ? targetKey(parent.kind, parent.id) : null;
}

/** The `kind:id` keys a change's id fields name, with the field naming each. */
function namedLinks(
  handlers: ChangeHandlers,
  change: StagedChange,
): Array<{ key: string; field: string }> {
  if (change.action === "delete") {
    return [];
  }
  const handler = handlerFor(handlers, change.kind);
  return Object.entries(handler?.idFields ?? {}).flatMap(([field, kind]) => {
    const value = change.fields?.[field];
    return Array.isArray(value)
      ? [...new Set(value.map(String))].map((id) => ({ key: targetKey(kind, id), field }))
      : [];
  });
}

const endsRecord = (handlers: ChangeHandlers, change: StagedChange): boolean =>
  change.action === "delete" || handlerFor(handlers, change.kind)?.endsRecord?.(change) === true;

function noteLinks(handlers: ChangeHandlers, change: StagedChange, links: Links): void {
  for (const { key } of namedLinks(handlers, change)) {
    links.claimed.add(key);
  }
  if (endsRecord(handlers, change) && change.targetId) {
    links.deleted.add(targetKey(change.kind, change.targetId));
  }
  const parent = parentKey(handlers, change);
  if (parent) {
    links.parents.add(parent);
  }
}

/**
 * The row error for an accepted change that clashes with another change of the set over a linked
 * record: a second claim of an entry (entry_linked), a claim of an entry the set deletes
 * (invalid_fields, as the commit would refuse it), or the delete of an entry the set claims
 * (locked: the entry would be on an invoice). Null when there is no clash.
 */
function linkError(
  handlers: ChangeHandlers,
  change: StagedChange,
  links: Links,
): ChangeError | null {
  for (const { key, field } of namedLinks(handlers, change)) {
    if (links.claimed.has(key)) {
      return { ref: change.ref, code: "entry_linked", field };
    }
    if (links.deleted.has(key)) {
      return { ref: change.ref, code: "invalid_fields", field };
    }
  }
  if (
    change.action === "delete" &&
    change.targetId &&
    links.claimed.has(targetKey(change.kind, change.targetId))
  ) {
    return { ref: change.ref, code: "locked" };
  }
  // A change to a record the set deletes, closes or reopens (a balance of a deleted account), or
  // the reverse: the commit applies one kind before the other, so it could never save both.
  const parent = parentKey(handlers, change);
  if (parent && links.deleted.has(parent)) {
    return { ref: change.ref, code: "deleted_in_set" };
  }
  if (
    endsRecord(handlers, change) &&
    change.targetId &&
    links.parents.has(targetKey(change.kind, change.targetId))
  ) {
    return { ref: change.ref, code: "deleted_in_set" };
  }
  return null;
}

/**
 * The row error for an accepted change that a rule over the whole set refuses, given the rows
 * staged before it (see ChangeHandler.checkSet), or null.
 */
async function setError(
  handlers: ChangeHandlers,
  m: EntityManager,
  userId: string,
  change: StagedChange,
  before: ReadonlyArray<StagedChange>,
  call: ChangeCall,
): Promise<ChangeError | null> {
  const handler = handlerFor(handlers, change.kind);
  const refused = handler?.checkSet
    ? await handler.checkSet(
        m,
        userId,
        change,
        newChangeScope([...before, change], new Set(), call),
      )
    : null;
  return refused ? refusalError(change.ref, refused) : null;
}

/** The row error for a domain refusal of a change's fields. */
const refusalError = (ref: string, refused: FieldsRefusal): ChangeError => ({
  ref,
  code: refused.code ?? "invalid_fields",
  ...(refused.field && { field: refused.field }),
});

type IncomingRow = ParsedStageChanges["changes"][number];

const isStagedRef = (id: unknown): id is string =>
  typeof id === "string" && id.startsWith(STAGED_REF_PREFIX);

const stagedIdFields = (
  handlers: ChangeHandlers,
  kind: string,
): Readonly<Record<string, ChangeKind>> => {
  const handler = handlerFor(handlers, kind);
  return { ...handler?.idFields, ...(handler?.takesStagedAdds && handler.refFields) };
};

/** Whether a row's id fields hold a ref (marked by the MCP adapter) in place of a saved id. */
const namesStagedRef = (handlers: ChangeHandlers, row: IncomingRow): boolean =>
  Object.keys(stagedIdFields(handlers, row.kind)).some((field) => {
    const value = row.fields?.[field];
    return Array.isArray(value) ? value.some(isStagedRef) : isStagedRef(value);
  });

/** The id each staged add will be saved at, by its targetKey of kind and ref. */
type NewIds = Map<string, string>;

const newIdOf = (change: StagedChange): Array<[string, string]> =>
  change.newId === undefined ? [] : [[targetKey(change.kind, change.ref), change.newId]];

/** The row with each ref in its id fields swapped for the id the add it names will be saved at. */
function withStagedIds(handlers: ChangeHandlers, row: IncomingRow, newIds: NewIds): IncomingRow {
  const fields = { ...row.fields };
  for (const [field, kind] of Object.entries(stagedIdFields(handlers, row.kind))) {
    const value: unknown = fields[field];
    if (value === undefined) {
      continue;
    }
    const swap = (id: unknown) =>
      isStagedRef(id)
        ? (newIds.get(targetKey(kind, id.slice(STAGED_REF_PREFIX.length))) ?? id)
        : id;
    fields[field] = Array.isArray(value) ? value.map(swap) : swap(value);
  }
  return { ...row, fields };
}

/**
 * The field that still names a record staged as an add in this change set by its ref, or null: the
 * add was refused, or was staged before adds had ids, or the field takes saved records only.
 */
function stagedAddReference(
  handler: ChangeHandler,
  fields: ParsedStageChanges["changes"][number]["fields"],
  stagedAdds: ReadonlySet<string>,
): string | null {
  for (const [field, kind] of Object.entries({ ...handler.idFields, ...handler.refFields })) {
    const raw = fields?.[field];
    const value = typeof raw === "string" ? [raw] : raw;
    if (!Array.isArray(value)) {
      continue;
    }
    const named = value.some(
      (id) =>
        isStagedRef(id) && stagedAdds.has(targetKey(kind, id.slice(STAGED_REF_PREFIX.length))),
    );
    if (named) {
      return field;
    }
  }
  return null;
}

async function validateOne(
  handlers: ChangeHandlers,
  m: EntityManager,
  userId: string,
  row: ParsedStageChanges["changes"][number],
  refs: Set<string>,
  targets: Set<string>,
  stagedAdds: ReadonlySet<string>,
  scope: ChangeScope,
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
  const stagedReference = stagedAddReference(handler, row.fields, stagedAdds);
  if (stagedReference) {
    return { ref, code: "references_staged_add", field: stagedReference };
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
    const refused = await handler.checkFields?.(m, userId, { action, fields: parsed.data }, scope);
    if (refused) {
      return refusalError(ref, refused);
    }
    return {
      ref,
      kind,
      action,
      ...(handler.savesAtNewId && { newId: randomUUID() }),
      fields: toJsonObject(parsed.data),
    };
  }

  if (handler.singleton && row.targetId !== undefined) {
    // A singleton is always the user's own record: an id from the agent is never read.
    return { ref, code: "unknown_field" };
  }
  if (!handler.singleton && row.targetId === undefined) {
    return { ref, code: "missing_target" };
  }
  // Not a UUID, missing, or another user's: the same answer, so ids cannot be probed.
  const targetId = handler.singleton ? userId : (row.targetId ?? "").toLowerCase();
  const isTargetId = (id: string) => handler.isTargetId?.(id) ?? UUID.test(id);
  const load =
    handler.singleton || isTargetId(targetId)
      ? await handler.loadForStage(m, userId, targetId, scope)
      : null;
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
  const separate = separateChangeField(handler, fields);
  if (separate !== null) {
    return { ref, code: "separate_change", field: separate };
  }
  if (load.locksEdit?.(fields)) {
    return { ref, code: "locked" };
  }
  // An edit naming a field the agent cannot read (a business detail, an invoice's client email)
  // is never refused as no_change: that answer would tell the agent its guess matches what is saved.
  const unread = namesUnreadField(handler, fields);
  if (Object.keys(fields).length === 0 || (!unread && isNoChange(fields, load.prior))) {
    return { ref, code: "no_change" };
  }
  const expected = parseEtag(load.etag);
  const refused =
    expected &&
    (await handler.checkFields?.(
      m,
      userId,
      {
        action,
        targetId,
        fields: parsed.data,
        expected,
        prior: load.prior,
      },
      scope,
    ));
  if (refused) {
    return refusalError(ref, refused);
  }
  const prior = priorForEdit(handler, load.prior, fields);
  return { ref, kind, action, targetId, baseEtag: load.etag, fields, prior };
}

/**
 * The first confirm field of an edit that also names a field outside them (see
 * ChangeHandler.confirmFields), or null: such an edit is refused as `separate_change`, by key.
 */
function separateChangeField(handler: ChangeHandler, fields: JsonObject): string | null {
  const confirmed = handler.confirmFields?.fields ?? [];
  const named = Object.keys(fields);
  const first = named.find((name) => confirmed.includes(name));
  return first !== undefined && named.some((name) => !confirmed.includes(name)) ? first : null;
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
  scope: ChangeScope,
): Promise<ChangeStatus> {
  if (change.action === "add" || !change.targetId) {
    const refused =
      change.action === "add" ? await recheckOf(m, userId, handler, change, scope) : null;
    return refused
      ? { status: "conflict", code: refused.code ?? "invalid_fields", current: null }
      : { status: "ready", current: null };
  }
  const load = await handler.loadForStage(m, userId, change.targetId, scope);
  if (!load) {
    return { status: "conflict", code: "target_not_found", current: null };
  }
  if (load.etag !== change.baseEtag) {
    return { status: "conflict", code: "stale_target", current: load.prior };
  }
  if (load.blocked || load.locksEdit?.(change.fields ?? {})) {
    return { status: "blocked", code: load.blocked ?? "locked", current: load.prior };
  }
  if (change.action === "delete" && load.refusesDelete) {
    return { status: "blocked", code: load.refusesDelete, current: load.prior };
  }
  const refused =
    change.action === "edit" ? await recheckOf(m, userId, handler, change, scope) : null;
  if (refused) {
    return { status: "conflict", code: refused.code ?? "invalid_fields", current: load.prior };
  }
  return { status: "ready", current: load.prior };
}

/**
 * A rule checked at staging that no longer holds (see ChangeHandler.recheck), or a rule over the
 * set the row breaks (see ChangeHandler.checkSet), or null.
 */
async function recheckOf(
  m: EntityManager,
  userId: string,
  handler: ChangeHandler,
  change: StagedChange,
  scope: ChangeScope,
): Promise<FieldsRefusal | null> {
  const refused = handler.recheck ? await handler.recheck(m, userId, change, scope) : null;
  if (refused) {
    return refused;
  }
  return handler.checkSet ? handler.checkSet(m, userId, change, scope) : null;
}

const requireHandler = (handlers: ChangeHandlers, kind: string): ChangeHandler => {
  const handler = handlerFor(handlers, kind);
  if (!handler) {
    // A staged kind always had a handler when it was staged; a release never removes one.
    throw new Error(`No change handler for kind ${kind}`);
  }
  return handler;
};

/**
 * The adds of the set that look like a record the user already has (ChangeHandler.findDuplicate),
 * through each kind's batch form when it has one, so a set of thousands of adds costs a few
 * queries. An add whose fields no longer parse is left out: the commit refuses it
 * (invalid_fields), not the review. Reads only.
 */
async function possibleDuplicates(
  handlers: ChangeHandlers,
  m: EntityManager,
  userId: string,
  changes: ReadonlyArray<StagedChange>,
): Promise<Map<StagedChange, boolean>> {
  const byKind = new Map<ChangeHandler, Array<{ change: StagedChange; fields: unknown }>>();
  for (const change of changes) {
    if (change.action !== "add") {
      continue;
    }
    const handler = requireHandler(handlers, change.kind);
    const parsed = handler.addSchema?.safeParse(change.fields);
    if (parsed?.success) {
      const adds = byKind.get(handler) ?? [];
      adds.push({ change, fields: parsed.data });
      byKind.set(handler, adds);
    }
  }
  const out = new Map<StagedChange, boolean>();
  for (const [handler, adds] of byKind) {
    const fields = adds.map((add) => add.fields);
    let found: Array<boolean> = [];
    if (handler.findDuplicates) {
      found = await handler.findDuplicates(m, userId, fields);
    } else {
      for (const one of fields) {
        found.push(await handler.findDuplicate(m, userId, one));
      }
    }
    if (found.length !== adds.length) {
      throw new Error("A duplicate check returned another number of answers than adds");
    }
    for (const [i, add] of adds.entries()) {
      out.set(add.change, found[i] === true);
    }
  }
  return out;
}

/** The review page's rows, in staged order. Reads only. */
export async function previewChanges(
  handlers: ChangeHandlers,
  m: EntityManager,
  userId: string,
  changes: ReadonlyArray<StagedChange>,
  importsAccounts = false,
): Promise<Array<ChangePreview>> {
  // Every row of the set, as the page shows them all (the user ticks some): a draft's totals read
  // the set's work log edits that are ready, and a second claim of an entry is flagged. Every row
  // is checked first, so the figures know which rows are ready.
  const ready = new Set<string>();
  const scope = newChangeScope(changes, ready);
  await preloadChanges(handlers, m, userId, changes, scope);
  const checked: Array<{ change: StagedChange; check: ChangeStatus }> = [];
  for (const change of changes) {
    const apart = importError(handlers, change, importsAccounts);
    const check: ChangeStatus = apart
      ? { status: "conflict", code: apart.code, current: null }
      : await checkChange(m, userId, requireHandler(handlers, change.kind), change, scope);
    if (check.status === "ready") {
      ready.add(change.ref);
    }
    checked.push({ change, check });
  }
  const duplicates = await possibleDuplicates(handlers, m, userId, changes);
  const out: Array<ChangePreview> = [];
  for (const { change, check } of checked) {
    const handler = requireHandler(handlers, change.kind);
    const possibleDuplicate = duplicates.get(change) ?? false;
    const context = handler.reviewContext
      ? await handler.reviewContext(m, userId, change, check.current, scope)
      : null;
    const projection = handler.project(change, check.current, context);
    const confirm = confirmationOf(handler, change);
    out.push({
      ref: change.ref,
      kind: change.kind,
      action: change.action,
      status: check.status,
      ...(check.status !== "ready" && { code: check.code }),
      possibleDuplicate,
      requires: (handler.uses?.(change, changes) ?? []).filter((ref) => ready.has(ref)),
      accountRefs: [],
      ...(confirm !== null && { confirm }),
      title: projection.title,
      fields: projection.fields,
    });
  }
  return out;
}

const ACTION_ORDER = { add: 0, edit: 1, delete: 2 } as const;

/** The commitOrder of a change's or undo entry's kind (default 0). */
const commitOrderOf = (handlers: ChangeHandlers, record: { kind: string }): number =>
  requireHandler(handlers, record.kind).commitOrder ?? 0;

/** 1 for a kind that takes its locks as late as it can (ChangeHandler.locksLate). */
const locksRows = (handlers: ChangeHandlers, record: { kind: string }): number =>
  requireHandler(handlers, record.kind).locksLate ? 1 : 0;

/**
 * The order a commit saves its ticked changes in: lower commitOrder first, then the changes that
 * go first within it (ChangeHandler.commitsFirst: only invoices, alone at theirs), then adds, edits
 * and deletes. Within one commitOrder and action, the changes of a kind with a batch hook for that
 * action come first and together, so they save in one batch however the agent interleaved them
 * (balance adds alternating with work log adds would otherwise break into one run a row). Every
 * other change keeps the order it was staged in.
 *
 * A kind that takes its locks late (ChangeHandler.locksLate: balances lock their accounts, which
 * the bank sync and the user's own writes wait on) goes after all of that, last in the commit, by
 * commitOrder, then action. The accounts are locked at the first run of a kind that locks
 * accounts (LocksForWrites), so in a set without account edits or deletes they are held for the
 * balances' own batches only, never while thousands of one-row writes of other kinds run. That
 * moves it only past kinds at its commitOrder or later: one at a lower order (accounts, at -1,
 * which a balance add can need) still goes first. A set with account changes locks every
 * account, the balances' with the edited and deleted ones, in id order at its first account
 * change, so the balances' accounts are held from there to the end of the commit.
 *
 * Both moves are safe because no write or undo of a moved kind reads what the kinds it passes
 * write, nor writes what they read (ChangeHandler.applyAdds and locksLate state the rule).
 * Balances, at commitOrder 0, pass every kind at order 0 or later (savings_goal, budget_entry,
 * tax_record, retirement_plan, profile_finance, work_log, business_cost, business_payment, check_in, invoice;
 * the guard test in
 * changes.service-helpers.spec.ts fails when one is added): a balance write reads and writes only
 * month-end values and the account's balance and version. None of those kinds writes either, and
 * the ones that read an account read only its id, type, subtype or name, which a balance write
 * never changes. A balance write reports only account moves (MovedRecord), and none of those
 * kinds claims an account's version. Work log, Self Assessment and budget adds, the other
 * batches, pass the adds of the kinds at order 0 (savings goals and each other; every other kind
 * there only edits, and edits go after adds): a work log add writes only its entry, a Self
 * Assessment add only its record, reading only the account it names, and a budget add only its
 * line, reading only the user's other linked lines and whether an account is open and of a fitting type. A savings goal add
 * reads and writes only goals and accounts, a business cost add only the business's costs, and none of the batched adds reads what another
 * writes (only invoices, at order 1, read work log entries or Self Assessment records).
 * `uses` (requires_change) is checked before any write and so does not depend on the order. The
 * undo moves the same kinds past the same kinds (orderForUndo), so the same holds there.
 */
export function orderForCommit(
  handlers: ChangeHandlers,
  ticked: ReadonlyArray<StagedChange>,
): Array<StagedChange> {
  // A batch kind's changes before the rest, by kind so two batch kinds never interleave.
  const batchKind = (change: StagedChange): string | null =>
    batchesAction(requireHandler(handlers, change.kind), change.action) ? change.kind : null;
  const byBatch = (a: StagedChange, b: StagedChange): number => {
    const [left, right] = [batchKind(a), batchKind(b)];
    if (left === right) {
      return 0;
    }
    if (left === null || right === null) {
      return left === null ? 1 : -1;
    }
    return left < right ? -1 : 1;
  };
  const goesFirst = (change: StagedChange): number =>
    requireHandler(handlers, change.kind).commitsFirst?.(change) ? 1 : 0;
  // Array.prototype.sort is stable: equal changes keep the order they were staged in.
  return [...ticked].sort(
    (a, b) =>
      locksRows(handlers, a) - locksRows(handlers, b) ||
      commitOrderOf(handlers, a) - commitOrderOf(handlers, b) ||
      goesFirst(b) - goesFirst(a) ||
      ACTION_ORDER[a.action] - ACTION_ORDER[b.action] ||
      byBatch(a, b),
  );
}

/**
 * The order an undo takes a committed set's entries in: the reverse of the commit, except that
 * the entries of a kind that locks late (ChangeHandler.locksLate: balances) come after every entry
 * of their commitOrder or a higher one, just before the entries of a lower order (account changes,
 * whose undo can delete an account a balance add needed). The accounts of both are locked
 * together, in id order, before the first of them (LocksForWrites), so at undo no account is
 * locked while the other kinds' entries run (orderForCommit says why the move is safe).
 * Entries of a set committed before this order existed (balances in their commitOrder among the
 * rest) come out the same way.
 */
export function orderForUndo(
  handlers: ChangeHandlers,
  entries: ReadonlyArray<UndoEntry>,
): Array<UndoEntry> {
  // Array.prototype.sort is stable: equal entries keep the reverse of the commit.
  return [...entries]
    .reverse()
    .sort(
      (a, b) =>
        commitOrderOf(handlers, b) - commitOrderOf(handlers, a) ||
        locksRows(handlers, a) - locksRows(handlers, b),
    );
}

/**
 * Locks, once, every account the commit's or undo's writes will lock (ChangeHandler.lockedAccounts
 * of every kind: the balances' accounts, the edited and deleted accounts), all together and in id
 * order, the order of the bank sync. Taken just before the first run of a kind that locks
 * accounts, never at the start: a run of another kind before it holds no account. After it no
 * write locks an account it does not hold, so none locks a lower id after a higher one: an account
 * edit of a higher id first and a balance batch of a lower id after it cannot deadlock with the
 * bank sync, which locks in id order too.
 */
class LocksForWrites {
  private taken = false;

  constructor(
    private readonly handlers: ChangeHandlers,
    private readonly m: EntityManager,
    private readonly userId: string,
    private readonly records:
      | { changes: ReadonlyArray<StagedChange> }
      | { entries: ReadonlyArray<UndoEntry> },
  ) {}

  /** Before a run of `handler`'s kind: every kind's account locks, the first time one is needed. */
  async before(handler: ChangeHandler): Promise<void> {
    if (handler.lockedAccounts) {
      await this.take();
    }
  }

  async take(others: ReadonlyArray<string> = []): Promise<void> {
    if (this.taken) {
      return;
    }
    this.taken = true;
    const ids = new Set(others);
    for (const one of Object.values(this.handlers)) {
      if (one?.lockedAccounts) {
        for (const id of await one.lockedAccounts(this.m, this.userId, this.records)) {
          ids.add(id.toLowerCase());
        }
      }
    }
    const valid = [...ids].filter((id) => UUID.test(id));
    if (valid.length > 0) {
      await this.m.query(
        `SELECT "id" FROM "accounts" WHERE "user_id" = $1 AND "id" = ANY($2::uuid[])
          ORDER BY "id" FOR UPDATE`,
        [this.userId, valid],
      );
    }
  }
}

export async function lockAccountsTogether(
  handlers: ChangeHandlers,
  m: EntityManager,
  userId: string,
  records: { changes: ReadonlyArray<StagedChange> } | { entries: ReadonlyArray<UndoEntry> },
  others: ReadonlyArray<string>,
): Promise<void> {
  await new LocksForWrites(handlers, m, userId, records).take(others);
}

/** 409 `import_conflict`: the commit rolls back whole and names each refused ref. */
/**
 * Why a ticked change was refused at commit: a row code, or `requires_change` for a row saved
 * without a ready row its review used (see ChangeHandler.uses). Never a staging code.
 */
type CommitConflictCode = ChangeValidationCode | "requires_change";

export const importConflict = (conflicts: Array<{ ref: string; code: CommitConflictCode }>) =>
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
  // A work log entry another invoice took between the check and the write.
  const marked = changeRefusalOf(error);
  if (marked) {
    return marked;
  }
  if (error instanceof ConflictException) {
    return "locked";
  }
  // Another request saved a row with the same unique value first (an invoice number): a race.
  if (isUniqueViolation(error)) {
    return "stale_target";
  }
  // A domain rule the staging check passed refuses the fields now (another line took the link).
  if (error instanceof ZodError || error instanceof BadRequestException) {
    return "invalid_fields";
  }
  return null;
}

interface AppliedChange {
  entry: UndoEntry;
  moved: ReadonlyArray<MovedRecord>;
}

/** A ticked change ready for its write: its fields parsed, its version to claim worked out. */
type PreparedChange =
  | { action: "add"; change: StagedChange; fields: unknown }
  | { action: "edit"; change: StagedChange; id: string; fields: unknown; expected: Date }
  | { action: "delete"; change: StagedChange; id: string; expected: Date };

/**
 * Parses a change's fields and works out the version its write claims; throws as the write would
 * (a ZodError for fields that no longer parse, 412 for a version that cannot be read).
 */
function prepareChange(
  handler: ChangeHandler,
  change: StagedChange,
  moves: RecordMoves,
): PreparedChange {
  if (change.action === "add") {
    if (!handler.addSchema) {
      throw new Error(`Kind ${change.kind} has no add schema`);
    }
    return { action: "add", change, fields: handler.addSchema.parse(change.fields) };
  }
  const targetId = change.targetId;
  // A record an earlier change of this commit saved again is compared with the version written.
  const expected = parseEtag(
    targetId ? moves.versionFor(change.kind, targetId, change.baseEtag ?? "") : "",
  );
  if (!targetId || !expected) {
    throw new PreconditionFailedException();
  }
  if (change.action === "delete") {
    return { action: "delete", change, id: targetId, expected };
  }
  if (!handler.editSchema) {
    throw new Error(`Kind ${change.kind} has no edit schema`);
  }
  const fields = handler.editSchema.parse(change.fields);
  return { action: "edit", change, id: targetId, fields, expected };
}

const baseOf = (change: StagedChange) => ({
  ref: change.ref,
  kind: change.kind,
  action: change.action,
});

const addedEntry = (
  change: StagedChange,
  added: { id: string; updatedAt: Date; undo?: JsonObject },
): AppliedChange => ({
  entry: {
    ...baseOf(change),
    targetId: added.id,
    writtenEtag: etagFor(added.updatedAt),
    snapshot: added.undo ?? null,
  },
  moved: [],
});

const editedEntry = (
  handler: ChangeHandler,
  prepared: Extract<PreparedChange, { action: "edit" }>,
  edited: { updatedAt: Date; moved?: ReadonlyArray<MovedRecord>; undo?: JsonObject },
): AppliedChange => ({
  entry: {
    ...baseOf(prepared.change),
    targetId: prepared.id,
    writtenEtag: etagFor(edited.updatedAt),
    // The handler keeps the edited fields' prior values and any value derived from them.
    snapshot: handler.editSnapshot(prepared.change.prior ?? {}, prepared.fields, edited.undo),
  },
  moved: edited.moved ?? [],
});

const deletedEntry = (
  prepared: Extract<PreparedChange, { action: "delete" }>,
  deleted: { snapshot: JsonValue; moved?: ReadonlyArray<MovedRecord> },
): AppliedChange => ({
  entry: {
    ...baseOf(prepared.change),
    targetId: prepared.id,
    writtenEtag: null,
    snapshot: deleted.snapshot,
  },
  moved: deleted.moved ?? [],
});

async function applyOne(
  m: EntityManager,
  userId: string,
  handler: ChangeHandler,
  change: StagedChange,
  moves: RecordMoves,
): Promise<AppliedChange> {
  const prepared = prepareChange(handler, change, moves);
  if (prepared.action === "add") {
    return addedEntry(change, await handler.applyAdd(m, userId, prepared.fields, change.newId));
  }
  if (prepared.action === "edit") {
    const edited = await handler.applyEdit(
      m,
      userId,
      prepared.id,
      prepared.fields,
      prepared.expected,
    );
    return editedEntry(handler, prepared, edited);
  }
  return deletedEntry(
    prepared,
    await handler.applyDelete(m, userId, prepared.id, prepared.expected),
  );
}

/** Whether the handler saves a run of changes of this action in one batch. */
const batchesAction = (handler: ChangeHandler, action: StagedChange["action"]): boolean =>
  action === "add"
    ? handler.applyAdds !== undefined
    : action === "edit"
      ? handler.applyEdits !== undefined
      : handler.applyDeletes !== undefined;

/**
 * Saves prepared changes of one kind and action through the handler's batch hook, in order. The
 * changes' versions come from before the run: a batch kind's writes never move another record of
 * its own kind (a balance write moves its account, never another balance).
 */
async function applyPrepared(
  m: EntityManager,
  userId: string,
  handler: ChangeHandler,
  run: ReadonlyArray<PreparedChange>,
  context: BatchContext,
): Promise<Array<AppliedChange>> {
  const adds = run.flatMap((p) => (p.action === "add" ? [p] : []));
  const edits = run.flatMap((p) => (p.action === "edit" ? [p] : []));
  const deletes = run.flatMap((p) => (p.action === "delete" ? [p] : []));
  if (adds.length === run.length && handler.applyAdds) {
    const added = await handler.applyAdds(
      m,
      userId,
      adds.map(({ fields, change: { newId } }) => ({ fields, ...(newId && { id: newId }) })),
      context,
    );
    return adds.map((p, i) => addedEntry(p.change, must(added[i])));
  }
  if (edits.length === run.length && handler.applyEdits) {
    const edited = await handler.applyEdits(
      m,
      userId,
      edits.map((p) => ({ id: p.id, fields: p.fields, expected: p.expected })),
      context,
    );
    return edits.map((p, i) => editedEntry(handler, p, must(edited[i])));
  }
  if (deletes.length === run.length && handler.applyDeletes) {
    const deleted = await handler.applyDeletes(
      m,
      userId,
      deletes.map((p) => ({ id: p.id, expected: p.expected })),
      context,
    );
    return deletes.map((p, i) => deletedEntry(p, must(deleted[i])));
  }
  throw new Error("A batch holds one action of a kind with a batch hook");
}

/** A batch hook's answer for each change it was given, else an error. */
function must<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new Error("A batch hook returned fewer results than changes");
  }
  return value;
}

/**
 * Saves a run of consecutive ticked changes of one kind and action (commit order) through the
 * handler's batch hook. A change whose fields no longer parse, or whose version cannot be read,
 * is refused after the changes before it are saved, as the one-at-a-time commit refuses it. A
 * refusal names the change the one-record writes would have refused first.
 */
async function applyRun(
  m: EntityManager,
  userId: string,
  handler: ChangeHandler,
  run: ReadonlyArray<StagedChange>,
  moves: RecordMoves,
  context: BatchContext,
): Promise<Array<AppliedChange>> {
  const prepared: Array<PreparedChange> = [];
  let refused: { change: StagedChange; error: unknown } | null = null;
  for (const change of run) {
    try {
      prepared.push(prepareChange(handler, change, moves));
    } catch (error) {
      refused = { change, error };
      break;
    }
  }
  let applied: Array<AppliedChange> = [];
  if (prepared.length > 0) {
    try {
      applied = await applyPrepared(m, userId, handler, prepared, context);
    } catch (error) {
      if (error instanceof ChangeBatchRefusal) {
        throwConflict(must(run[error.at]), error.refusal);
      }
      // Not a refusal of one change: a statement of the batch failed. The batch writes check
      // every change under its account's lock before any statement runs (the claim answers per
      // row; an add's month is checked against the months read under the lock, so its upsert
      // never meets a unique violation), so no statement is expected to fail for one change's
      // reason, and a failed statement cannot say which row it failed on (Postgres aborts the
      // transaction, so nothing more can be read). Its error is thrown as it is, unless it
      // carries a refusal code (a unique violation, say), which then names the run's first
      // change: the commit is refused whole either way and saves nothing.
      throwConflict(must(run[0]), error);
    }
  }
  if (refused) {
    throwConflict(refused.change, refused.error);
  }
  return applied;
}

/** Throws the 409 naming `change` for a write's refusal; an unexpected error is thrown as it is. */
function throwConflict(change: StagedChange, error: unknown): never {
  const code = refusalCode(error);
  if (code === null) {
    throw error;
  }
  throw importConflict([{ ref: change.ref, code }]);
}

/**
 * The ticked rows whose review used a row left unticked that can be saved now (a draft whose totals
 * came from a work log edit): saving one without the other would save figures the review did not
 * show. A used row that cannot be saved (a conflict) was not used by the review either.
 */
async function missingRequired(
  handlers: ChangeHandlers,
  m: EntityManager,
  userId: string,
  ticked: ReadonlyArray<StagedChange>,
  staged: ReadonlyArray<StagedChange>,
  scope: ChangeScope,
): Promise<Array<{ ref: string; code: "requires_change" }>> {
  const tickedRefs = new Set(ticked.map((change) => change.ref));
  const byRef = new Map(staged.map((change) => [change.ref, change]));
  const readiness = new Map<string, boolean>();
  const isReady = async (change: StagedChange) => {
    let ready = readiness.get(change.ref);
    if (ready === undefined) {
      const handler = requireHandler(handlers, change.kind);
      ready = (await checkChange(m, userId, handler, change, scope)).status === "ready";
      readiness.set(change.ref, ready);
    }
    return ready;
  };
  const out: Array<{ ref: string; code: "requires_change" }> = [];
  for (const change of ticked) {
    const used = requireHandler(handlers, change.kind).uses?.(change, staged) ?? [];
    for (const ref of used) {
      const other = byRef.get(ref);
      if (other && !tickedRefs.has(ref) && (await isReady(other))) {
        out.push({ ref: change.ref, code: "requires_change" });
        break;
      }
    }
  }
  return out;
}

/**
 * Applies the ticked changes in one transaction (the caller's): every one is checked first, so a
 * conflict refuses the commit before anything is written; then adds, edits and deletes, each
 * through its domain write at the version read at staging. A refusal at apply time (a race) is a
 * conflict too, and the caller's transaction rolls back whole. `beforeWrites` runs between the two:
 * a plan limit counts only changes that can still be saved.
 */
export async function applyChanges(
  handlers: ChangeHandlers,
  m: EntityManager,
  userId: string,
  ticked: ReadonlyArray<StagedChange>,
  staged: ReadonlyArray<StagedChange> = ticked,
  beforeWrites?: () => Promise<void>,
): Promise<Array<UndoEntry>> {
  const conflicts: Array<{ ref: string; code: CommitConflictCode }> = [];
  // The checks read without the write locks: every write checks again under them (a version claim,
  // the bank month rule, a month recorded since), so a change made after a check is refused there.
  const scope = newChangeScope(ticked);
  await preloadChanges(handlers, m, userId, ticked, scope);
  for (const change of ticked) {
    const check = await checkChange(
      m,
      userId,
      requireHandler(handlers, change.kind),
      change,
      scope,
    );
    if (check.status !== "ready") {
      conflicts.push({ ref: change.ref, code: check.code });
    }
  }
  const missing = await missingRequired(handlers, m, userId, ticked, staged, scope);
  const lacks = new Set(missing.map(({ ref }) => ref));
  // An entry the draft names that is left unticked reads as one that is not there: say which it is.
  const others = conflicts.filter(({ ref, code }) => code !== "invalid_fields" || !lacks.has(ref));
  if (others.length + missing.length > 0) {
    throw importConflict([...others, ...missing]);
  }
  await beforeWrites?.();
  const ordered = orderForCommit(handlers, ticked);
  const undo: Array<UndoEntry> = [];
  const moves = new RecordMoves();
  // One clock reading for every batch's rules and writes (the bank month rule, the month window).
  const context = { now: new Date() };
  const locks = new LocksForWrites(handlers, m, userId, { changes: ticked });
  for (let at = 0; at < ordered.length;) {
    const change = must(ordered[at]);
    const handler = requireHandler(handlers, change.kind);
    let end = at + 1;
    let applied: Array<AppliedChange>;
    await locks.before(handler);
    if (batchesAction(handler, change.action)) {
      // The kind's changes of this order and action are together (orderForCommit): one batch.
      while (
        end < ordered.length &&
        ordered[end]?.kind === change.kind &&
        ordered[end]?.action === change.action
      ) {
        end++;
      }
      applied = await applyRun(m, userId, handler, ordered.slice(at, end), moves, context);
    } else {
      try {
        applied = [await applyOne(m, userId, handler, change, moves)];
      } catch (error) {
        throwConflict(change, error);
      }
    }
    for (const one of applied) {
      moves.record(one.moved);
      undo.push(one.entry);
    }
    at = end;
  }
  // Once every write is done: a record a later change of the commit wrote again takes its version
  // from the end of the commit, so its undo does not read the commit's own writes as a change.
  return settleUndos(handlers, m, userId, undo);
}

/**
 * Each undo entry as its kind settles it at the end of the commit (ChangeHandler.settleUndo), in
 * the same order: a kind with settleUndos in one call for all its entries, else one at a time.
 */
async function settleUndos(
  handlers: ChangeHandlers,
  m: EntityManager,
  userId: string,
  undo: ReadonlyArray<UndoEntry>,
): Promise<Array<UndoEntry>> {
  const settled: Array<UndoEntry> = [...undo];
  for (const kind of new Set(undo.map((entry) => entry.kind))) {
    const handler = requireHandler(handlers, kind);
    const at = undo.flatMap((entry, i) => (entry.kind === kind ? [i] : []));
    if (handler.settleUndos) {
      const entries = at.map((i) => must(undo[i]));
      const out = await handler.settleUndos(m, userId, entries);
      if (out.length !== entries.length) {
        throw new Error("A batch settle returned another number of entries");
      }
      at.forEach((i, n) => {
        settled[i] = must(out[n]);
      });
    } else if (handler.settleUndo) {
      for (const i of at) {
        settled[i] = await handler.settleUndo(m, userId, must(undo[i]));
      }
    }
  }
  return settled;
}

/**
 * The records a commit or an undo has saved again so far besides their own targets, each from
 * the version it had to the one written (see MovedRecord).
 */
class RecordMoves {
  private readonly byRecord = new Map<string, { from: string; to: string }>();

  private static key(kind: string, id: string) {
    return `${kind}:${id}`;
  }

  /** Notes a step's moves; a record moved twice keeps its first version and its latest. */
  record(moved: ReadonlyArray<MovedRecord>) {
    for (const move of moved) {
      const key = RecordMoves.key(move.kind, move.id);
      const from = etagFor(move.from);
      const to = etagFor(move.to);
      const earlier = this.byRecord.get(key);
      this.byRecord.set(key, earlier?.to === from ? { from: earlier.from, to } : { from, to });
    }
  }

  /**
   * The version to claim a record at: the one written here when the record had `etag` before
   * this commit or undo moved it, else `etag` itself (a change made outside still conflicts).
   */
  versionFor(kind: string, id: string, etag: string): string {
    const move = this.byRecord.get(RecordMoves.key(kind, id));
    return move?.from === etag ? move.to : etag;
  }

  /** The entry with the version this undo left its record at, when the undo moved it from the one the commit wrote. */
  expectedFor(entry: UndoEntry): UndoEntry {
    if (entry.writtenEtag === null) {
      return entry;
    }
    return {
      ...entry,
      writtenEtag: this.versionFor(entry.kind, entry.targetId, entry.writtenEtag),
    };
  }
}

/**
 * Undoes a committed change set, last change first (in orderForUndo's order). Each change is undone only while its record is
 * still as the commit left it (its version is the one written), each in a savepoint, so a record
 * changed since, a domain refusal, or a database integrity error (a link that no longer holds)
 * keeps it and leaves no trace. An add is deleted, an edit gets
 * its prior fields back, and a delete is restored with its id and creation time.
 *
 * An undo step can save another record of the set again (removing a new draft unlinks the work log
 * entry a work log edit of the same commit changed). The step reports it (MovedRecord), and a later
 * step on that record compares with the version the undo wrote, only when the record had the
 * version the commit left before the step moved it: a change made outside the commit is still kept.
 */
export async function revertChanges(
  handlers: ChangeHandlers,
  m: EntityManager,
  userId: string,
  entries: ReadonlyArray<UndoEntry>,
): Promise<{ restored: number; removed: number; kept: number }> {
  const result = { restored: 0, removed: 0, kept: 0 };
  const moves = new RecordMoves();
  // Every account the undo locks, in id order, just before the first step of a kind that locks
  // accounts (orderForUndo puts the balances, then the account changes, last).
  const locks = new LocksForWrites(handlers, m, userId, { entries });
  const reversed = orderForUndo(handlers, entries);
  for (let at = 0; at < reversed.length;) {
    const entry = must(reversed[at]);
    const handler = requireHandler(handlers, entry.kind);
    const batches = (one: UndoEntry | undefined) =>
      handler.revertBatch !== undefined &&
      one?.kind === entry.kind &&
      (handler.revertsInBatch ?? ["add", "edit", "delete"]).includes(one.action);
    let end = at + 1;
    if (batches(entry)) {
      while (end < reversed.length && batches(reversed[end])) {
        end++;
      }
    }
    const run = reversed.slice(at, end);
    await locks.before(handler);
    const batched = batches(entry) ? await revertRun(m, userId, handler, run, moves) : null;
    const steps: Array<RevertStep> = batched ?? [];
    if (batched === null) {
      for (const one of run) {
        steps.push(await revertStep(m, userId, handler, one, moves));
      }
    }
    for (const step of steps) {
      result[step.outcome]++;
    }
    at = end;
  }
  return result;
}

/** Undoes one entry in a savepoint (see revertChanges), noting the records it moved. */
async function revertStep(
  m: EntityManager,
  userId: string,
  handler: ChangeHandler,
  entry: UndoEntry,
  moves: RecordMoves,
): Promise<RevertStep> {
  try {
    const step = await m.transaction((sp) =>
      revertOne(sp, userId, handler, moves.expectedFor(entry)),
    );
    moves.record(step.moved);
    return step;
  } catch (error) {
    if (
      error instanceof HttpException ||
      error instanceof ZodError ||
      isIntegrityViolation(error)
    ) {
      return { outcome: "kept", moved: [] };
    }
    throw error;
  }
}

/**
 * Undoes a run of consecutive entries of one kind through the handler's batch hook, in one
 * savepoint, noting the records it moved. Null when the batch met something only the one-entry
 * undo decides (batchFallsBack): the savepoint is rolled back, a warning names the error's class,
 * and the caller undoes the run one entry at a time, which keeps or throws as it always has. Any
 * other error is thrown. The entries' versions come from before the run, as for a commit's batch
 * (see applyPrepared).
 */
async function revertRun(
  m: EntityManager,
  userId: string,
  handler: ChangeHandler,
  run: ReadonlyArray<UndoEntry>,
  moves: RecordMoves,
): Promise<Array<RevertStep> | null> {
  const revertBatch = handler.revertBatch?.bind(handler);
  if (!revertBatch) {
    return null;
  }
  const entries = run.map((one) => {
    const entry = moves.expectedFor(one);
    return { entry, written: parseEtag(entry.writtenEtag ?? "") };
  });
  let steps: Array<RevertStep>;
  try {
    steps = await m.transaction(async (sp) => {
      const outcomes = await revertBatch(sp, userId, entries);
      if (outcomes.length !== entries.length) {
        throw new Error("A batch undo returned another number of outcomes than entries");
      }
      return outcomes;
    });
  } catch (error) {
    if (!batchFallsBack(error)) {
      throw error;
    }
    // The class only: an error's message can hold values.
    undoLogger.warn(
      `A batch undo of ${run.length} ${handler.kind} entries fell back to one at a time (${errorClass(error)})`,
    );
    return null;
  }
  for (const step of steps) {
    moves.record(step.moved);
  }
  return steps;
}

const undoLogger = new Logger("ChangeSetUndo");

/**
 * Whether a batch undo's error is one the one-entry undo decides (see ChangeHandler.revertBatch):
 * the batch met a value changed while it ran, a refusal, fields that no longer parse, or an
 * integrity violation. Anything else is a fault in the code and fails the undo.
 */
const batchFallsBack = (error: unknown): boolean =>
  error instanceof ChangeBatchFallback ||
  error instanceof ChangeBatchRefusal ||
  error instanceof HttpException ||
  error instanceof ZodError ||
  isIntegrityViolation(error);

const errorClass = (error: unknown): string =>
  error instanceof Error ? error.constructor.name : typeof error;

interface RevertStep {
  outcome: "restored" | "removed" | "kept";
  moved: ReadonlyArray<MovedRecord>;
}

async function revertOne(
  m: EntityManager,
  userId: string,
  handler: ChangeHandler,
  entry: UndoEntry,
): Promise<RevertStep> {
  if (entry.action === "delete") {
    const restored = await handler.restore(m, userId, handler.snapshotSchema.parse(entry.snapshot));
    return typeof restored === "string"
      ? { outcome: restored, moved: [] }
      : { outcome: "restored", moved: restored.moved };
  }
  const written = parseEtag(entry.writtenEtag ?? "");
  if (!written) {
    return { outcome: "kept", moved: [] };
  }
  if (entry.action === "add") {
    const removed = handler.undoAdd
      ? await handler.undoAdd(m, userId, entry.targetId, entry.snapshot, written)
      : await handler.applyDelete(m, userId, entry.targetId, written);
    return { outcome: "removed", moved: removed.moved ?? [] };
  }
  const undone = await handler.undoEdit(m, userId, entry.targetId, entry.snapshot, written);
  return { outcome: "restored", moved: undone.moved ?? [] };
}
