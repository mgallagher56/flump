/**
 * Checks a pull request's description (scripts/lib/pr-body.ts) and title (scripts/lib/pr-title.ts).
 *
 *   In CI:   bun scripts/check-pr-body.ts --event "$GITHUB_EVENT_PATH"   reads the pull_request event
 *   Locally: gh pr view <n> --json title,body,author,headRefName | bun scripts/check-pr-body.ts -
 *
 * It also reads the diff from main, for suppressions the "Guard changes" line leaves out
 * (scripts/lib/suppressions.ts). In CI a diff that cannot be read fails the check; locally the
 * check says so and goes on, and it covers the branch you are on. `--diff <file>` reads a saved
 * `git diff --unified=0` instead.
 *
 * The body is read from a file or stdin, never from the command line or a workflow expression, so
 * no description text reaches a shell.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import releaseConfig from "../release-please-config.json";
import { checkPrBody } from "./lib/pr-body";
import type { PrBodyInput } from "./lib/pr-body";
import { checkPrTitle } from "./lib/pr-title";
import { repoRoot, trackedFiles } from "./lib/scan";
import { addedSuppressions, LINT_CONFIG, weakenedLintRules } from "./lib/suppressions";
import type { Suppression } from "./lib/suppressions";

function readInput(): PrBodyInput {
  if (process.argv[2] === "-") {
    const view = JSON.parse(readFileSync(0, "utf8")) as {
      title?: string;
      body?: string;
      author?: { login?: string } | string;
      headRefName?: string;
    };
    const author = typeof view.author === "string" ? view.author : view.author?.login;
    return { title: view.title ?? "", body: view.body ?? "", author, headRef: view.headRefName };
  }
  const eventPath = process.argv[2] === "--event" ? process.argv[3] : undefined;
  if (!eventPath) {
    console.error(
      "No input. Run: gh pr view <n> --json title,body,author,headRefName | bun scripts/check-pr-body.ts -",
    );
    process.exit(2);
  }
  const event = JSON.parse(readFileSync(eventPath, "utf8")) as {
    pull_request?: {
      title?: string;
      body?: string | null;
      user?: { login?: string };
      head?: { ref?: string };
    };
  };
  const pr = event.pull_request;
  if (!pr) {
    console.error(`${eventPath} holds no pull_request event.`);
    process.exit(2);
  }
  return {
    title: pr.title ?? "",
    body: pr.body ?? "",
    author: pr.user?.login,
    headRef: pr.head?.ref,
  };
}

function git(...args: Array<string>): string {
  return execFileSync("git", ["-c", "core.quotePath=false", ...args], {
    cwd: repoRoot,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

/** What the diff saved with `--diff` adds, else what the branch adds since it left main. */
function addedByThisPr(): Array<Suppression> {
  const saved = process.argv.indexOf("--diff");
  const path = saved === -1 ? undefined : process.argv[saved + 1];
  if (path) {
    return addedSuppressions(readFileSync(path, "utf8"));
  }
  const base = git("merge-base", "origin/main", "HEAD").trim();
  const diff = git("diff", "--no-ext-diff", "--no-color", "--unified=0", base, "HEAD");
  const lintConfig = (commit: string) => git("show", `${commit}:${LINT_CONFIG}`);
  const files = trackedFiles().filter((file) => /\.[cm]?[jt]sx?$/.test(file));
  return [
    ...addedSuppressions(diff),
    ...weakenedLintRules(lintConfig(base), lintConfig("HEAD"), files),
  ];
}

function readSuppressions(): Array<Suppression> {
  try {
    return addedByThisPr();
  } catch (error) {
    if (process.argv[2] === "--event") {
      console.error("The diff from origin/main could not be read, so suppressions are unchecked.");
      console.error(error instanceof Error ? error.message : error);
      process.exit(2);
    }
    console.log("Suppressions not checked: no origin/main to compare with here.");
    return [];
  }
}

const input = readInput();
const releaseTypes = releaseConfig["changelog-sections"].map((section) => section.type);
const errors = [
  ...checkPrTitle(input, releaseTypes),
  ...checkPrBody({ ...input, suppressions: readSuppressions() }),
];
if (errors.length) {
  console.error(`PR description check failed:\n${errors.map((e) => `- ${e}`).join("\n")}`);
  console.error(
    "Edit the title (gh pr edit <n> --title) or the description (--body-file <file>); this check re-runs on edit.",
  );
  process.exit(1);
}
console.log("PR description check passed.");
