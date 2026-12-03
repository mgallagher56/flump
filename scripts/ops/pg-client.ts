// The slice of pg's Client that the ops scripts and their tests use. pg is installed under
// apps/backend only and ships no type declarations, so the scripts load it lazily and describe it
// here instead of importing its types.

interface PgQueryResult<Row extends object> {
  rows: Array<Row>;
  rowCount: number | null;
}

export interface PgClientConfig {
  connectionString: string;
}

export interface PgClient {
  connect(): Promise<void>;
  end(): Promise<void>;
  /**
   * As in pg, the row type is the caller's statement of the columns the SQL selects. With none
   * given, no column can be read.
   */
  query<Row extends object = object>(
    sql: string,
    params?: Array<unknown>,
  ): Promise<PgQueryResult<Row>>;
}
