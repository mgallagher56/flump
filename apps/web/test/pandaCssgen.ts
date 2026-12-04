import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const WEB_ROOT = path.resolve(import.meta.dirname, "..");
const CACHE = path.join(WEB_ROOT, "node_modules/.cache/flump-css-test");

/**
 * The CSS Panda generates for one styles file (path relative to apps/web), with whitespace
 * collapsed to single spaces. Runs `panda cssgen` as a child process without blocking, so a test
 * file can start it in `beforeAll` and await it in the one test that reads it: the other tests in
 * the file run while it generates, and no test waits on a blocking `execFileSync` (follow-up to
 * the W2 cards, where the synchronous run counted against the 5 second test timeout).
 */
export async function pandaCss(include: string): Promise<string> {
  await mkdir(CACHE, { recursive: true });
  const dir = await mkdtemp(path.join(CACHE, "run-"));
  const outFile = path.join(dir, "out.css");
  try {
    await run(
      path.join(WEB_ROOT, "node_modules/.bin/panda"),
      ["cssgen", "--minimal", `--include=${include}`, `--outfile=${outFile}`],
      { cwd: WEB_ROOT },
    );
    return (await readFile(outFile, "utf8")).replaceAll(/\s+/g, " ");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
