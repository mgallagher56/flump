import {
  AddFeatureReviewRequest,
  FeatureReviewStep,
  FeatureState,
  isFeatureKey,
  issuesFromZodError,
  SetFeatureStateRequest,
} from "@flump/api-contract";
import type {
  AdminFeatureDto,
  AdminFeatureListResponse,
  DeleteFeatureReviewResponse,
  FeatureKey,
  FeatureReviewDto,
  ValidationIssue,
} from "@flump/api-contract";
import { getUkCalendarDate } from "@flump/format";
import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { DataSource } from "typeorm";
import { z } from "zod";
import { parseRows } from "../common/parse-rows";
import { preconditionFailed } from "../contract/etag";
import { FeatureStatesService } from "./feature-states.service";
import { defaultStateOf, SWITCHES } from "./switches";
import type { Switches } from "./switches";

const featureNotFound = () => new NotFoundException("Feature not found.");
const reviewNotFound = () => new NotFoundException("Review not found.");

const StateRow = z.object({ key: z.string(), state: FeatureState, updated_at: z.date() });
type StateRow = z.infer<typeof StateRow>;

const ReviewRow = z.object({
  id: z.string(),
  feature_key: z.string(),
  step: FeatureReviewStep,
  checked_by: z.string(),
  checked_on: z.string(),
  link: z.string().nullable(),
  note: z.string().nullable(),
  created_at: z.date(),
});
type ReviewRow = z.infer<typeof ReviewRow>;

const REVIEW_COLUMNS = `"id", "feature_key", "step", "checked_by",
  to_char("checked_on", 'YYYY-MM-DD') AS "checked_on", "link", "note", "created_at"`;

/** The 400 the contract interceptor gives, also given here so it holds with enforcement off. */
function parseOrThrow<S extends z.ZodType>(schema: S, value: unknown, part: string): z.output<S> {
  const result = schema.safeParse(value);
  if (result.success) {
    return result.data;
  }
  // Paths and codes only: the schema messages name the rule, never the value sent.
  const issues: Array<ValidationIssue> = issuesFromZodError(result.error).map((issue) => ({
    ...issue,
    path: `${part}.${issue.path}`,
  }));
  throw new BadRequestException({
    code: "validation_failed",
    message: "Request failed validation",
    issues,
  });
}

/** The area named in the path, or the 404 of an unknown area. */
function knownKey(key: string): FeatureKey {
  if (!isFeatureKey(key)) {
    throw featureNotFound();
  }
  return key;
}

function toReviewDto(row: ReviewRow): FeatureReviewDto {
  return {
    id: row.id,
    step: row.step,
    checkedBy: row.checked_by,
    checkedOn: row.checked_on,
    link: row.link,
    note: row.note,
    createdAt: row.created_at.toISOString(),
  };
}

function toFeatureDto(
  switches: Switches,
  key: FeatureKey,
  saved: StateRow | undefined,
  reviews: ReadonlyArray<FeatureReviewDto>,
): AdminFeatureDto {
  const defaultState = defaultStateOf(switches, key);
  return {
    key,
    state: saved?.state ?? defaultState,
    defaultState,
    saved: saved !== undefined,
    updatedAt: saved ? saved.updated_at.toISOString() : null,
    reviews: [...reviews],
  };
}

/** An empty note or link is stored as none. */
function orNull(value: string | null | undefined): string | null {
  return value === undefined || value === null || value === "" ? null : value;
}

/**
 * The owner's rollout page (features/admin): every area's state with its review records, setting
 * a state and keeping review records. Admin only, by BetaAdminGuard on the controller.
 *
 * The review gate is advisory. Setting a state never checks the review records: moving an area up
 * without them is allowed, and moving one down always is. The records are there for the owner to
 * read before choosing, not for the server to enforce.
 *
 * Logs carry area keys, states, steps and ids only, never a name, a link or a note.
 */
@Injectable()
export class FeatureAdminService {
  private readonly logger = new Logger(FeatureAdminService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly states: FeatureStatesService,
    @Inject(SWITCHES) private readonly switches: Switches,
  ) {}

  /** Now; a seam for the date tests. */
  protected now(): Date {
    return new Date();
  }

