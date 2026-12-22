import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AnthropicReceiptReadClient } from "../receipt-read.client";
import type { TrialReceipt } from "./__fixtures__/receipts";
import { receiptTrialMain, TRIAL_EXIT } from "./cli";
import type { TrialFile } from "./cli";
import { receiptHtml } from "./draw";

/**
 * The accuracy trial of reading receipts with AI, on made-up receipts only. Costs money: needs
 * ANTHROPIC_API_KEY and `--confirm-spend`, and refuses to run in CI. `--draw-only` draws the
 * receipts and stops. Runbook: docs/runbooks/receipt-eval.md.
 */
const REPO_ROOT = join(__dirname, "../../../../../..");
const OUT = join(REPO_ROOT, ".receipt-eval");
const RECEIPTS = join(OUT, "receipts");

const draw = (receipts: ReadonlyArray<TrialReceipt>): ReadonlyMap<string, TrialFile> => {
  rmSync(RECEIPTS, { recursive: true, force: true });
  mkdirSync(RECEIPTS, { recursive: true });
  for (const receipt of receipts) {
    writeFileSync(join(RECEIPTS, `${receipt.id}.html`), receiptHtml(receipt));
  }
  execFileSync("bun", ["run", "--cwd", join(REPO_ROOT, "apps/e2e"), "draw:receipts", RECEIPTS], {
    stdio: "inherit",
  });
  return new Map(
    receipts.map(({ id, pdf }) => {
      const path = join(RECEIPTS, `${id}.${pdf ? "pdf" : "jpg"}`);
      if (!existsSync(path)) {
        throw new Error(`Receipt ${id} was not drawn`);
      }
      return [
        id,
        { bytes: readFileSync(path), mimeType: pdf ? "application/pdf" : "image/jpeg" },
      ] as const;
    }),
  );
};

async function main(): Promise<void> {
  let code: number;
  try {
    code = await receiptTrialMain(process.argv.slice(2), {
      env: process.env,
      draw,
      client: (apiKey) => new AnthropicReceiptReadClient(apiKey),
      writeReport: (json) => {
        const path = join(OUT, `trial-${new Date().toISOString().replaceAll(":", "-")}.json`);
        writeFileSync(path, json);
        return path;
      },
      // oxlint-disable-next-line eslint/no-console -- CLI script: the report is its output.
      print: (line) => console.log(line),
      // oxlint-disable-next-line eslint/no-console -- CLI script: stderr is its error channel.
      printError: (line) => console.error(line),
    });
  } catch (error) {
    // The error's name only: an API error message can quote the request.
    const name = error instanceof Error ? error.name : "error";
    // oxlint-disable-next-line eslint/no-console -- CLI script: stderr is its error channel.
    console.error(`Receipt trial failed (${name}).`);
    code = TRIAL_EXIT.refused;
  }
  process.exit(code);
}

// On the next tick, not top-level await: the backend builds to CommonJS (TS1378).
setImmediate(() => {
  void main();
});
