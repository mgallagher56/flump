import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { EnvAskModelSource } from "../ask-model.client";
import { askEvalMain, ASK_EVAL_EXIT } from "./cli";

/**
 * On-demand eval of in-app AI questions: asks every question for every seeded persona through the
 * production model client, prompts and checks, prints a Markdown report and writes a JSON one
 * under `.ask-eval/` (gitignored). Costs money: needs ANTHROPIC_API_KEY and `--confirm-spend`,
 * and refuses to run in CI. Runbook: docs/runbooks/ask-eval.md.
 *
 *   ANTHROPIC_API_KEY=... bun run eval:ask -- --confirm-spend [--runs 3] [--threshold 90]
 */
const REPO_ROOT = join(__dirname, "../../../../../..");

async function main(): Promise<void> {
  let code: number;
  try {
    code = await askEvalMain(process.argv.slice(2), {
      env: process.env,
      client: () => new EnvAskModelSource(process.env).current(),
      writeReport: (path, json) => {
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, json);
      },
      defaultOut: () =>
        join(
          REPO_ROOT,
          ".ask-eval",
          `ask-eval-${new Date().toISOString().replaceAll(":", "-")}.json`,
        ),
      // oxlint-disable-next-line eslint/no-console -- CLI script: the report is its output.
      print: (line) => console.log(line),
      // oxlint-disable-next-line eslint/no-console -- CLI script: stderr is its error channel.
      printError: (line) => console.error(line),
    });
  } catch (error) {
    // The error's name only: an API error message can quote the request.
    const name = error instanceof Error ? error.name : "error";
    // oxlint-disable-next-line eslint/no-console -- CLI script: stderr is its error channel.
    console.error(`Ask eval failed (${name}).`);
    code = ASK_EVAL_EXIT.refused;
  }
  process.exit(code);
}

// Started on the next tick, not with top-level await: the backend builds to CommonJS (module
// nodenext, no "type": "module"), where top-level await is a type error (TS1378).
setImmediate(() => {
  void main();
});
