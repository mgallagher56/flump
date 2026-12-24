// Setup file of a mutation run's database pass (vitest.stryker-db.config.ts). On a Mac, Docker's
// clock runs a few milliseconds ahead, and this database keeps its data in memory, so a row due
// "now" would not be due yet when the app looks. The process takes the database's clock instead.
import { DataSource } from "typeorm";

const realNow = Date.now;
const url = process.env.TEST_DATABASE_URL_BEFORE_WORKER ?? process.env.TEST_DATABASE_URL;
const db = new DataSource({ type: "postgres", url, entities: [], migrations: [] });
await db.initialize();
let quickest = Infinity;
let ahead = 0;
for (let i = 0; i < 30; i += 1) {
  const sent = performance.now();
  const rows: Array<{ now: string }> = await db.query(
    "SELECT extract(epoch FROM clock_timestamp()) * 1000 AS now",
  );
  const took = performance.now() - sent;
  if (took < quickest) {
    quickest = took;
    ahead = Number(rows[0]?.now) + took / 2 - (performance.timeOrigin + performance.now());
  }
}
await db.destroy();

if (ahead > 0) {
  const shift = Math.ceil(ahead) + 1;
  const now = () => realNow() + shift;
  Date.now = now;
  globalThis.Date = new Proxy(Date, {
    construct: (target, args, newTarget) => {
      const date: unknown = Reflect.construct(target, args.length > 0 ? args : [now()], newTarget);
      if (date instanceof target) {
        return date;
      }
      throw new TypeError("not a date");
    },
  });
}
