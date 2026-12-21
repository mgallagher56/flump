import { DataSource } from "typeorm";
import {
  describeUmamiRetentionReport,
  runUmamiRetention,
  UMAMI_CONNECTION_LIMITS,
  umamiDbConnectionFromEnv,
} from "./umami-retention";
import type { UmamiDbConnection, UmamiRetentionReport } from "./umami-retention";

export interface UmamiRetentionResult {
  report: UmamiRetentionReport;
  lines: Array<string>;
}

/** A one-connection data source for Umami's database: no entities, no migrations, never synced. */
export function umamiDataSource(connection: UmamiDbConnection): DataSource {
  const { user, ...rest } = connection;
  return new DataSource({
    type: "postgres",
    ...rest,
    username: user,
    entities: [],
    migrations: [],
    synchronize: false,
    migrationsRun: false,
    extra: { max: 1, ...UMAMI_CONNECTION_LIMITS },
  });
}

/**
 * Opens one connection to Umami's database, runs the retention once and closes it, whatever
 * happens (so its advisory lock always ends with it). Returns null, without connecting, while
 * UMAMI_DATABASE_URL is unset. Shared by the backend's schedule and the command.
 */
export async function runUmamiRetentionOnce(
  env: Record<string, string | undefined>,
  now: Date,
  options: { dryRun?: boolean } = {},
): Promise<UmamiRetentionResult | null> {
  const connection = umamiDbConnectionFromEnv(env);
  if (!connection) {
    return null;
  }
  const ds = umamiDataSource(connection);
  try {
    await ds.initialize();
    const runner = ds.createQueryRunner();
    try {
      await runner.connect();
      const report = await runUmamiRetention(runner, now, options);
      return { report, lines: describeUmamiRetentionReport(report) };
    } finally {
      await runner.release().catch(() => undefined);
    }
  } finally {
    if (ds.isInitialized) {
      await ds.destroy().catch(() => undefined);
    }
  }
}
