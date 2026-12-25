// Setup file of a mutation run's database pass (vitest.stryker-db.config.ts). On a Mac, Docker's
// clock runs a few milliseconds ahead, and this database keeps its data in memory, so a row due
// "now" would not be due yet when the app looks. The process takes the database's clock instead.
import { DataSource } from "typeorm";

// A worker that keeps its process for the next spec file runs this again, on the clock set here. The
// real one is kept, or each file would move the clock further ahead.
const kept = globalThis as typeof globalThis & {
  flumpRealDate?: DateConstructor;
  flumpRealNow?: () => number;
};
const RealDate = kept.flumpRealDate ?? Date;
const realNow = kept.flumpRealNow ?? Date.now;
kept.flumpRealDate = RealDate;
kept.flumpRealNow = realNow;
const url = process.env.TEST_DATABASE_URL_BEFORE_WORKER ?? process.env.TEST_DATABASE_URL;
const db = new DataSource({ type: "postgres", url, entities: [], migrations: [] });
await db.initialize();
// Measured against the wall clock, which is the one shifted. performance.now() drifts away from it by
// tens of milliseconds in a process that lives for hours, as Stryker's do.
let quickest = Infinity;
let ahead = 0;
for (let i = 0; i < 30; i += 1) {
  const wall = realNow();
  const sent = performance.now();
  const rows: Array<{ now: string }> = await db.query(
    "SELECT extract(epoch FROM clock_timestamp()) * 1000 AS now",
  );
  const took = performance.now() - sent;
  if (took < quickest) {
    quickest = took;
    ahead = Number(rows[0]?.now) - (wall + took / 2);
  }
}
await db.destroy();

if (ahead > 0) {
  const shift = Math.ceil(ahead);
  const now = () => realNow() + shift;
  RealDate.now = now;
  globalThis.Date = new Proxy(RealDate, {
    construct: (target, args, newTarget) => {
      const date: unknown = Reflect.construct(target, args.length > 0 ? args : [now()], newTarget);
      if (date instanceof target) {
        return date;
      }
      throw new TypeError("not a date");
    },
  });
}
