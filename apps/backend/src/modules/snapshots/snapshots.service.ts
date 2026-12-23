import { Injectable } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../common/parse-rows";
import { checkMonthWrite, writeMonthIn } from "./balance-writes";
import type { UpsertSnapshotInput, UpsertSnapshotResult } from "./balance-writes";

/** Row shapes of the raw queries below, as `pg` returns them (numeric as string, int4 as number). */
const LatestMonthsRow = z.object({
  completed: z.string().nullable(),
  started: z.string().nullable(),
});

/**
 * Monthly snapshot writes (E30). The service re-validates everything the contract describes,
 * because the contract may run in shadow mode.
 */
@Injectable()
export class SnapshotsService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /**
   * The latest month the user finished a check-in for (`snapshot_checkins`), or null. The check-in
   * reminder reads this rather than "any balance recorded this month", which a new account or a
   * balance edit also writes (system audit slice 4, CH-3, L70).
   */
  async latestCompletedMonth(userId: string): Promise<string | null> {
    return (await this.latestMonths(userId)).completed;
  }

  /**
   * The latest finished check-in month and the latest month a check-in was started for (finished
   * or not), both from `snapshot_checkins`. A started row is written only by the check-in's own
   * saves (`checkIn: true`), never by an account edit, a sync or an agent (CH-3).
   */
  async latestMonths(
    userId: string,
  ): Promise<{ completed: string | null; started: string | null }> {
    const rows = parseRows(
      "snapshots.latest-months",
      LatestMonthsRow,
      await this.dataSource.query(
        `SELECT max("month") FILTER (WHERE "completed_at" IS NOT NULL) AS "completed",
                max("month") AS "started"
         FROM "snapshot_checkins" WHERE "user_id" = $1`,
        [userId],
      ),
    );
    return { completed: rows[0]?.completed ?? null, started: rows[0]?.started ?? null };
  }

  /**
   * `PUT /snapshots/:month`: batch upsert of account values for one Europe/London month. Partial
   * allowed, past months editable, future months rejected. Every account must belong to `userId`;
   * a foreign or unknown id fails the whole request with the same 404 as an unknown account, and
   * nothing is written.
   *
   * The latest write wins unless `options.expected` is given (the `If-Match` list, BE-16): then a
   * row this request would replace must have one of those versions, or already hold the same
   * figure, else the whole request is a 412 and nothing is written. `now` is the time of the
   * write and the version (`updated_at`) of every row it stores.
   */
  async upsertMonth(
    userId: string,
    monthParam: string,
    input: UpsertSnapshotInput,
    now: Date = new Date(),
    options: { expected?: ReadonlyArray<Date> } = {},
  ): Promise<UpsertSnapshotResult> {
    // Every rule that reads no row is checked before a transaction opens.
    const checked = checkMonthWrite(monthParam, input, now);
    return this.dataSource.transaction((manager) =>
      writeMonthIn(manager, userId, checked, { ...options, skipClosedZeros: true }),
    );
  }
}
