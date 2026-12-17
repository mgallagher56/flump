/**
 * Fails a pull request that adds a database migration with the same timestamp as one an
 * already-open pull request adds (scripts/lib/migration-clash.ts holds the rule).
 *
 *   In CI:   bun scripts/check-migration-clash.ts --event "$GITHUB_EVENT_PATH"
 *   Locally: GITHUB_TOKEN=$(gh auth token) GITHUB_REPOSITORY=owner/repo \
 *            bun scripts/check-migration-clash.ts --pr <number>
 *
 * It reads the changed paths from the GitHub API only; no PR text reaches a shell.
 */
import { readFileSync } from "node:fs";
import { MIGRATIONS_DIR, findClashes } from "./lib/migration-clash";

const token = process.env.GITHUB_TOKEN;
const repo = process.env.GITHUB_REPOSITORY;
if (!token || !repo) {
  console.error("GITHUB_TOKEN and GITHUB_REPOSITORY are required.");
  process.exit(2);
}

interface Item {
  filename?: unknown;
  status?: unknown;
  number?: unknown;
  pull_request?: unknown;
}

function isRecord(value: unknown): value is Item {
  return typeof value === "object" && value !== null;
}

async function apiList(path: string): Promise<Array<Item>> {
  const response = await fetch(`https://api.github.com/repos/${repo}/${path}`, {
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" },
  });
  if (!response.ok) {
    throw new Error(`GitHub ${path} answered ${response.status}`);
  }
  const body: unknown = await response.json();
  if (!Array.isArray(body)) {
    throw new Error(`GitHub ${path} answered something other than a list`);
  }
  return body.filter(isRecord);
}

/** Added or renamed-to paths under the migrations directory (a PR's own new migrations). */
async function addedMigrationPaths(number: number): Promise<Array<string>> {
  const paths: Array<string> = [];
  for (let page = 1; ; page++) {
    const files = await apiList(`pulls/${number}/files?per_page=100&page=${page}`);
    for (const file of files) {
      const { filename, status } = file;
      if (
        typeof filename === "string" &&
        filename.startsWith(MIGRATIONS_DIR) &&
        (status === "added" || status === "renamed")
      ) {
        paths.push(filename);
      }
    }
    if (files.length < 100) {
      return paths;
    }
  }
}

function ownNumber(): number {
  if (process.argv[2] === "--pr") {
    const number = Number(process.argv[3]);
    if (Number.isInteger(number) && number > 0) {
      return number;
    }
  }
  if (process.argv[2] === "--event" && process.argv[3]) {
    const event: unknown = JSON.parse(readFileSync(process.argv[3], "utf8"));
    const pr = isRecord(event) ? event.pull_request : undefined;
    const number = isRecord(pr) ? pr.number : undefined;
    if (typeof number === "number") {
      return number;
    }
  }
  console.error("Run with --event <file> (a pull_request event) or --pr <number>.");
  process.exit(2);
}

const own = ownNumber();
const ownPaths = await addedMigrationPaths(own);
if (ownPaths.length === 0) {
  console.log("This PR adds no migration, so nothing can clash.");
  process.exit(0);
}
const openPrs: Array<Item> = [];
for (let page = 1; ; page++) {
  const batch = await apiList(`pulls?state=open&per_page=100&page=${page}`);
  openPrs.push(...batch);
  if (batch.length < 100) {
    break;
  }
}
const openNumbers: Array<number> = [];
for (const pr of openPrs) {
  if (typeof pr.number === "number" && pr.number !== own) {
    openNumbers.push(pr.number);
  }
}
const others = await Promise.all(
  openNumbers.map(async (number) => ({ number, paths: await addedMigrationPaths(number) })),
);
const errors = findClashes(ownPaths, others);
if (errors.length) {
  console.error(
    `Migration timestamp clash with an open PR:\n${errors.map((e) => `- ${e}`).join("\n")}`,
  );
  console.error("Two migrations with one timestamp break main's checks once both merge.");
  process.exit(1);
}
console.log(
  `No open PR adds a migration with the same timestamp as ${ownPaths.length} in this PR.`,
);
