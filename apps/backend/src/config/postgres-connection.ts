import type { DbConfig, DbHostConnection } from "./db.config";

/**
 * How any product's server reaches its database: the address, TLS, and the pool and time limits
 * that the user-data write fence relies on. The product adds its tables.
 *
 * DATABASE_URL is split into discrete fields rather than handed to the driver:
 * a `?sslmode=...` in the URL could otherwise override the resolver's `ssl`
 * decision inside pg. Query parameters on the URL are therefore ignored.
 */
export function postgresConnection(db: DbConfig) {
  let connection: DbHostConnection;
  if ("url" in db.connection) {
    const url = new URL(db.connection.url);
    connection = {
      host: url.hostname,
      port: url.port ? Number(url.port) : 5432,
      username: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: decodeURIComponent(url.pathname.replace(/^\//, "")),
    };
  } else {
    connection = db.connection;
  }

  return {
    type: "postgres" as const,
    ...connection,
    ssl: db.ssl,
    // Handed to the pg Pool. Fail fast instead of queueing forever: a request waits at most
    // connectionTimeoutMillis for a connection, and Postgres cancels a statement, a lock wait
    // or an idle open transaction past its limit. These apply to migrations at boot too; a
    // migration lifts them for itself through the helpers in config/migration-lock.ts.
    extra: {
      max: db.pool.max,
      connectionTimeoutMillis: db.pool.connectionTimeoutMillis,
      idleTimeoutMillis: db.pool.idleTimeoutMillis,
      statement_timeout: db.pool.statementTimeoutMillis,
      lock_timeout: db.pool.lockTimeoutMillis,
      idle_in_transaction_session_timeout: db.pool.idleInTransactionTimeoutMillis,
      // Timestamp columns have no time zone (audit M5), so the session is pinned to UTC
      // to match the UTC Node process (main.ts).
      options: "-c TimeZone=UTC",
    },
  };
}
