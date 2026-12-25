import { execFileSync } from "node:child_process";
import { repoRoot } from "./scan";

/**
 * A ratchet baseline may only shrink. Compares a baseline with its copy where this branch left main
 * and lists every file whose allowance is new or higher here. Not with main's newest commit: a
 * baseline another pull request has lowered since would read as raised here. CI's lint job checks out
 * full history, so that commit is present; without it (a shallow clone) the comparison is skipped and
 * says so.
 *
 * A file moved since main keeps its allowance (owner, 22 December 2026: "make the check follow
 * moves"): git's rename detection maps the old path to the new one, so moving a file with a
 * baselined finding is not a raise. The allowance still counts and can still only shrink.
 */
export function baselineRaises(
  baselineRelPath: string,
  baseline: Record<string, number>,
  cwd = repoRoot,
): { raises: Array<string>; skipped?: string } {
  const git = (...args: Array<string>) =>
    execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  let base: string;
  let onMain: Record<string, number>;
  try {
    base = git("merge-base", "origin/main", "HEAD").trim();
    onMain = JSON.parse(git("show", `${base}:${baselineRelPath}`));
  } catch {
    return {
      raises: [],
      skipped: `${baselineRelPath} is not on main where this branch left it, or main is not here`,
    };
  }
  return { raises: compareBaselines(onMain, baseline, renamesSince(cwd, base)) };
}

/**
 * Each file moved between `base` and the working tree in `cwd`, new path to old path, as
 * `git diff -M` sees it. Exported for the tests.
 */
export function renamesSince(cwd: string, base: string): Record<string, string> {
  try {
    const out = execFileSync("git", ["diff", "-M", "--name-status", base], {
      cwd,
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
  // A moved file takes its old path's allowance, once, in place of anything main lists for the new
  // path (a stale entry there must not add to it). If the old path still has an entry here, the
  // allowance stays there and the new path is judged as any other.
  const allowed = (file: string): number => {
    const from = renames[file];
    return from !== undefined && baseline[from] === undefined
      ? (onMain[from] ?? 0)
      : (onMain[file] ?? 0);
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
