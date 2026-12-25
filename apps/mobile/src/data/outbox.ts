/**
 * Edits made offline (owner, 11 December 2026: "save offline edits locally and then re-sync when
 * they come back online"). An edit made while the phone has no connection is kept here, sealed on
 * this phone, shown at once in the screens that read it, and sent in the order made once Flump
 * answers again.
 *
 * Rules it keeps:
 * - Kept in a sealed file of its own (`cacheStore.ts`, its own key and purpose), never in the read
 *   cache: that one is rewritten on every read and dropped after 7 days, and an edit must not be.
 *   Cleared with the read cache on sign-out, session end, deletion and a new sign-in, so no edit
 *   outlives the session that made it.
 * - Sent one at a time, in the order made. A send that cannot reach Flump stops the run; the rest
 *   wait for the next one. Nothing is retried in a loop.
 * - A change to a row (`update`) carries the version the phone last read and the values it
 *   replaced (`base`). The server refuses it (412) when the row changed elsewhere since. The row
 *   is then read again and the edit merged field by field (owner's choice, 11 December 2026: "Merge,
 *   ask only on a real clash"): a field nobody else changed, or changed to the same value, goes
 *   through with the new version; only a field changed to something else on both sides stops the
 *   edit and asks the person (`check`).
 * - An add carries one idempotency key from the moment it was made, so a send whose answer was
 *   lost is replayed by the server, never saved twice. The server forgets a key after 24 hours
 *   (`IDEMPOTENCY_KEY_TTL_HOURS`), so an add whose first send left the phone longer ago than that
 *   is never sent blind again: it asks the person (`maybeSaved`), with the list read again beside it.
 * - A save made online that cannot reach Flump (`cannotReach`: no answer, a timeout, a gateway's
 *   502, 503 or 504) is kept here too, as one made offline is: an add under the key its first send
 *   carried (marked sent), a change with the version it was sent against.
 * - An edit's base is what it replaced as read from Flump. When an edit from this phone lands, the
 *   values it set there (`writes`, by the London month it landed in) become the base of each later
 *   edit that replaces the same values (`withLanded`), so a merge never reads this phone's own
 *   value as a change made on another device. An edit held, discarded or refused changes no base.
 *   A new change's base is read from the screens, which show this phone's kept edits, so a value
 *   one of them set is taken back to what it replaced (`flumpBase`) until it lands.
 * - An add whose id this phone makes and Flump keeps (`ownId`, a cost in a group) needs no key: the
 *   same id is never saved twice, however late it is sent again.
 * - An edit being sent is never discarded: it may land whatever the phone does.
 * - Edits to a row wait behind an earlier edit to the same row that needs the person.
 * - An edit to a row added offline and not sent yet is folded into that add. A change is folded
 *   into a waiting change of the same row only when no edit kept after that one sets the same
 *   values, so a later value never goes ahead of an edit made before it.
 * - Nothing here logs, and the file holds only what the person typed and the values it replaced.
 */
import { BACKEND_ERROR_KINDS, BackendError, isAreaClosed } from "@flump/api-client";
import type { ApiClient, BackendErrorKind } from "@flump/api-client";
import { IDEMPOTENCY_KEY_TTL_HOURS } from "@flump/api-contract";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { CacheStore } from "./cacheStore";

/**
 * The edits that may be made offline (owner's choices, 11 December 2026): budget rows and
 * accounts; then pay and profile details, the retirement plan, and work log adds and changes; then
 * the monthly check-in, one kept change per month; and a cost in a Split costs group (22 December
 * 2026), whose body also names its group.
 */
const EDIT_KINDS = [
  "budget.add",
  "budget.update",
  "account.update",
  "profile.update",
  "retirementPlan.update",
  "workLog.add",
  "workLog.update",
  "checkIn.save",
  "splitCost.add",
] as const;
export type EditKind = (typeof EDIT_KINDS)[number];

/**
 * One field's value in an edit: what the contracts' create and update bodies carry. Most are
 * plain values; a few are lists or groups (the student loan plans, the retirement plan's growth
 * rates and target), each kept and compared whole, as one field.
 */
export type FieldValue =
  | string
  | number
  | boolean
  | null
  | ReadonlyArray<FieldValue>
  | { readonly [field: string]: FieldValue };
/** Fields by name: an edit's body, the values it replaced, or a row's as saved. */
export type EditFields = Readonly<Record<string, FieldValue>>;

/** Why an edit waits for the person. */
type EditCheck =
  /**
   * The same field changed elsewhere to something else: `theirs` holds those fields as saved, and
   * `version` the row's version then, so either answer is sent against what the person saw.
   */
  | { reason: "clash"; theirs: EditFields; version: string | null }
  /** The row was deleted elsewhere. */
  | { reason: "gone" }
  /** Flump turned it down (`kind`): the person fixes or discards it. */
  | { reason: "refused"; kind: BackendErrorKind | "invalid" }
  /** An add whose answer was lost more than a day ago: it may have saved. */
  | { reason: "maybeSaved" }
  /**
   * A later change to a row added here, whose add the person said was already with Flump: the id
   * Flump gave that row is not known here, so the change cannot be sent. Kept for the person to see
   * and remove, never dropped unseen.
   */
  | { reason: "unmatched" };

export interface QueuedEdit {
  /** This edit's own id; for an add, also the id its row shows under until Flump gives one. */
  id: string;
  kind: EditKind;
  /** When it was made, on the phone's clock: for the order and the words only. */
  queuedAt: number;
  /** The row changed (an update), or the add's own id. */
  target: string;
  /** What is sent: the contract's create or update body. */
  body: EditFields;
  /** An update: each changed field's value as the phone last read it. */
  base?: EditFields;
  /** An update: the row's version (`updatedAt`) the phone last read; sent as `If-Match`. */
  version?: string | null;
  /** An add: the one idempotency key, from the moment it was made. */
  idempotencyKey?: string;
  /** An add: when a send of it first left the phone (its answer may have been lost). */
  sentAt?: number;
  /** Set when the edit needs the person; it is not sent until they choose. */
  check?: EditCheck;
}

/** An object's own fields by name, or null when it is not an object. */
function ownFields(value: unknown): ReadonlyMap<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return new Map<string, unknown>(Object.entries(value));
}

/** How deep a list or group may go: the retirement plan's target is the deepest, at 4. */
const MAX_DEPTH = 6;

/** A value JSON keeps as it is: a plain value, or a list or group of them, a few levels deep. */
function isFieldValue(value: unknown, depth = 0): value is FieldValue {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  ) {
    return true;
  }
  if (depth >= MAX_DEPTH) {
    return false;
  }
  if (Array.isArray(value)) {
    return value.every((item: unknown) => isFieldValue(item, depth + 1));
  }
  const fields = ownFields(value);
  return fields !== null && [...fields.values()].every((item) => isFieldValue(item, depth + 1));
}

/**
 * The values of an object's fields (a row as saved, a parsed body) that JSON keeps as they are;
 * any other field (a date object, undefined) is left out. Null when it is no object.
 */
