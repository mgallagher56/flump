import type { DataSource } from "typeorm";

type Statement = readonly [sql: string, params: Array<unknown>];

const WAIT_MS = 5000;

export async function whileLocked<T>(
  ds: DataSource,
  hold: ReadonlyArray<Statement>,
  action: () => Promise<T>,
  meanwhile: ReadonlyArray<Statement> = [],
) {
  const holder = ds.createQueryRunner();
  await holder.connect();
  await holder.startTransaction();
  try {
    for (const [sql, params] of hold) {
      await holder.query(sql, params);
    }
    let done = false;
    const result = action().then(
      (value) => ({ value, error: undefined }),
      (error: unknown) => ({ value: undefined, error }),
    );
    void result.then(() => {
      done = true;
    });
    const deadline = Date.now() + WAIT_MS;
    let waited = false;
    while (!done && !waited) {
      const rows: Array<object> = await ds.query(
        `SELECT 1 FROM pg_stat_activity
         WHERE datname = current_database() AND wait_event_type = 'Lock'`,
      );
      waited = rows.length > 0;
      if (!waited && Date.now() > deadline) {
        throw new Error("the action neither finished nor waited for a lock");
      }
      await new Promise((resolve) => {
        setTimeout(resolve, 10);
      });
    }
    for (const [sql, params] of meanwhile) {
      await holder.query(sql, params);
    }
    await holder.commitTransaction();
    return { waited, ...(await result) };
  } finally {
    if (holder.isTransactionActive) {
      await holder.rollbackTransaction();
    }
    await holder.release();
  }
}
