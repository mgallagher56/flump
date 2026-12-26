import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { commentChange, commentsIn, readsComments } from "./lib/new-comments";
import type { FileChange } from "./lib/new-comments";
import { repoRoot } from "./lib/scan";

const root = process.env.NEW_COMMENTS_ROOT ?? repoRoot;

const git = (...args: Array<string>) =>
  execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    stdio: ["ignore", "pipe", "ignore"],
  });

const read = (path: string) =>
  lstatSync(join(root, path), { throwIfNoEntry: false })?.isFile()
    ? readFileSync(join(root, path), "utf8")
    : "";

function mergeBase(): string | undefined {
  try {
    return git("merge-base", "HEAD", "origin/main").trim();
  } catch {
    return undefined;
  }
}

function changedSince(base: string): Array<FileChange> {
  const fields = git("diff", "-M", "--name-status", "-z", base).split("\0");
  const changes: Array<FileChange> = [];
  while (fields.length > 1) {
    const status = fields.shift() ?? "";
    const from = fields.shift() ?? "";
    const path = /^[RC]/.test(status) ? (fields.shift() ?? "") : from;
    if (readsComments(from) || readsComments(path)) {
      changes.push({
        path,
        oldPath: from,
        before: /^[AC]/.test(status) ? "" : git("show", `${base}:${from}`),
        after: status === "D" ? "" : read(path),
      });
    }
  }
  for (const path of git("ls-files", "-z", "--others", "--exclude-standard").split("\0")) {
    if (readsComments(path)) {
      changes.push({ path, before: "", after: read(path) });
    }
  }
  return changes;
}

const onOneLine = (text: string) => {
  const words = text.replaceAll(/\s+/g, " ");
  return words.length > 120 ? `${words.slice(0, 117)}...` : words;
};

const [mode, ...listed] = process.argv.slice(2);
if (mode === "--list") {
  for (const path of listed.filter(readsComments)) {
    for (const { line, text, kind } of commentsIn(path, read(path))) {
      if (kind === "refused") {
        console.log(`${path}:${line} ${onOneLine(text)}`);
      }
    }
  }
  process.exit(0);
}

const base = mergeBase();
if (base === undefined) {
  const message =
    "check-new-comments: origin/main is not here, so there is nothing to compare with";
  if (process.env.CI) {
    console.error(`${message}. The job needs fetch-depth: 0.`);
    process.exit(1);
  }
  console.log(`${message}. Skipped.`);
  process.exit(0);
}

const { added, rise } = commentChange(changedSince(base));
if (rise > 0) {
  for (const { path, line, text } of added) {
    console.error(`${path}:${line} ${onOneLine(text)}`);
  }
  console.error(
    [
      `FAIL: this branch has ${rise} more line(s) of comments than main (AGENTS.md section 22). Put the words where they can be checked:`,
      "  what the code does: a clearer name, or a smaller function with that name",
      "  a value's unit or format: its type or its name",
      "  why it must be this way: a test that fails without it",
      "  a decision: a file in docs/audit/plans/decisions/",
      "  what changed, or who asked: the commit message",
      "Allowed: instructions a tool reads, the law or GOV.UK page behind a figure, hand working in a test, and a one-line /** */ on something a shared package exports.",
    ].join("\n"),
  );
  process.exit(1);
}
console.log(
  rise < 0 ? `check-new-comments: OK, ${-rise} fewer line(s) than main` : "check-new-comments: OK",
);