export function fieldValues(value: unknown): EditFields | null {
  const fields = ownFields(value);
  if (!fields) {
    return null;
  }
  const out: Record<string, FieldValue> = {};
  for (const [field, item] of fields) {
    if (isFieldValue(item)) {
      out[field] = item;
    }
  }
  return out;
}

/** Fields that are all plain values, or null: a saved edit with anything else is not used. */
function onlyFieldValues(value: unknown): EditFields | null {
  const fields = ownFields(value);
  if (!fields || [...fields.values()].some((item) => !isFieldValue(item))) {
    return null;
  }
  return fieldValues(value);
}

/** The kinds a refused edit may carry: Flump's error kinds, or a body the contract refused. */
const isRefusedKind = (value: unknown): value is BackendErrorKind | "invalid" =>
  value === "invalid" || BACKEND_ERROR_KINDS.some((kind) => kind === value);

function readCheck(value: unknown): EditCheck | null {
  const fields = ownFields(value);
  const reason = fields?.get("reason");
  if (!fields) {
    return null;
  }
  if (reason === "gone" || reason === "maybeSaved" || reason === "unmatched") {
    return { reason };
  }
  if (reason === "refused") {
    const kind = fields.get("kind");
    return isRefusedKind(kind) ? { reason, kind } : null;
  }
  if (reason === "clash") {
    const theirs = onlyFieldValues(fields.get("theirs"));
    const version = fields.get("version");
    return theirs && (version === null || typeof version === "string")
      ? { reason, theirs, version }
      : null;
  }
  return null;
}

const isKind = (value: unknown): value is EditKind =>
  typeof value === "string" && (EDIT_KINDS as ReadonlyArray<string>).includes(value);

/** One saved edit as this build reads it, or null when it does not fit (the file is then dropped). */
function readEdit(value: unknown): QueuedEdit | null {
  const fields = ownFields(value);
  if (!fields) {
    return null;
  }
  const id = fields.get("id");
  const kind = fields.get("kind");
  const queuedAt = fields.get("queuedAt");
  const target = fields.get("target");
  const body = onlyFieldValues(fields.get("body"));
  const rawBase = fields.get("base");
  const base = rawBase === undefined ? undefined : onlyFieldValues(rawBase);
  const version = fields.get("version");
  const idempotencyKey = fields.get("idempotencyKey");
  const sentAt = fields.get("sentAt");
  const rawCheck = fields.get("check");
  const check = rawCheck === undefined ? undefined : readCheck(rawCheck);
  if (
    typeof id !== "string" ||
    id.length === 0 ||
    !isKind(kind) ||
    typeof queuedAt !== "number" ||
    typeof target !== "string" ||
    target.length === 0 ||
    !body ||
    base === null ||
    !(version === undefined || version === null || typeof version === "string") ||
    !(idempotencyKey === undefined || typeof idempotencyKey === "string") ||
    !(sentAt === undefined || typeof sentAt === "number") ||
    check === null
  ) {
    return null;
  }
  return { id, kind, queuedAt, target, body, base, version, idempotencyKey, sentAt, check };
}

/** Bumped when the file's shape changes; a file of any other format is dropped. */
export const OUTBOX_FORMAT = 1;

/** The saved edits, or null when the file is of another format or any edit does not fit. */
export function readOutboxFile(text: string): Array<QueuedEdit> | null {
  let fields: ReadonlyMap<string, unknown> | null;
  try {
    const parsed: unknown = JSON.parse(text);
    fields = ownFields(parsed);
  } catch {
    return null;
  }
  const saved = fields?.get("edits");
  if (!fields || fields.get("format") !== OUTBOX_FORMAT || !Array.isArray(saved)) {
    return null;
  }
  const edits: Array<QueuedEdit> = [];
  for (const item of saved) {
    const edit = readEdit(item);
    if (!edit) {
      return null;
    }
    edits.push(edit);
  }
  return edits;
}

/** Flump's answer to a send, as the run needs it. */
export interface Sent {
  /** The row's id, given by Flump to an add. */
  id: string | null;
  /** The row's new version (`updatedAt`). */
  version: string | null;
  /** Writes the answer into the cached reads, or fetches them again. */
  land: (queryClient: QueryClient) => Promise<void>;
}

/** A row read past the cache when a change was refused (412). */
export interface SavedRow {
  fields: EditFields;
  version: string | null;
  /** Shows the row as saved, when the change turns out to be there already. */
  land: (queryClient: QueryClient) => Promise<void>;
}

/** How one kind of edit is sent and shown. Each lives with its data (`outboxKinds.ts`). */
export interface EditKindSpec {
  /** An add (POST with its key) or a change to a row (sent with `If-Match`, merged on 412). */
  mode: "add" | "update";
  /**
   * The cached reads the edit shows in while it waits. None for one its page draws over its read
   * instead of writing into it (`splitCostsKept.ts`): the answer then goes into the read before the
   * edit goes, so its row never blinks out between the two.
   */
  keys: ReadonlyArray<QueryKey>;
  /**
   * An add whose id this phone makes and Flump keeps, so sending it again never saves it twice,
   * whenever that is. It is `maybeSaved` only where it fails on its own (`isStuck`) more than a
   * day after its first send, and even then the run goes on past it; and a 409 is a refusal, not a key in use.
   */
  ownId?: boolean;
  /**
   * Sends it; rejects with a BackendError, or any error when the body no longer parses. An `ownId`
   * add awaits `leaving` just before the request that saves it: anything it reads first may fail
   * with the add never having left the phone, and it can then still be changed here.
   */
  send(api: ApiClient, edit: QueuedEdit, leaving: () => Promise<void>): Promise<Sent>;
  /**
   * Shows the waiting edit in its cached reads, keeping `updatedAt` when given (a read that just
   * landed). Gives the same result applied twice. `at` is now on the outbox's clock: what Flump
   * would date the edit by were it to land now (a balance update's London month).
   */
  show(queryClient: QueryClient, edit: QueuedEdit, updatedAt: number | undefined, at: number): void;
  /**
   * Takes the edit back out of its cached reads (a dropped add's row removed, a change's fields put
   * back to `base`), so a dropped edit leaves the screens at once, offline too.
   */
  hide(queryClient: QueryClient, edit: QueuedEdit): void;
  /** An update: the row as Flump has it now, or null when it is gone. */
  current?(api: ApiClient, edit: QueuedEdit): Promise<SavedRow | null>;
  /**
   * An update the server writes with no check when sent with no version (its first save: the
   * profile, the retirement plan). A change kept with no version is then read against `current`
   * before it goes (`catchUp`), never sent blind over a row saved since.
   */
  firstSaveUnchecked?: boolean;
  /**
   * The version `send` puts in `If-Match`, or null when it sends none (a kept version it cannot
   * use). Without this, the kept version as it is. With `firstSaveUnchecked`, null is read first.
   */
  sentVersion?(edit: QueuedEdit): string | null;
  /**
   * Fields of the body that the row as read never holds (how a value was given): not compared on a
   * merge, so they neither clash nor keep a change that is already there from being dropped.
   */
  unread?(field: string): boolean;
  /**
   * Whether a change made after `waiting` must go as its own, since folded in, what `waiting` says
   * would be lost.
   */
  apart?(waiting: EditFields, next: EditFields): boolean;
  /**
   * The body's fields that make one answer, which Flump works out together: when one of them
   * clashes and the person keeps what is saved, none of them is sent.
   */
  together?: ReadonlyArray<string>;
  /**
   * One answer the row holds in several fields: a merge compares what they say together, since each
   * field alone can match one side while the answer matches neither.
   */
  oneAnswer?: { fields: ReadonlyArray<string>; of(fields: EditFields): string };
  /**
   * A change to several rows, one of which Flump answered was gone (404) or takes no change now
   * (409, an account closed since): the change without the
   * rows gone, to send again, or null when nothing of it is left. Rejects as `current` does.
   */
  withoutGone?(api: ApiClient, edit: QueuedEdit): Promise<QueuedEdit | null>;
  /**
   * Every stored value the edit set when it landed at `landedAt`, by a name all kinds share, where
   * it sets more than its own row's fields: a balance update also sets the figure for the month it
   * landed in, and a check-in of that month the balance. Without this, each body field names its
   * own row's field.
   */
  writes?(edit: QueuedEdit, landedAt: number): ReadonlyArray<WrittenValue>;
}

