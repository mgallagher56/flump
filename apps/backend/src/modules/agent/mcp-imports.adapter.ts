import { etagFor, ImportRef, StageChangesRequest, StageImportRequest } from "@flump/api-contract";
import { FlumpToolError, shortIdIndex, shortIdKey, WRITE_STAGE_SCOPE } from "@flump/mcp";
import type {
  McpImportBatch,
  McpImportProvider,
  McpStageChangesInput,
  McpStageImportInput,
  VerifiedToken,
} from "@flump/mcp";
import {
  BadRequestException,
  ConflictException,
  GoneException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { z } from "zod";
import { ABSENT_VERSION, STAGED_REF_PREFIX } from "../../changes/change-handler";
import type { NestedRef } from "../../changes/change-handler";
import { FeatureStatesService } from "../../features/feature-states.service";
import { RATE_LIMIT_POLICIES } from "../../security/rate-limit.decorator";
import { RateLimitStore } from "../../security/rate-limit.store";
import {
  ACCOUNT_CHANGE_MONTHS_CAP,
  IMPORT_DISCARDED,
  ImportsService,
} from "../imports/imports.service";
import type { ImportBatchView } from "../imports/imports.service";
import { importReviewUrl } from "../imports/review-url";
import { runAsUserRequest } from "../privacy/user-data-lock";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/**
 * Cap messages from ImportsService ("At most N ... per import", among them the account edits and
 * deletes of a change set, and "At most N open imports").
 */
const CAP_MESSAGE = /^At most \d+ /;
/**
 * The target sent for a short id that names none of the user's records. It is not a UUID, so the
 * imports service answers `target_not_found` for the row (and `unknown_field` on an add), exactly
 * as for another user's id: the agent's own text never reaches the service as a target.
 */
const UNRESOLVED_TARGET = "unresolved";

type ChangeFields = NonNullable<StageChangesRequest["changes"][number]["fields"]>;

const entryOf = (item: object, key: string): unknown =>
  Object.entries(item).find(([name]) => name === key)?.[1];

const isRecord = (value: unknown): value is object =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/**
 * Swaps each id a kind holds inside a field (`ChangeHandler.nestedRefs`) for `resolve(kind, id)`,
 * on a copy of that field: the agent's own input is never changed in place. A field that holds no
 * such list, and an item of no kind it names, is left as it is for the kind's schema to judge.
 */
function resolveNestedIds(
  fields: ChangeFields,
  ref: NestedRef,
  resolve: (kind: string, id: string) => string,
): void {
  const value: unknown = fields[ref.field];
  const items = "list" in ref ? isRecord(value) && entryOf(value, ref.list) : value;
  if (!Array.isArray(items)) {
    return;
  }
  const resolved = items.map((item: unknown) => {
    if (!isRecord(item)) {
      return item;
    }
    const id = entryOf(item, ref.key);
    const kind = "kind" in ref ? ref.kind : entryOf(ref.kinds, String(entryOf(item, ref.kindKey)));
    return typeof id === "string" && typeof kind === "string"
      ? { ...item, [ref.key]: resolve(kind, id) }
      : item;
  });
  fields[ref.field] =
    "list" in ref && isRecord(value) ? { ...value, [ref.list]: resolved } : resolved;
}

const nestedKinds = (ref: NestedRef): ReadonlyArray<string> =>
  "kind" in ref ? [ref.kind] : Object.values(ref.kinds);

/**
 * The MCP side of the import pipeline (E17 re-plan PR D). MCP tool calls land in this process
 * (McpService runs the MCP handler), so this is where `write:stage` is enforced server-side: the
 * token is checked here again, whatever the tool layer did. It applies the same rules as
 * POST /imports and GET /imports/:id: the imports rollout flag, the contract schema, the `importStage`
 * rate limit (one shared per-user budget with the REST route and both staging tools; a replayed
 * key is not charged), then ImportsService. Change sets (`stage_changes`) get the same checks and
 * the same budget, and their short ids are resolved here over the user's own records only. It has
 * no commit, revert, discard or delete: those need a web session, and only the user saves a change set.
 */
@Injectable()
export class McpImportsAdapter implements McpImportProvider {
  constructor(
    private readonly imports: ImportsService,
    @Inject(RateLimitStore) private readonly rateLimits: RateLimitStore,
    private readonly features: FeatureStatesService,
  ) {}

  async stageImport(token: VerifiedToken, input: McpStageImportInput): Promise<McpImportBatch> {
    // /mcp is outside the AuthGuard and its interceptor: run as the token's user, so the staging
    // writes take the user-data write fence and cannot land after the user's erasure.
    return runAsUserRequest(token.userId, () => this.stageAsUser(token, input));
  }

  private async stageAsUser(
    token: VerifiedToken,
    input: McpStageImportInput,
  ): Promise<McpImportBatch> {
    await this.authorize(token);
    const parsed = StageImportRequest.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      // The path and the schema's own message only; never the offending value.
      throw new FlumpToolError("INVALID_ARGUMENT", issue?.message ?? "Invalid import rows.", {
        hint: "Check the input schema and try again.",
        ...(issue?.path.length && { field: issue.path.join(".") }),
      });
    }
    await this.chargeUnlessReplay(token, parsed.data.idempotencyKey);
    const body = parsed.data;
    const view = await this.run(() =>
      this.imports.stage(token.userId, {
        ...(body.batchId && { batchId: body.batchId }),
        idempotencyKey: body.idempotencyKey,
        ...(body.more !== undefined && { more: body.more }),
        accounts: body.accounts,
        balances: body.balances,
      }),
    );
    return toMcpBatch(view);
  }

  async stageChanges(token: VerifiedToken, input: McpStageChangesInput): Promise<McpImportBatch> {
    // As stageImport: run as the token's user, under the user-data write fence.
    return runAsUserRequest(token.userId, () => this.stageChangesAsUser(token, input));
  }

  private async stageChangesAsUser(
    token: VerifiedToken,
    input: McpStageChangesInput,
  ): Promise<McpImportBatch> {
    await this.authorize(token);
    // The contract schema checks the shape first. `id` is carried as `targetId` until resolved.
    const parsed = StageChangesRequest.safeParse({
      ...(input.batchId !== undefined && { batchId: input.batchId }),
      idempotencyKey: input.idempotencyKey,
      ...(input.more !== undefined && { more: input.more }),
      changes: input.changes.map((c) => ({
        ref: c.ref,
        kind: c.kind,
        action: c.action,
        ...(c.id !== undefined && { targetId: c.id }),
        ...(c.version !== undefined && { version: c.version ?? etagFor(ABSENT_VERSION) }),
        ...(c.fields !== undefined && { fields: c.fields }),
      })),
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      // The path and the schema's own message only; never the offending value.
      throw new FlumpToolError("INVALID_ARGUMENT", issue?.message ?? "Invalid changes.", {
        hint: "Check the input schema and try again.",
        ...(issue?.path.length && { field: issue.path.join(".") }),
      });
    }
    const body = parsed.data;
    // Charged once per call, like stage_import: both carry at most 5,000 rows a call, and the
    // service checks each row against one indexed lookup of the user's own record.
    const replay = await this.chargeUnlessReplay(token, body.idempotencyKey);
    // A replay stages nothing, so its targets are never read; the service returns that call's result.
    const changes = replay
      ? body.changes.map((c) => ({
          ...c,
          ...(c.targetId !== undefined && { targetId: UNRESOLVED_TARGET }),
        }))
      : await this.resolveTargets(token, body.changes);
    const view = await this.run(() =>
      this.imports.stageChanges(token.userId, {
        ...(body.batchId && { batchId: body.batchId }),
        idempotencyKey: body.idempotencyKey,
        ...(body.more !== undefined && { more: body.more }),
        changes,
      }),
    );
    return toMcpBatch(view);
  }

  /**
   * Swaps each short id for the UUID of the user's own record it names: the target, and each id in
   * a field that holds ids of another kind (an invoice's work log entries, a balance's account,
   * the budget lines a retirement plan's target names). Per kind, the user's
   * records are read once and each record's short id is computed once, so a call costs one HMAC
   * per record, not one per record per change. An id that names none of them, a raw UUID
   * included, or that two records share (a truncated-hash collision: never guess), becomes
   * UNRESOLVED_TARGET. In an id field, an unresolved id shaped like a ref is marked with
   * STAGED_REF_PREFIX instead, so staging can say it names a record staged as an add.
   */
  private async resolveTargets(
    token: VerifiedToken,
    changes: StageChangesRequest["changes"],
  ): Promise<StageChangesRequest["changes"]> {
    const key = shortIdKey(token);
    const idFieldsOf = (kind: string) => Object.entries(this.imports.changeIdFields(kind));
    const kinds = new Set(
      changes.flatMap((c) => [
        ...(c.targetId === undefined ? [] : [c.kind]),
        ...(c.fields === undefined ? [] : idFieldsOf(c.kind).map(([, kind]) => kind)),
        ...(c.fields === undefined
          ? []
          : this.imports.changeNestedRefs(c.kind).flatMap(nestedKinds)),
      ]),
    );
    const indexes = new Map<string, Map<string, Array<string>>>();
    for (const kind of kinds) {
      const t = await this.run(() => this.imports.changeTargets(token.userId, kind));
      if (t) {
        indexes.set(kind, shortIdIndex(key, t.shortIdKind, t.ids));
      }
    }
    const resolve = (kind: string, id: string): string | undefined => {
      const matches = indexes.get(kind)?.get(id);
      return matches?.length === 1 ? matches[0] : undefined;
    };
    const resolveId = (kind: string, id: string): string => {
      const found = resolve(kind, id);
      if (found) {
        return found;
      }
      return !UUID.test(id) && ImportRef.safeParse(id).success
        ? `${STAGED_REF_PREFIX}${id}`
        : UNRESOLVED_TARGET;
    };
    return changes.map((c) => {
      const fields = c.fields === undefined ? undefined : { ...c.fields };
      for (const [field, kind] of fields ? idFieldsOf(c.kind) : []) {
        const value = fields?.[field];
        if (fields && Array.isArray(value)) {
          fields[field] = value.map((id: unknown) =>
            typeof id === "string" ? resolveId(kind, id) : id,
          );
        } else if (fields && typeof value === "string") {
          fields[field] = resolveId(kind, value);
        }
      }
      for (const ref of fields ? this.imports.changeNestedRefs(c.kind) : []) {
        if (fields) {
          resolveNestedIds(fields, ref, resolveId);
        }
      }
      return {
        ...c,
        ...(fields !== undefined && { fields }),
        ...(c.targetId !== undefined && {
          targetId: resolve(c.kind, c.targetId) ?? UNRESOLVED_TARGET,
        }),
      };
    });
  }

  /**
   * Charges the shared `importStage` budget unless the key already names one of the user's stage
   * calls. A replay adds nothing, so it is not charged (a client retrying after a timeout must not
   * lock itself out). Returns whether the call is a replay.
   */
  private async chargeUnlessReplay(token: VerifiedToken, idempotencyKey: string): Promise<boolean> {
    if (await this.imports.isReplay(token.userId, idempotencyKey)) {
      return true;
    }
    const decision = this.rateLimits.hit(
      `user:${token.userId}:importStage`,
      RATE_LIMIT_POLICIES.importStage,
    );
    if (!decision.allowed) {
      throw new FlumpToolError("RATE_LIMITED", "Too many staging calls this hour.", {
        hint: "Wait, then resend the same chunk with the same idempotencyKey.",
        retryAfterSeconds: decision.retryAfterSeconds,
      });
    }
    return false;
  }

  async getImportStatus(token: VerifiedToken, batchId: string): Promise<McpImportBatch> {
    await this.authorize(token);
    if (!UUID.test(batchId)) {
      throw notFound();
    }
    return toMcpBatch(await this.run(() => this.imports.get(token.userId, batchId)));
  }

  /**
   * Server-side scope check, plus the `imports` rollout flag the session routes carry, answered as
   * a missing import.
   */
  private async authorize(token: VerifiedToken): Promise<void> {
    if (!token.scopes.includes(WRITE_STAGE_SCOPE)) {
      throw new FlumpToolError(
        "INSUFFICIENT_SCOPE",
        `Staging needs the ${WRITE_STAGE_SCOPE} scope.`,
        {
          hint: "This connection can only read. In Flump, open Connect AI and disconnect it, then connect this app again by signing in and approve it.",
        },
      );
    }
    if (!(await this.run(() => this.features.isEnabled("imports", token.userId)))) {
      throw notFound();
    }
  }

  /** Maps ImportsService's HTTP exceptions to tool errors. Their messages are fixed strings. */
  private async run<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      if (error instanceof NotFoundException) {
        if (FeatureDisabled.safeParse(error.getResponse()).success) {
          throw new FlumpToolError("INVALID_ARGUMENT", error.message, {
            hint: "Stage the other changes without this one, and tell the user it is not open to them.",
          });
        }
        throw notFound();
      }
      // The write fence: the user's reset or erasure is running (503), or the account is erased.
      if (error instanceof ServiceUnavailableException) {
        throw new FlumpToolError("UNAVAILABLE", "Flump is busy with this account.", {
          hint: "Try again in a minute.",
          retryable: true,
        });
      }
      if (error instanceof GoneException) {
        throw new FlumpToolError("UNAVAILABLE", "This account has been deleted.", {
          hint: "Nothing can be staged for it.",
          retryable: false,
        });
      }
      const message = error instanceof Error ? error.message : "";
      if (error instanceof BadRequestException || error instanceof ConflictException) {
        if (message === ACCOUNT_CHANGE_MONTHS_CAP) {
          throw new FlumpToolError("LIMIT_EXCEEDED", `${message}.`, {
            hint: "Put some of the account type changes and deletes in another change set.",
          });
        }
        if (message === IMPORT_DISCARDED) {
          throw new FlumpToolError("CONFLICT", `${message}.`, {
            hint: "Send no more of it, and do not stage it again unless the user asks.",
          });
        }
        if (CAP_MESSAGE.test(message)) {
          throw new FlumpToolError("LIMIT_EXCEEDED", `${message}.`, {
            hint: "Stage fewer rows per batch, or ask the user to save or discard an open import in Flump.",
          });
        }
        if (error instanceof ConflictException) {
          throw new FlumpToolError("CONFLICT", `${message}.`, {
            hint: "Start a new batch (omit batchId) with a new idempotencyKey.",
          });
        }
        throw new FlumpToolError("INVALID_ARGUMENT", `${message}.`, {
          hint: "Check the input schema and try again.",
        });
      }
      throw error;
    }
  }
}

