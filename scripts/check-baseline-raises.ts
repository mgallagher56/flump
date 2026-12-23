/**
 * No ratchet baseline may rise above main's (AGENTS.md sections 5 and 15): the checks that read
 * the baselines pass once a number is raised, so this one compares each file with the commit the
 * branch left main at. A raise that has been signed off is recorded in the commit that makes it:
 *
 *   Baseline-raise: scripts/web-weight-baseline.json (signed by coordinator): <why>
 *
 * The baselines and their shapes are in scripts/lib/baseline-raises.ts.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BASELINES, raisedLimits, signedRaises } from "./lib/baseline-raises";
import { renamesSince } from "./lib/baseline-vs-main";
import { repoRoot } from "./lib/scan";

function git(...args: Array<string>): string | undefined {
  try {
    return execFileSync("git", args, {
      cwd: repoRoot,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return undefined;
  }
}

const base = git("merge-base", "origin/main", "HEAD")?.trim();
if (!base) {
  const why = "no merge base with origin/main here (a shallow clone?)";
  if (process.env.CI) {
    console.error(`check-baseline-raises: ${why}, so the baselines cannot be compared`);
    process.exit(2);
  }
  console.log(`check-baseline-raises: skipped, ${why}`);
  process.exit(0);
}

const renames = renamesSince(repoRoot, base);
const signed = signedRaises(git("log", "--format=%B", `${base}..HEAD`) ?? "");
let failed = false;
for (const spec of BASELINES) {
  const onMain = git("show", `${base}:${spec.path}`);
  if (onMain === undefined) {
    console.log(`${spec.path} is not on main yet, so there is nothing to compare`);
    continue;
  }
  const here = readFileSync(join(repoRoot, spec.path), "utf8");
  const raises = raisedLimits(spec, onMain, here, renames);
  if (!raises.length) {
    continue;
  }
  const signature = signed.find((s) => s.path === spec.path);
  if (signature) {
    console.log(
      `${spec.path}: ${raises.length} raise(s) signed by ${signature.signer}: ${signature.reason}`,
    );
    // One line signs the whole file, so each raise is printed for the reviewer to match with it.
    for (const raise of raises) {
      console.log(`  ${raise}`);
    }
    continue;
  }
  failed = true;
  for (const raise of raises) {
    console.error(`FAIL ${spec.path} raises ${raise}`);
  }
}
if (failed) {
  console.error(
    'Baselines may only shrink: fix the new finding instead. If the coordinator or owner has signed the raise (AGENTS.md section 15), add this line to the commit message and list it under "Guard changes": Baseline-raise: <file> (signed by <who>): <why>',
  );
  process.exit(1);
}
console.log(`check-baseline-raises: OK (${BASELINES.length} baselines, none raised unsigned)`);