/**
 * A stored value an edit sets when it lands: its shared name (`account:<id>:balance`,
 * `month:<account id>:<YYYY-MM>`), the body field that holds it in this edit if any, and the value.
 */
export interface WrittenValue {
  name: string;
  field?: string;
  /**
   * Without `field`: the body field the value is taken from (a balance update's `balance` for the
   * month's figure), so the value it replaced is that field's `base`.
   */
  from?: string;
  value: FieldValue;
}

/** The shared name of a row's field: an add and a change to the same row name it alike. */
export const rowValueName = (kind: EditKind, target: string, field: string) =>
  `${kind.split(".")[0]}:${target}:${field}`;

/**
 * The phone's side of the waiting edits (`authDeps.ts`): the sealed store, whose file it is, new
 * ids, and word when the session cleared them (sign-out and the other wipes), so memory follows.
 */
export interface EditsDevice {
  store: CacheStore;
  /** Null with nobody signed in; rejects while the secure store cannot be read (a locked iPhone). */
  owner(): Promise<string | null>;
  newId(): string;
  subscribeCleared(listener: () => void): () => void;
}

/** What the outbox tells the screens. */
export interface OutboxState {
  /** Every edit not yet with Flump, in the order made. */
  edits: ReadonlyArray<QueuedEdit>;
  /** A run is sending now. */
  sending: boolean;
}

export interface Outbox {
  getState(): OutboxState;
  subscribe(listener: (state: OutboxState) => void): () => void;
  /** Reads the sealed file into memory, once per session; a second call waits for the first. */
  load(): Promise<void>;
  /** Keeps a new edit and shows it in the cached reads. Rejects when it could not be kept. */
  add(edit: Omit<QueuedEdit, "queuedAt">): Promise<void>;
  /**
   * Keeps a change to a row: folded into the waiting add when the row was added offline, or into a
   * waiting change of the same row (each field keeps its first `base`). `base` may be read from
   * the screens: a value an edit still kept here set is taken back to what that edit replaced.
   */
  update(edit: Omit<QueuedEdit, "queuedAt" | "id">): Promise<void>;
  /**
   * Drops an edit (the person chose not to keep it); its reads are put right. False, and nothing
   * dropped, when a run is sending it (it may land) or it could not be dropped on the phone.
   */
  discard(id: string): Promise<boolean>;
  /**
   * The person's answer to a clash: "mine" sends the phone's values over what is saved now;
   * "theirs" keeps what is saved for the clashing fields, and those that go `together` with them,
   * and sends the rest, if any. To a lost add:
   * "mine" sends it again with a new key (it was not saved), "theirs" drops it (it was), and any
   * later change to its row is kept to check (`unmatched`), since Flump's id for it is not known.
   */
  resolve(id: string, choice: "mine" | "theirs"): Promise<void>;
  /** Sends what waits, in order, until one cannot reach Flump. Never rejects. */
  flush(): Promise<void>;
  /** The reads some waiting edit shows in: `showIn` puts the edits back after one is fetched. */
  shownKeys(): ReadonlyArray<QueryKey>;
  /**
   * Shows every waiting edit in `key`'s cached read again (after it was fetched or restored). With
   * `fetched` (a read Flump just answered), an add whose send left the phone and was not answered
   * is sent again first and shown only if it still waits, so the list never shows it twice.
   */
  showIn(key: QueryKey, updatedAt?: number, fetched?: boolean): void;
  /** Forgets every edit, in memory and on the phone. Never rejects. */
  wipe(): Promise<void>;
  /** Sends with this client from now on (the session made a new one, or has none). */
  setApi(api: ApiClient | null): void;
  /**
   * Shows edits in this cache from now on: the session's new one (`useSessionQueryClient`). A run
   * already going keeps the cache it started with, so an answer it gets after sign-out lands there.
   */
  setQueryClient(queryClient: QueryClient): void;
  /** Whether a change to the row `target` waits here: a later change must queue behind it. */
  waitsFor(target: string): boolean;
  /** Whether a run is sending this edit now. */
  isSending(id: string): boolean;
  /** Drops every edit to the row `target` (the row was deleted here, online). */
  forget(target: string): Promise<void>;
}

/** What a change to the person's one profile is to: it has no id of its own. */
export const PROFILE_ROW = "profile";
/** What a change to the person's one retirement plan is to. */
export const RETIREMENT_PLAN_ROW = "retirement-plan";

/**
 * What a page is worked out from, for its "Not sent yet" mark: a whole row by its id, or only some
 * fields of one (the profile, which every page reads a part of).
 */
export type WatchedRow = string | { row: string; fields: ReadonlyArray<string> };

/** Whether `edit` changes what `watched` names: its row, or one of the fields named of it. */
export function changesWatched(edit: QueuedEdit, watched: ReadonlyArray<WatchedRow>): boolean {
  return watched.some((watch) =>
    typeof watch === "string"
      ? edit.target === watch
      : edit.target === watch.row && Object.keys(edit.body).some((f) => watch.fields.includes(f)),
  );
}

/** The id a row added offline shows under until Flump gives it one. */
export const localRowId = (editId: string) => `local-${editId}`;
/** Whether a row shown is one added offline and not yet given an id by Flump. */
export const isLocalRow = (id: unknown) => typeof id === "string" && id.startsWith("local-");

/** The values a change replaces: each field of `body` as `row` held it (null when it had none). */
export function valuesReplaced(row: EditFields | null | undefined, body: EditFields): EditFields {
  return Object.fromEntries(Object.keys(body).map((field) => [field, row?.[field] ?? null]));
}

/** `fields` without the named ones. */
function without(fields: EditFields | undefined, names: ReadonlyArray<string>): EditFields {
  return Object.fromEntries(
    Object.entries(fields ?? {}).filter(([field]) => !names.includes(field)),
  );
}

