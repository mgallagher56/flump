/**
 * E41. The local mutation check (owner decision, 20 November 2026): run about once a month, or
 * before a release, by whoever chooses to. Not a CI job.
 *
 * Usage:
 *   bun run mutation <packageDir>   for example packages/mcp or apps/backend
 *   bun run mutation all            every package with a stryker.config.json, one after another
 *
 * For each package: build its workspace dependencies from unmutated source (packages read each
 * other's built dist), run Stryker on the whole package with --force, then check the score against
 * the floor in scripts/mutation-baseline.json. Exit 1 if any package fails its floor or its run.
 *
 * The backend has a second pass (owner decision, 24 December 2026): its database specs run on the
 * places its unit specs miss, against a throwaway Postgres in Docker, and the check reads the two
 * reports joined.
 *
 * Stryker writes faults into the real source files while it runs (inPlace), so do not edit or
 * commit files in a package while its run is going.
 */
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { joinReports, missedRanges } from "./lib/mutation-db-pass";
import { configuredPackages, readReport } from "./lib/mutation-score";

const root = join(import.meta.dir, "..");
const target = process.argv[2];
const packages = configuredPackages(root);

if (!target || (target !== "all" && !packages.includes(target))) {
  console.error(`Usage: bun run mutation <all|${packages.join("|")}>`);
  process.exit(2);
}

/** Runs a command with the terminal attached; true when it exits 0. */
function run(cmd: Array<string>, cwd: string): boolean {
  const stdio: ["inherit", "inherit", "inherit"] = ["inherit", "inherit", "inherit"];
  return Bun.spawnSync(cmd, { cwd, stdio }).exitCode === 0;
}

const docker = (...args: Array<string>) => Bun.spawnSync(["docker", ...args], { stderr: "pipe" });

const DB_CONFIG = "vitest.stryker-db.config.ts";
const hasDbPass = (pkg: string) => existsSync(join(root, pkg, DB_CONFIG));

const selected = target === "all" ? packages : [target];
if (selected.some(hasDbPass) && docker("info").exitCode !== 0) {
  console.error(
    "The backend's run needs Docker for its database specs. Start Docker, then try again.",
  );
  process.exit(2);
}

const STRYKER = join(root, "node_modules/@stryker-mutator/core/bin/stryker.js");
const DATABASE = "flump_mutation_test";

/** Runs `work` with the URL of a Postgres of its own, kept in memory and always removed. */
async function withPostgres(
  work: (url: string, signal: AbortSignal) => Promise<boolean>,
): Promise<boolean> {
  const name = `flump-mutation-${process.pid}`;
  const password = randomUUID();
  let exitCode: number | null = null;
  const stop = new AbortController();
  // Stryker puts the source files back on a first signal and gives up on a second. So it runs in a
  // process group of its own, where Ctrl+C does not reach it, and gets the one signal sent here.
  const onSignal = (_signal: NodeJS.Signals, number: number) => {
    exitCode = 128 + number;
    stop.abort();
  };
  const signals = ["SIGINT", "SIGTERM", "SIGHUP"] as const;
  for (const signal of signals) {
    process.on(signal, onSignal);
  }
  try {
    const labels = ["--label", "flump.purpose=test-db", "--label", `flump.worktree=${root}`];
    const memory = ["--tmpfs", "/var/lib/postgresql:size=8g"];
    const login = ["-e", `POSTGRES_PASSWORD=${password}`, "-e", `POSTGRES_DB=${DATABASE}`];
    const fast = ["fsync=off", "synchronous_commit=off", "full_page_writes=off"];
    const settings = [...fast, "max_connections=300"].flatMap((setting) => ["-c", setting]);
    const started = docker(
      "run",
      "-d",
      "--rm",
      "--name",
      name,
      "-p",
      "127.0.0.1::5432",
      ...labels,
      ...memory,
      ...login,
      "postgres:18-alpine",
      ...settings,
    );
    if (started.exitCode !== 0) {
      console.error(`Postgres did not start: ${started.stderr.toString()}`);
      return false;
    }
    const port = docker("port", name, "5432/tcp").stdout.toString().trim().split(":").at(-1);
    const ready = () =>
      docker("exec", name, "pg_isready", "-h", "127.0.0.1", "-U", "postgres", "-d", DATABASE)
        .exitCode === 0;
    for (let tries = 0; !stop.signal.aborted && !ready(); tries += 1) {
      if (tries === 120) {
        console.error("Postgres was not ready within a minute.");
        return false;
      }
      await Bun.sleep(500);
    }
    if (stop.signal.aborted) {
      return false;
    }
    const url = `postgresql://postgres:${password}@127.0.0.1:${port}/${DATABASE}`;
    return await work(url, stop.signal);
  } finally {
    docker("rm", "-fv", name);
    // The signal's handler runs once this thread is free again.
    await Bun.sleep(0);
    for (const signal of signals) {
      process.off(signal, onSignal);
    }
    if (exitCode !== null) {
      process.exit(exitCode);
    }
  }
}

