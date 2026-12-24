import { defineConfig } from "vite-plus";
import { ensureDatabase } from "./test/support/perWorkerDatabase";
import base from "./vitest.config";

/**
 * The Vitest config of the second pass of a mutation run (scripts/run-mutation.ts): the "db"
 * project of vitest.config.ts on its own, against the throwaway Postgres in TEST_DATABASE_URL. The
 * migrations specs stay out: migrations are not mutated, and those specs take over ten minutes.
 */
const { projects, coverage: _coverage, ...root } = base.test ?? {};
const db = projects?.find(
  (project) => typeof project === "object" && "test" in project && project.test?.name === "db",
);
if (!db || typeof db !== "object" || !("test" in db) || !db.test) {
  throw new Error('vitest.config.ts has no "db" project for Stryker to run');
}
const { name: _name, include = [], ...dbTest } = db.test;

/**
 * Leaves out the authorisation specs' last check, that every route was called. Stryker runs only
 * the tests that reach a fault, so it would fail for every fault and count each one as an error.
 */
const ROUTE_CHECK = /expect\(\[\.\.\.exercised\]\.sort\(\)\)\.toEqual\(\w+\);/;
const withoutRouteCheck = {
  name: "mutation-without-route-check",
  enforce: "pre" as const,
  transform(code: string, id: string) {
    return id.includes("/test/authz/authz.") && ROUTE_CHECK.test(code)
      ? { code: code.replace(ROUTE_CHECK, ""), map: null }
      : undefined;
  },
};

/**
 * Stryker runs each of its workers as a Vitest of its own, all with the same worker ids and the same
 * global set-up, so each gets a base database of its own to derive the others from.
 */
async function useOwnBaseDatabase(): Promise<void> {
  const { STRYKER_MUTATOR_WORKER: worker, TEST_DATABASE_URL: shared } = process.env;
  if (!worker || !shared) {
    return;
  }
  const own = new URL(shared);
  if (own.pathname.endsWith(`_s${worker}`)) {
    return;
  }
  own.pathname += `_s${worker}`;
  await ensureDatabase(shared, own.pathname.slice(1));
  process.env.TEST_DATABASE_URL = own.toString();
}

export default defineConfig(async () => {
  await useOwnBaseDatabase();
  return {
    plugins: [withoutRouteCheck],
    test: {
      ...root,
      ...dbTest,
      include: include.filter((file) => !file.startsWith("src/migrations/")),
      runner: "./test/support/mutation-db.runner.mts",
      setupFiles: ["./test/support/database-clock.setup.mts", ...[dbTest.setupFiles ?? []].flat()],
      env: { ...root.env, ...dbTest.env, REQUIRE_DB_TESTS: "1" },
    },
  };
});