const DAY_MS = IDEMPOTENCY_KEY_TTL_HOURS * 60 * 60 * 1000;
/** An add sent first this long ago may have been saved and forgotten by the server. */
export const LOST_ADD_AFTER_MS = DAY_MS - 60 * 60 * 1000;
/** A row merged and sent again this many times in one run is left to the next run. */
const MAX_MERGES = 3;

const sameKey = (a: QueryKey, b: QueryKey) => JSON.stringify(a) === JSON.stringify(b);

const asNumber = (value: FieldValue | undefined): number | null => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value.trim())) {
    return Number(value);
  }
  return null;
};

/** A field holding a list (student loan plans, accounts left out of the plan). */
function isFieldList(value: FieldValue | undefined): value is ReadonlyArray<FieldValue> {
  return Array.isArray(value);
}

/**
 * Whether two saved values are the same: an amount as a number equals the same amount as a
 * decimal string ("1200.00"), and a missing field equals null (both "no value"). Lists are the
 * same when each item is, in the same order; groups when each of their fields is.
 */
export function sameValue(a: FieldValue | undefined, b: FieldValue | undefined): boolean {
  if (a === b) {
    return true;
  }
  if (isFieldList(a) || isFieldList(b)) {
    return (
      isFieldList(a) &&
      isFieldList(b) &&
      a.length === b.length &&
      a.every((item, index) => sameValue(item, b[index]))
    );
  }
  const left = groupFields(a);
  const right = groupFields(b);
  if (left || right) {
    if (!left || !right) {
      return false;
    }
    const names = new Set([...left.keys(), ...right.keys()]);
    return [...names].every((name) => sameValue(left.get(name), right.get(name)));
  }
  const x = asNumber(a);
  const y = asNumber(b);
  if (x !== null && y !== null) {
    return x === y;
  }
  return (a ?? null) === (b ?? null);
}

/**
 * How a change to an answer held in several fields (`oneAnswer`) stands against the row as saved:
 * the saved fields, whether they already say what the change does, and whether they say neither
 * that nor what it replaced. Null when the change leaves the answer alone.
 */
function answerOnMerge(spec: EditKindSpec, row: SavedRow, edit: QueuedEdit) {
  const { oneAnswer } = spec;
  if (!oneAnswer?.fields.some((field) => field in edit.body)) {
    return null;
  }
  // A change kept by an older app may hold only some of the fields; the row's are all compared.
  const held = oneAnswer.fields.filter((field) => field in edit.body || field in row.fields);
  const saved: EditFields = Object.fromEntries(
    held.map((field) => [field, row.fields[field] ?? null]),
  );
  const says = oneAnswer.of(saved);
  const isMine = says === oneAnswer.of(edit.body);
  return { saved, isMine, clashes: !isMine && says !== oneAnswer.of(edit.base ?? {}) };
}

/** A group's fields, or null when the value is not a group. */
function groupFields(value: FieldValue | undefined): ReadonlyMap<string, FieldValue> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return new Map<string, FieldValue>(Object.entries(value));
}

/** An add whose send left the phone with no answer: Flump may hold it already, under its key. */
const sentUnanswered = (edit: QueuedEdit) => edit.sentAt !== undefined && !edit.check;

/**
 * Whether a run would send any of `edits`: one not held for the person and not behind an earlier
 * edit to the same row that is.
 */
export function waitsToSend(edits: ReadonlyArray<QueuedEdit>): boolean {
  const held = new Set<string>();
  for (const edit of edits) {
    if (edit.check) {
      held.add(edit.target);
    } else if (!held.has(edit.target)) {
      return true;
    }
  }
  return false;
}

/** A gateway's answer while Flump itself is down or restarting: Flump did not answer. */
const GATEWAY_STATUSES: ReadonlySet<number> = new Set([502, 503, 504]);

/**
 * Whether a request failed because Flump could not be reached, with or without a network: no
 * answer at all (no connection, a timeout) or a gateway's 502, 503 or 504. An answer from Flump
 * itself (a 4xx, a 500) is not this. A write the outbox keeps that fails so is kept to send later,
 * as one made offline is, and a run stops on it.
 */
export function cannotReach(error: unknown): boolean {
  return (
    error instanceof BackendError &&
    (error.kind === "unavailable" ||
      (error.status !== undefined && GATEWAY_STATUSES.has(error.status)))
  );
}

/**
 * Something answered, and this one edit still cannot get through: Flump failed by itself (a 500,
 * not a gateway saying Flump is down), or its answer is one this version cannot read.
 */
const isStuck = (error: unknown) =>
  error instanceof BackendError &&
  (error.kind === "server" || error.kind === "bad-response") &&
  !cannotReach(error);

/**
 * Why a send failed, in the terms the run acts on. A 409 to an add is its key still being handled
 * (it waits); to a change it is Flump's own rule refusing it (a work log entry now on an invoice),
 * which sending again can never get past, so the person is asked.
 */
function failureOf(
  error: unknown,
  { mode, ownId = false }: Pick<EditKindSpec, "mode" | "ownId">,
): "offline" | "held" | "conflict" | "gone" | BackendErrorKind | "invalid" {
  if (!(error instanceof BackendError)) {
    // The contract refused the body before anything was sent.
    return "invalid";
  }
  if (error.status === 412) {
    return "conflict";
  }
  // The area is not open to this person (rollout flags): Flump was reached and saved nothing, and
  // the row is still there. The change is held (never dropped as gone) and goes once the area
  // opens; the edits behind it in other areas go on.
  if (isAreaClosed(error)) {
    return "held";
  }
  if (error.status === 404) {
    return "gone";
  }
  // 409 to an add: the same key is still being handled; 401: the session is being renewed. Both
  // wait.
  if ((error.status === 409 && mode === "add" && !ownId) || error.kind === "unauthorised") {
    return "offline";
  }
  if (
    cannotReach(error) ||
    error.kind === "server" ||
    error.kind === "rate-limited" ||
    error.kind === "bad-response"
  ) {
    // `bad-response`: an answer that did not parse; the edit may have landed, so the next run sends
    // it again (an add replays under its key; an update merges as already applied).
    return "offline";
  }
  return error.kind;
}

type EditKinds = Readonly<Record<EditKind, EditKindSpec>>;

/** The stored values `edit` sets, had it landed at `at`. */
function writtenWith(kinds: EditKinds, edit: QueuedEdit, at: number): ReadonlyArray<WrittenValue> {
  const spec = kinds[edit.kind];
  if (spec.writes) {
    return spec.writes(edit, at);
  }
  return Object.entries(edit.body).map(([field, value]) => ({
    name: rowValueName(edit.kind, edit.target, field),
    field,
    value,
  }));
}

/**
 * The list once `landed` is with Flump, at `at`: it is gone, and each edit kept after it that
 * replaces a value it set has that value, as Flump now holds it, for its base. The base was read
 * from Flump before this phone's own edit landed, so without this the merge would read this
 * phone's value as a change made on another device and ask about a clash with itself. Only what
 * landed is carried: an edit held, refused or discarded never changes a later base.
 */