  /** Every area in the order of the product's list, read fresh (not from the 30 second cache). */
  async list(): Promise<AdminFeatureListResponse> {
    const stateRows = parseRows(
      "features.admin.states",
      StateRow,
      await this.dataSource.query(`SELECT "key", "state", "updated_at" FROM "feature_states"`),
    );
    const reviewRows = parseRows(
      "features.admin.reviews",
      ReviewRow,
      await this.dataSource.query(
        `SELECT ${REVIEW_COLUMNS} FROM "feature_reviews"
         ORDER BY "checked_on" DESC, "created_at" DESC, "id" DESC`,
      ),
    );
    const saved = new Map(stateRows.map((row) => [row.key, row]));
    const reviews = new Map<string, Array<FeatureReviewDto>>();
    for (const row of reviewRows) {
      reviews.set(row.feature_key, [...(reviews.get(row.feature_key) ?? []), toReviewDto(row)]);
    }
    return {
      features: this.switches.keys.map((key) =>
        toFeatureDto(this.switches, key, saved.get(key), reviews.get(key) ?? []),
      ),
    };
  }

  /**
   * Saves an area's state (`updated_at` now) and drops this instance's cached read, so the change
   * applies here at once and on other instances within FEATURE_STATES_TTL_MS. With `expected` (the
   * `If-Match` version) the state is changed only if the saved row still has that version: 412
   * otherwise, including when no state is saved. Advisory gate: review records are not checked.
   */
  async setState(
    rawKey: string,
    body: unknown,
    expected: Date | undefined,
  ): Promise<AdminFeatureDto> {
    const key = knownKey(rawKey);
    const { state } = parseOrThrow(SetFeatureStateRequest, body, "body");
    // With If-Match: only the version the admin read. Without: only a first save of an area that
    // has none yet, so two first saves (or a stale page) never overwrite each other; the loser gets
    // 412 and reloads.
    const result: unknown = expected
      ? await this.dataSource.query(
          `UPDATE "feature_states" SET "state" = $2, "updated_at" = now()
           WHERE "key" = $1 AND date_trunc('milliseconds', "updated_at") = CAST($3 AS timestamptz)
           RETURNING "key", "state", "updated_at"`,
          [key, state, expected.toISOString()],
        )
      : await this.dataSource.query(
          `INSERT INTO "feature_states" ("key", "state", "updated_at") VALUES ($1, $2, now())
           ON CONFLICT ("key") DO NOTHING
           RETURNING "key", "state", "updated_at"`,
          [key, state],
        );
    const [row] = parseRows("features.admin.setState", StateRow, result);
    if (!row) {
      throw preconditionFailed();
    }
    this.states.forget();
    this.logger.log(`feature_state_set key=${key} state=${state}`);
    const reviews = parseRows(
      "features.admin.reviewsFor",
      ReviewRow,
      await this.dataSource.query(
        `SELECT ${REVIEW_COLUMNS} FROM "feature_reviews" WHERE "feature_key" = $1
         ORDER BY "checked_on" DESC, "created_at" DESC, "id" DESC`,
        [key],
      ),
    );
    return toFeatureDto(this.switches, key, row, reviews.map(toReviewDto));
  }

  /** Records one review step. `checkedOn` may not be after today's UK date. */
  async addReview(rawKey: string, body: unknown): Promise<FeatureReviewDto> {
    const key = knownKey(rawKey);
    const input = parseOrThrow(AddFeatureReviewRequest, body, "body");
    // ISO dates compare as strings.
    if (input.checkedOn > getUkCalendarDate(this.now())) {
      throw new BadRequestException({
        code: "validation_failed",
        message: "Request failed validation",
        issues: [
          { path: "body.checkedOn", code: "custom", message: "must not be after today" },
        ] satisfies Array<ValidationIssue>,
      });
    }
    const [row] = parseRows(
      "features.admin.addReview",
      ReviewRow,
      await this.dataSource.query(
        `INSERT INTO "feature_reviews" ("feature_key", "step", "checked_by", "checked_on", "link", "note")
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING ${REVIEW_COLUMNS}`,
        [key, input.step, input.checkedBy, input.checkedOn, orNull(input.link), orNull(input.note)],
      ),
    );
    if (!row) {
      throw new Error("features.admin.addReview: the insert returned no row");
    }
    this.logger.log(`feature_review_added key=${key} step=${input.step} reviewId=${row.id}`);
    return toReviewDto(row);
  }

  /** Deletes one review record of this area. Unknown area or id, or an id of another area: 404. */
  async removeReview(rawKey: string, id: string): Promise<DeleteFeatureReviewResponse> {
    const key = knownKey(rawKey);
    const rows = parseRows(
      "features.admin.removeReview",
      z.object({ id: z.string() }),
      await this.dataSource.query(
        `DELETE FROM "feature_reviews" WHERE "id" = $1 AND "feature_key" = $2 RETURNING "id"`,
        [id, key],
      ),
    );
    if (rows.length === 0) {
      throw reviewNotFound();
    }
    this.logger.log(`feature_review_deleted key=${key} reviewId=${id}`);
    return { success: true };
  }
}
