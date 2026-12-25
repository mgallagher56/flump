/** The DI token of the product's list of policies (RetentionModule.forRoot). */
export const RETENTION_POLICIES = "RETENTION_POLICIES";

export interface RetentionPolicy {
  /** Short name used in the log line. */
  name: string;
  table: string;
  /** SQL condition on the table's rows; `$1` is the run's `now` (timestamptz). */
  where: string;
  /** Why the rows go at that point, for the data map and reviewers. */
  reason: string;
  /**
   * True for `audit_events` only (SEC-F): the table refuses a DELETE unless the transaction has
   * declared the `retention` reason, so each batch runs in its own transaction that sets it.
   */
  guardedAuditDelete?: boolean;
  /**
   * When set, matching rows are not deleted: this SET clause blanks the data instead, and must
   * make the row stop matching `where` (so the batch loop ends). `$1` is the run's `now`.
   */
  clear?: string;
}