export function withLanded(
  kinds: EditKinds,
  edits: ReadonlyArray<QueuedEdit>,
  landed: QueuedEdit,
  at: number,
): ReadonlyArray<QueuedEdit> {
  const from = edits.findIndex((e) => e.id === landed.id);
  if (from === -1) {
    // No longer kept (never so while it is sent, see `discard`): where it stood in the order is
    // not known, so no edit is known to come after it, and no base is changed.
    return edits;
  }
  const set = new Map(writtenWith(kinds, landed, at).map((w) => [w.name, w.value]));
  return edits.flatMap((e, index): Array<QueuedEdit> => {
    if (index === from) {
      return [];
    }
    if (index < from || !e.base) {
      return [e];
    }
    const base = new Map(Object.entries(e.base));
    let changed = false;
    for (const { name, field } of writtenWith(kinds, e, at)) {
      const value = set.get(name);
      if (field !== undefined && value !== undefined) {
        base.set(field, value);
        changed = true;
      }
    }
    return [changed ? { ...e, base: Object.fromEntries(base) } : e];
  });
}

export function createOutbox(deps: {
  store: CacheStore;
  /** The hashed person the file is sealed for; null when there is none (nothing is kept). */
  owner: () => Promise<string | null>;
  /** The client to send with, until `setApi` gives another; null sends nothing. */
  api: ApiClient | null;
  queryClient: QueryClient;
  kinds: Readonly<Record<EditKind, EditKindSpec>>;
  now: () => number;
  /** A new random id (expo-crypto's UUID in the app). */
  newId: () => string;
}): Outbox {
  let state: OutboxState = { edits: [], sending: false };
  let loading: Promise<void> | null = null;
  /** The file has been read this session: only then may it be written, or saved edits are lost. */
  let loaded = false;
  let running: Promise<void> | null = null;
  /** A flush asked for while a run went on: run again once it ends. */
  let again = false;
  /** The edit a run is sending now: never folded into, so its answer cannot drop a change. */
  let inFlight: string | null = null;
  /** Edits being discarded: a run does not start sending one. */
  const dropping = new Set<string>();
  let epoch = 0;
  let client = deps.api;
  let cache = deps.queryClient;
  const listeners = new Set<(next: OutboxState) => void>();

  function set(next: Partial<OutboxState>) {
    state = { ...state, ...next };
    for (const listener of listeners) {
      listener(state);
    }
  }

  async function save(edits: ReadonlyArray<QueuedEdit>, startedAt: number): Promise<void> {
    if (!loaded) {
      throw new Error("The waiting edits have not been read yet");
    }
    const owner = await deps.owner();
    if (!owner) {
      throw new Error("No one to keep the edit for");
    }
    if (epoch !== startedAt) {
      throw new Error("The waiting edits were cleared");
    }
    if (edits.length === 0) {
      await deps.store.wipe();
      return;
    }
    await deps.store.write(JSON.stringify({ format: OUTBOX_FORMAT, edits }), owner);
  }

  /**
   * Every change to the list, and the wipe, one at a time, in the order asked. Each is worked out
   * from the list as it stands at its turn, never from a copy read before an await, so a send that
   * lands while the person keeps another edit can never lose it.
   */
  let turn: Promise<unknown> = Promise.resolve();

  /**
   * Changes the list on the phone, then in memory: a list that could not be kept is not used.
   * Rejects when it could not be kept, or when the edits were cleared (sign-out) before its turn.
   */
  function commit(
    change: (edits: ReadonlyArray<QueuedEdit>) => ReadonlyArray<QueuedEdit>,
  ): Promise<void> {
    const startedAt = epoch;
    const step = turn.then(async () => {
      if (epoch !== startedAt) {
        throw new Error("The waiting edits were cleared");
      }
      const edits = change(state.edits);
      await save(edits, startedAt);
      if (epoch !== startedAt) {
        throw new Error("The waiting edits were cleared");
      }
      set({ edits });
    });
    turn = step.catch(() => undefined);
    return step;
  }

  function showEdit(edit: QueuedEdit) {
    deps.kinds[edit.kind].show(cache, edit, undefined, deps.now());
  }

  const showsIn = (edit: QueuedEdit, key: QueryKey) =>
    deps.kinds[edit.kind].keys.some((k) => sameKey(k, key));

  function shownKeys(): ReadonlyArray<QueryKey> {
    const keys: Array<QueryKey> = [];
    for (const edit of state.edits) {
      for (const key of deps.kinds[edit.kind].keys) {
        if (!keys.some((known) => sameKey(known, key))) {
          keys.push(key);
        }
      }
    }
    return keys;
  }

  function showIn(key: QueryKey, updatedAt?: number, fetched = false) {
    // An add whose send left the phone may be in a list just fetched from Flump already, under
    // Flump's id: shown too, it would be there twice. Only Flump knows, by its key, so it is sent
    // again first (replayed if it landed) and shown only if it still waits after that.
    const resend = fetched && client !== null;
    let held = false;
    for (const edit of state.edits) {
      if (!showsIn(edit, key)) {
        continue;
      }
      if (resend && deps.kinds[edit.kind].mode === "add" && sentUnanswered(edit)) {
        held = true;
        continue;
      }
      deps.kinds[edit.kind].show(cache, edit, updatedAt, deps.now());
    }
    if (held) {
      void freshRun().then(() => showIn(key));
    }
  }

  /**
   * A run that starts from now, so an add held above is sent again before it shows. A run already
   * going may have passed it, or stopped on it, before this hold: its end decides nothing, so the
   * run asked for after it is the one waited for.
   */
  function freshRun(): Promise<void> {
    const current = running;
    if (!current) {
      return flush();
    }
    again = true;
    return current.then(() => running ?? undefined);
  }

  /** Puts `edit`'s reads right after it is dropped: read again, with what still waits shown. */
  async function unshow(edit: QueuedEdit) {
    const spec = deps.kinds[edit.kind];
    const queryClient = cache;
    spec.hide(queryClient, edit);
    // What else still waits for the same reads stays shown.
    for (const key of spec.keys) {
      showIn(key);
    }
    for (const key of spec.keys) {
      await queryClient.invalidateQueries({ queryKey: key, exact: true }).catch(() => undefined);
    }
  }

  function load(): Promise<void> {
    if (!loading) {
      const startedAt = epoch;
      loading = (async () => {
        let owner: string | null;
        try {
          owner = await deps.owner();
        } catch {
          // Cannot be read now: try again on the next call, and write nothing until then.
          loading = null;
          return;
        }
        const text = owner ? await deps.store.read(owner).catch(() => null) : null;
        if (epoch !== startedAt) {
          return;
        }
        loaded = true;
        if (text === null) {
          return;
        }
        const saved = readOutboxFile(text);
        if (!saved) {
          // A file from another format or that no longer parses: it can never be sent safely.
          await deps.store.wipe();
          return;
        }
        // Edits made since launch, before the file was read, go after the saved ones.
        const known = new Set(saved.map((edit) => edit.id));
        const edits = [...saved, ...state.edits.filter((e) => !known.has(e.id))];
        set({ edits });
        for (const edit of edits) {
          showEdit(edit);
        }
      })();
    }
    return loading;
  }

  async function add(edit: Omit<QueuedEdit, "queuedAt">) {
    await load();
    const kept: QueuedEdit = { ...edit, queuedAt: deps.now() };
    await commit((edits) => [...edits, kept]);
    showEdit(kept);
  }

  const writtenBy = (edit: QueuedEdit, at: number) => writtenWith(deps.kinds, edit, at);

  /** Whether some edit kept after `waiting` sets a value `edit` sets: `edit` may not go ahead of it. */
  function overtakes(edits: ReadonlyArray<QueuedEdit>, waiting: QueuedEdit, edit: QueuedEdit) {
    const at = deps.now();
    const names = new Set(writtenBy(edit, at).map((w) => w.name));
    return edits
      .slice(edits.indexOf(waiting) + 1)
      .some((later) => writtenBy(later, at).some((w) => names.has(w.name)));
  }

  /** The new list with `edit` kept, and the edit as it now stands (folded, merged or new). */
  function withUpdate(
    edits: ReadonlyArray<QueuedEdit>,
    edit: Omit<QueuedEdit, "queuedAt" | "id">,
    newEdit: QueuedEdit,
  ): [ReadonlyArray<QueuedEdit>, QueuedEdit] {
    // The edit a run is sending now is never changed: its answer would drop the change.
    const open = (e: QueuedEdit) => e.target === edit.target && !e.check && e.id !== inFlight;
    const pendingAdd = edits.find((e) => open(e) && deps.kinds[e.kind].mode === "add");
    if (pendingAdd && pendingAdd.sentAt === undefined) {
      // Never sent: the add itself carries the new values.
      const folded = { ...pendingAdd, body: { ...pendingAdd.body, ...edit.body } };
      return [edits.map((e) => (e.id === pendingAdd.id ? folded : e)), folded];
    }
    if (deps.kinds[edit.kind].mode === "add") {
      // A correction to an add that keeps its own id: on its way, so it can no longer be folded in,
      // and a second add of the same row would be refused.
      throw new Error("The add is being sent");
    }
    // The latest waiting change to the row: an earlier one may sit before an edit kept since.
    const waiting = edits
      .filter((e) => open(e) && e.kind === edit.kind && deps.kinds[e.kind].mode === "update")
      .at(-1);
    const apart = waiting && deps.kinds[edit.kind].apart?.(waiting.body, edit.body) === true;
    if (waiting && !apart && !overtakes(edits, waiting, newEdit)) {
      // One change per row: later values win, each field keeps the value first replaced.
      const merged: QueuedEdit = {
        ...waiting,
        body: { ...waiting.body, ...edit.body },
        base: { ...edit.base, ...waiting.base },
      };
      return [edits.map((e) => (e.id === waiting.id ? merged : e)), merged];
    }
    return [[...edits, newEdit], newEdit];
  }

  /**
   * `edit`'s base as Flump holds it. The caller reads it from the screens, which show this phone's
   * edits still kept here (waiting, being sent, held or refused): a value one of them set is this
   * phone's, not Flump's, so the first such edit's own base for it is taken instead. Once that edit
   * lands, `withLanded` gives the later base its value; held, refused or discarded, it never does.
   */
  function flumpBase(edits: ReadonlyArray<QueuedEdit>, edit: QueuedEdit): QueuedEdit {
    if (!edit.base) {
      return edit;
    }
    const at = deps.now();
    const replaced = new Map<string, FieldValue>();
    for (const earlier of edits) {
      for (const { name, field, from } of earlier.base ? writtenBy(earlier, at) : []) {
        const source = field ?? from;
        const value = source === undefined ? undefined : earlier.base?.[source];
        if (value !== undefined && !replaced.has(name)) {
          replaced.set(name, value);
        }
      }
    }
    const base = new Map(Object.entries(edit.base));
    for (const { name, field } of writtenBy(edit, at)) {
      const value = replaced.get(name);
      if (field !== undefined && value !== undefined && base.has(field)) {
        base.set(field, value);
      }
    }
    return { ...edit, base: Object.fromEntries(base) };
  }

  async function update(edit: Omit<QueuedEdit, "queuedAt" | "id">) {
    await load();
    const made: QueuedEdit = { ...edit, id: deps.newId(), queuedAt: deps.now() };
    let kept = made;
    await commit((edits) => {
      const newEdit = flumpBase(edits, made);
      const [next, shown] = withUpdate(edits, newEdit, newEdit);
      kept = shown;
      return next;
    });
    showEdit(kept);
  }

  async function discard(id: string): Promise<boolean> {
    await load();
    const edit = state.edits.find((e) => e.id === id);
    if (!edit) {
      return true;
    }
    if (inFlight === id) {
      // On its way to Flump: it may land whatever is done here, so it is not dropped.
      return false;
    }
    // A run does not start sending it while it is being dropped.
    dropping.add(id);
    const kept = { dropped: false };
    try {
      await commit((edits) => {
        kept.dropped = inFlight !== id;
        return kept.dropped ? withoutEdit(edits, edit) : edits;
      });
    } catch {
      kept.dropped = false;
    } finally {
      dropping.delete(id);
    }
    if (!kept.dropped) {
      return false;
    }
    await unshow(edit);
    return true;
  }

  /**
   * The list without `edit`; without an add, the later changes to the row it showed as go too,
   * since that row will never exist under that id. (An add the person says is already with Flump
   * is not dropped here: see `resolve`.)
   */
  function withoutEdit(edits: ReadonlyArray<QueuedEdit>, edit: QueuedEdit): Array<QueuedEdit> {
    const isAdd = deps.kinds[edit.kind].mode === "add";
    return edits.filter((e) => e.id !== edit.id && !(isAdd && e.target === edit.target));
  }

  async function resolve(id: string, choice: "mine" | "theirs") {
    await load();
    const edit = state.edits.find((e) => e.id === id);
    if (!edit?.check) {
      return;
    }
    const check = edit.check;
    let next: QueuedEdit | null;
    if (check.reason === "clash") {
      if (choice === "mine") {
        // Sent over what the person saw saved: its base becomes that, and its version that row's,
        // so a further change elsewhere since is merged (or asked about) again, never overwritten.
        next = {
          ...edit,
          base: { ...edit.base, ...check.theirs },
          version: check.version,
          check: undefined,
        };
      } else {
        const clashed = Object.keys(check.theirs);
        const together = deps.kinds[edit.kind].together ?? [];
        const clashing = together.some((field) => clashed.includes(field))
          ? [...clashed, ...together]
          : clashed;
        const body = without(edit.body, clashing);
        const base = without(edit.base, clashing);
        next =
          Object.keys(body).length > 0
            ? { ...edit, body, base, version: check.version, check: undefined }
            : null;
      }
    } else if (check.reason === "maybeSaved") {
      next =
        choice === "mine"
          ? {
              ...edit,
              idempotencyKey: deps.newId(),
              // Under its own id it may be there already, so it never reads as not sent.
              sentAt: deps.kinds[edit.kind].ownId ? deps.now() : undefined,
              check: undefined,
            }
          : null;
    } else {
      // A refused or gone edit is only discarded or changed by the person, never resent as it is.
      next = choice === "theirs" ? null : edit;
    }
    const chosen = next;
    // "It is already there": the add is dropped, but Flump has the row under an id not known here,
    // so later changes to it cannot be sent. Each stays, for the person to see and remove.
    const alreadyThere = check.reason === "maybeSaved" && chosen === null;
    await commit((edits) => {
      if (chosen) {
        return edits.map((e) => (e.id === id ? chosen : e));
      }
      if (alreadyThere) {
        return edits
          .filter((e) => e.id !== id)
          .map((e): QueuedEdit =>
            e.target === edit.target ? { ...e, check: { reason: "unmatched" } } : e,
          );
      }
      return withoutEdit(edits, edit);
    }).catch(() => undefined);
    if (next === null || choice === "theirs") {
      await unshow(edit);
    }
    void flush();
  }

  /** `edit` is with Flump now: it goes, and its values become the later edits' bases. */
  async function settle(edit: QueuedEdit) {
    const at = deps.now();
    await commit((edits) => withLanded(deps.kinds, edits, edit, at)).catch(() => undefined);
  }

  /** Replaces one edit (by id) in memory and on the phone; a missing one stays missing. */
  async function replace(id: string, next: QueuedEdit | null) {
    await commit((edits) =>
      next ? edits.map((e) => (e.id === id ? next : e)) : edits.filter((e) => e.id !== id),
    ).catch(() => undefined);
  }

  /**
   * An add has landed: later changes to the row it showed as (made after its first send, so not
   * folded in) now name the id Flump gave it and the version it answered with.
   */
  async function retarget(localId: string, sent: Sent) {
    const { id, version } = sent;
    if (id === null || !state.edits.some((e) => e.target === localId)) {
      return;
    }
    await commit((edits) =>
      edits.map((e) => (e.target === localId ? { ...e, target: id, version } : e)),
    ).catch(() => undefined);
  }

  /**
   * One edit: true to go on to the next, false when Flump could not be reached, "held" when its
   * area is not open yet (rollout flags): kept as it is, and the run goes on without its row.
   */
  async function sendOne(
    api: ApiClient,
    queryClient: QueryClient,
    edit: QueuedEdit,
    startedAt: number,
  ): Promise<boolean | "held"> {
    const spec = deps.kinds[edit.kind];
    let current = edit;
    const leaving = async () => {
      if (current.sentAt === undefined) {
        current = { ...current, sentAt: deps.now() };
        // Kept before the send: an answer lost after this point is known to be lost.
        await replace(current.id, current);
      }
      if (epoch !== startedAt) {
        // Wiped while that was written: it does not leave.
        throw new BackendError("unavailable", edit.kind);
      }
    };
    const sentVersion = (edit: QueuedEdit) =>
      spec.sentVersion ? spec.sentVersion(edit) : (edit.version ?? null);
    if (spec.firstSaveUnchecked === true && sentVersion(current) === null) {
      // Never sent blind over a row saved since: read it first (`catchUp`).
      const caught = await catchUp(api, queryClient, spec, current);
      if (caught === "offline") {
        return false;
      }
      if (caught === "asked" || caught === "landed") {
        return true;
      }
      current = caught;
    }
    for (let merges = 0; merges <= MAX_MERGES; merges += 1) {
      if (epoch !== startedAt) {
        // Wiped (sign-out) while this run went on: nothing more leaves the phone.
        return false;
      }
      const lost = current.sentAt !== undefined && deps.now() - current.sentAt > LOST_ADD_AFTER_MS;
      if (spec.mode === "add") {
        if (lost && spec.ownId !== true) {
          await replace(current.id, { ...current, check: { reason: "maybeSaved" } });
          for (const key of spec.keys) {
            await queryClient
              .invalidateQueries({ queryKey: key, exact: true })
              .catch(() => undefined);
          }
          return true;
        }
      }
      let sent: Sent;
      try {
        if (spec.mode === "add" && spec.ownId !== true) {
          await leaving();
        }
        sent = await spec.send(api, current, leaving);
      } catch (error) {
        if (spec.ownId === true && isStuck(error)) {
          // It never holds up the edits behind it.
          if (lost) {
            await replace(current.id, { ...current, check: { reason: "maybeSaved" } });
          }
          return "held";
        }
        const failure = failureOf(error, spec);
        if (failure === "offline") {
          return false;
        }
        if (failure === "held") {
          // Nothing was saved: an add is not "sent", so a long wait never reads as maybe saved.
          // One under its own id keeps what an earlier send of it said.
          const sentAt = spec.ownId ? edit.sentAt : undefined;
          if (spec.mode === "add" && current.sentAt !== sentAt) {
            await replace(current.id, { ...current, sentAt });
          }
          return "held";
        }
        if (failure === "conflict" && spec.mode === "update" && spec.current) {
          const merged = await merge(api, queryClient, spec, current);
          if (merged === "offline") {
            return false;
          }
          if (merged === "asked" || merged === "landed") {
            return true;
          }
          current = merged;
          continue;
        }
        const conflicted = error instanceof BackendError && error.status === 409;
        if ((failure === "gone" || conflicted) && spec.withoutGone) {
          // One of several rows is gone or closed: send the rest, and ask only when nothing is left.
          const left = await partLeft(api, spec, current);
          if (left === "offline") {
            return false;
          }
          if (left !== null) {
            current = left;
            continue;
          }
        }
        const check: EditCheck =
          failure === "gone" || failure === "conflict"
            ? { reason: "gone" }
            : { reason: "refused", kind: failure === "invalid" ? "invalid" : failure };
        await replace(current.id, { ...current, check });
        return true;
      }
      if (epoch !== startedAt) {
        return false;
      }
      const drawnOver = spec.keys.length === 0;
      if (drawnOver) {
        await sent.land(queryClient).catch(() => undefined);
      }
      await settle(current);
      if (drawnOver) {
        return true;
      }
      if (spec.mode === "add") {
        await retarget(current.target, sent);
      }
      await sent.land(queryClient).catch(() => undefined);
      return true;
    }
    // Changed elsewhere again and again while this run sent it: the next run tries again.
    return false;
  }

  /**
   * A change to several rows refused because one is gone (404) or closed (409): the change without the rows gone,
   * kept, to send again. Null when nothing is left or nothing was dropped (the refusal was not a row's).
   */
  async function partLeft(
    api: ApiClient,
    spec: EditKindSpec,
    edit: QueuedEdit,
  ): Promise<QueuedEdit | null | "offline"> {
    let left: QueuedEdit | null;
    try {
      left = (await spec.withoutGone?.(api, edit)) ?? null;
    } catch (error) {
      return failureOf(error, spec) === "gone" ? null : "offline";
    }
    if (!left || sameValue(left.body, edit.body)) {
      return null;
    }
    await replace(edit.id, left);
    return left;
  }

  /**
   * A change refused because the row changed elsewhere: read the row again and merge field by
   * field. Gives the edit to send again, or what became of it.
   */
  async function merge(
    api: ApiClient,
    queryClient: QueryClient,
    spec: EditKindSpec,
    edit: QueuedEdit,
  ): Promise<QueuedEdit | "asked" | "landed" | "offline"> {
    const row = await readSaved(api, spec, edit);
    if (row === "offline") {
      return "offline";
    }
    if (!row) {
      await replace(edit.id, { ...edit, check: { reason: "gone" } });
      return "asked";
    }
    return mergeWith(queryClient, row, edit);
  }

  /** The row as Flump has it now: null when it is gone, "offline" when Flump could not be read. */
  async function readSaved(
    api: ApiClient,
    spec: EditKindSpec,
    edit: QueuedEdit,
  ): Promise<SavedRow | null | "offline"> {
    try {
      return (await spec.current?.(api, edit)) ?? null;
    } catch (error) {
      return failureOf(error, spec) === "gone" ? null : "offline";
    }
  }

  /**
   * A change kept with no version (no profile was held, or no plan was saved, when it was made):
   * sent with none, the server would write it blind over anything saved since. So the row is read
   * first and, when Flump has one with a version, the change is merged against it field by field
   * as after a 412. With nothing saved (or no version) it is a first save, sent as it is.
   */
  async function catchUp(
    api: ApiClient,
    queryClient: QueryClient,
    spec: EditKindSpec,
    edit: QueuedEdit,
  ): Promise<QueuedEdit | "asked" | "landed" | "offline"> {
    const row = await readSaved(api, spec, edit);
    if (row === "offline") {
      return "offline";
    }
    if (!row || row.version === null) {
      return edit;
    }
    return mergeWith(queryClient, row, edit);
  }

  /** `edit` merged field by field with `row` as Flump has it now. */
  async function mergeWith(
    queryClient: QueryClient,
    row: SavedRow,
    edit: QueuedEdit,
  ): Promise<QueuedEdit | "asked" | "landed"> {
    const theirs: Record<string, FieldValue> = {};
    let allMine = true;
    const spec = deps.kinds[edit.kind];
    const answer = answerOnMerge(spec, row, edit);
    if (answer && !answer.isMine) {
      allMine = false;
    }
    if (answer?.clashes) {
      Object.assign(theirs, answer.saved);
    }
    for (const [field, mine] of Object.entries(edit.body)) {
      if (spec.unread?.(field) === true || (answer && field in answer.saved)) {
        continue;
      }
      const saved = row.fields[field];
      if (!sameValue(saved, mine)) {
        allMine = false;
      }
      const base = edit.base?.[field];
      if (!sameValue(saved, base) && !sameValue(saved, mine)) {
        theirs[field] = saved ?? null;
      }
    }
    if (allMine) {
      // Already there (an earlier send landed and its answer was lost, or the same change was made
      // elsewhere): nothing to send. Flump holds its values, so later bases take them.
      await settle(edit);
      await row.land(queryClient).catch(() => undefined);
      return "landed";
    }
    const { version } = row;
    if (Object.keys(theirs).length > 0) {
      // Fields that go together are kept or dropped together, so the person is shown each one.
      const together = spec.together ?? [];
      if (together.some((field) => field in theirs)) {
        for (const field of together) {
          if (field in edit.body && !sameValue(row.fields[field], edit.body[field])) {
            theirs[field] = row.fields[field] ?? null;
          }
        }
        if (answer && !answer.isMine) {
          Object.assign(theirs, answer.saved);
        }
      }
      await replace(edit.id, { ...edit, check: { reason: "clash", theirs, version } });
      return "asked";
    }
    const next = { ...edit, version };
    await replace(edit.id, next);
    return next;
  }

  async function run(): Promise<void> {
    await load();
    const startedAt = epoch;
    // Its answers land in the cache of the session it started in, never in a later person's.
    const queryClient = cache;
    set({ sending: true });
    try {
      const blocked = new Set<string>();
      // The list as it stands now: sends replace it, never change it in place.
      const queue = state.edits;
      for (const queued of queue) {
        if (epoch !== startedAt) {
          return;
        }
        const api = client;
        if (!api) {
          return;
        }
        let edit: QueuedEdit | undefined;
        let reached: boolean | "held";
        // Claimed first, then read once every change already on its way to the phone's file is in:
        // from here no change is folded into it, and one folded in before is what is sent.
        inFlight = queued.id;
        try {
          await turn;
          if (epoch !== startedAt) {
            return;
          }
          // Re-read: an earlier send may have changed or dropped it.
          edit = state.edits.find((e) => e.id === queued.id);
          if (!edit) {
            continue;
          }
          // Held for the person, or being discarded: never sent. What follows on its row waits.
          if (edit.check || blocked.has(edit.target) || dropping.has(edit.id)) {
            blocked.add(edit.target);
            continue;
          }
          reached = await sendOne(api, queryClient, edit, startedAt);
        } finally {
          if (epoch === startedAt) {
            inFlight = null;
          }
        }
        if (reached === "held") {
          // Its area is closed: what follows on its row waits with it; the rest still go.
          blocked.add(edit.target);
          continue;
        }
        if (!reached) {
          return;
        }
        if (state.edits.find((e) => e.id === queued.id)?.check) {
          blocked.add(edit.target);
        }
      }
    } finally {
      if (epoch === startedAt) {
        set({ sending: false });
      }
    }
  }

  function flush(): Promise<void> {
    if (running) {
      // A choice or a new edit while a run goes on is sent once that run ends.
      again = true;
      return running;
    }
    const mine = run()
      .catch(() => undefined)
      .finally(() => {
        // A wipe may have started another session's run since: only this run's own slot is freed.
        if (running === mine) {
          running = null;
          if (again) {
            again = false;
            void flush();
          }
        }
      });
    running = mine;
    return mine;
  }

  async function wipe() {
    epoch += 1;
    loading = null;
    loaded = false;
    running = null;
    again = false;
    inFlight = null;
    set({ edits: [], sending: false });
    // After any save already under way, so nothing written before the wipe outlives it.
    const step = turn.then(() => deps.store.wipe().catch(() => false));
    turn = step;
    await step;
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    load,
    add,
    update,
    discard,
    resolve,
    flush,
    shownKeys,
    showIn,
    setApi(next) {
      client = next;
    },
    setQueryClient(next) {
      cache = next;
    },
    waitsFor: (target) => state.edits.some((e) => e.target === target),
    isSending: (id) => inFlight === id,
    async forget(target) {
      const gone = state.edits.filter((e) => e.target === target && e.id !== inFlight);
      if (gone.length === 0) {
        return;
      }
      const ids = new Set(gone.map((e) => e.id));
      await commit((edits) => edits.filter((e) => !ids.has(e.id))).catch(() => undefined);
    },
    wipe,
  };
}
