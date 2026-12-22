import { execFileSync } from "node:child_process";
import { repoRoot } from "./scan";

/**
 * A ratchet baseline may only shrink. Compares a baseline with its copy on origin/main and lists
 * every file whose allowance is new or higher there. CI's lint job checks out full history, so
 * origin/main is present; without it (a shallow clone) the comparison is skipped and says so.
 *
 * A file moved since main keeps its allowance (owner, 22 December 2026: "make the check follow
 * moves"): git's rename detection maps the old path to the new one, so moving a file with a
 * baselined finding is not a raise. The allowance still counts and can still only shrink.
 */
export function baselineRaises(
  baselineRelPath: string,
  baseline: Record<string, number>,
): { raises: Array<string>; skipped?: string } {
  let onMain: Record<string, number>;
  try {
    onMain = JSON.parse(
      execFileSync("git", ["show", `origin/main:${baselineRelPath}`], {
        cwd: repoRoot,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }),
    );
  } catch {
    return { raises: [], skipped: `${baselineRelPath} is not on origin/main here` };
  }
  return { raises: compareBaselines(onMain, baseline, renamesSinceMain()) };
}

/** Each file moved since origin/main, new path to old path, as `git diff -M` sees it. */
function renamesSinceMain(): Record<string, string> {
  try {
    const out = execFileSync("git", ["diff", "-M", "--name-status", "origin/main"], {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return parseRenames(out);
  } catch {
    return {};
  }
}

/** Reads `git diff --name-status` output: `R<score>\t<old>\t<new>` lines become new to old. */
export function parseRenames(nameStatus: string): Record<string, string> {
  const renames: Record<string, string> = {};
  for (const line of nameStatus.split("\n")) {
    const [status, from, to] = line.split("\t");
    if (status?.startsWith("R") && from && to) {
      renames[to] = from;
    }
  }
  return renames;
}

export function compareBaselines(
  onMain: Record<string, number>,
  baseline: Record<string, number>,
  renames: Readonly<Record<string, string>> = {},
): Array<string> {
  // A moved file's old allowance follows it, once: if the old path still has an entry here, the
  // allowance stays there and the new path gets none.
  const allowed = (file: string): number => {
    const from = renames[file];
    const carried = from !== undefined && baseline[from] === undefined ? (onMain[from] ?? 0) : 0;
    return (onMain[file] ?? 0) + carried;
  };
  return Object.entries(baseline)
    .filter(([file, n]) => n > allowed(file))
    .map(([file, n]) => {
      const from = renames[file];
      const moved =
        from !== undefined && baseline[from] === undefined ? ` (moved from ${from})` : "";
      return `${file}: ${allowed(file)} on main${moved}, ${n} here`;
    });
}