/** The database specs on what the unit specs missed; the joined report replaces the unit one. */
async function runDbPass(pkg: string): Promise<boolean> {
  const cwd = join(root, pkg);
  const reports = join(cwd, "reports/mutation");
  const reportPath = join(reports, "mutation.json");
  const unit = readReport(reportPath);
  const mutate = missedRanges(unit);
  if (mutate.length === 0) {
    return true;
  }
  const config: unknown = JSON.parse(readFileSync(join(cwd, "stryker.config.json"), "utf8"));
  const dbReport = join(reports, "mutation-db.json");
  const configPath = join(reports, "stryker-db.config.json");
  writeFileSync(join(reports, "mutation-unit.json"), JSON.stringify(unit));
  writeFileSync(
    configPath,
    JSON.stringify({
      ...Object(config),
      vitest: { configFile: DB_CONFIG, related: true },
      mutate,
      reporters: ["json", "progress-append-only"],
      jsonReporter: { fileName: dbReport },
      incremental: false,
      // A fault in code that runs once at load would rerun every spec that loads the file.
      ignoreStatic: true,
      // Shorter limits gave false time-outs.
      dryRunTimeoutMinutes: 60,
      timeoutMS: 120_000,
      timeoutFactor: 3,
    }),
  );
  console.log(`\n${mutate.length} places the unit specs miss: now the database specs.`);
  const ran = await withPostgres(async (url, signal) => {
    const child = Bun.spawn(["node", STRYKER, "run", configPath, "--concurrency", "5"], {
      cwd,
      env: { ...process.env, TEST_DATABASE_URL: url },
      stdio: ["inherit", "inherit", "inherit"],
      detached: true,
      signal,
    });
    return (await child.exited) === 0;
  });
  if (!ran) {
    return false;
  }
  const { report, errors, doubtful } = joinReports(unit, readReport(dbReport));
  writeFileSync(reportPath, JSON.stringify(report));
  if (errors.length > 0) {
    console.log(
      `\nEnded in an error, so the unit result stands. Check them:\n${errors.join("\n")}`,
    );
  }
  if (doubtful.length > 0) {
    console.log(
      `\nCaught by a deadlock or a time limit, so maybe no real catch:\n${doubtful.join("\n")}`,
    );
  }
  return true;
}

const results: Array<{ pkg: string; passed: boolean; minutes: number }> = [];
for (const pkg of selected) {
  const started = Date.now();
  console.log(`\n=== ${pkg} ===`);
  // With this file there, Stryker copies its old results for files that are no longer mutated into
  // the new report, even with --force.
  rmSync(join(root, pkg, "reports/mutation/stryker-incremental.json"), { force: true });
  const passed =
    run(["bunx", "turbo", "run", "build", `--filter={./${pkg}}^...`], root) &&
    run(
      ["node", STRYKER, "run", "--force", "--reporters", "clear-text,html,json"],
      join(root, pkg),
    ) &&
    (!hasDbPass(pkg) || (await runDbPass(pkg))) &&
    run(["bun", "run", "mutation:score", "check", pkg], root);
  results.push({ pkg, passed, minutes: (Date.now() - started) / 60_000 });
}

console.log("\n| Package | Result | Minutes |\n| --- | --- | ---: |");
for (const r of results) {
  console.log(`| ${r.pkg} | ${r.passed ? "pass" : "FAIL"} | ${r.minutes.toFixed(1)} |`);
}
if (results.some((r) => !r.passed)) {
  process.exit(1);
}