const FeatureDisabled = z.object({ code: z.literal("feature_disabled") });

const notFound = () =>
  new FlumpToolError("NOT_FOUND", "Import not found.", {
    hint: "Use a batchId returned by stage_import or stage_changes for this user.",
  });

/**
 * Copies listed fields only: the view never holds names, values, staged fields or titles, and
 * neither does this.
 */
function toMcpBatch(view: ImportBatchView): McpImportBatch {
  return {
    batchId: view.batchId,
    status: view.status,
    mode: view.mode,
    reviewUrl: importReviewUrl(view.batchId),
    rows: view.rows,
    stillArriving: view.stillArriving,
    discarded: view.discardedAt !== null,
    counts: {
      staged: view.counts.staged,
      new: view.counts.new,
      overwrite: view.counts.overwrite,
      unchanged: view.counts.unchanged,
      skipped: view.counts.skipped,
      errors: view.counts.errors,
      changes: {
        add: view.counts.changes.add,
        edit: view.counts.changes.edit,
        delete: view.counts.changes.delete,
        saved: view.counts.changes.saved,
        skipped: view.counts.changes.skipped,
        conflicts: view.counts.changes.conflicts,
      },
    },
    validationErrors: view.validationErrors.map((e) => ({
      ref: e.ref,
      ...(e.month && { month: e.month }),
      code: e.code,
    })),
    changeErrors: view.changeErrors.map((e) => ({
      ref: e.ref,
      code: e.code,
      ...(e.field && { field: e.field }),
    })),
    createdAt: view.createdAt,
    expiresAt: view.expiresAt,
    committedAt: view.committedAt,
    revertedAt: view.revertedAt,
  };
}
