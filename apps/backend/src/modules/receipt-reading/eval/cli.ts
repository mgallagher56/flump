import type { ReceiptMimeType } from "@flump/api-contract";
import { anthropicApiKey } from "../../../config/ask.config";
import { RECEIPT_PROMPT_VERSION, receiptReadingOf } from "../receipt-read";
import { RECEIPT_MODELS, receiptReadMaxCostMicroUsd } from "../receipt-read.client";
import type { ReceiptModel, ReceiptReadClient } from "../receipt-read.client";
import { TRIAL_RECEIPTS } from "./__fixtures__/receipts";
import type { TrialReceipt } from "./__fixtures__/receipts";
import { formatUsd, markReading, NO_ANSWER, renderTrial, summariseModel } from "./report";
import type { TrialRead } from "./report";

/** Exit codes: a model passed the gate, none did, or the trial refused to run. */
export const TRIAL_EXIT = { pass: 0, gateFailed: 1, refused: 2 } as const;

/** The day the receipts are read on: after every one of them, so none is in the future. */
const TRIAL_TODAY = "2026-12-22";
const CONCURRENCY = 4;
const USAGE = "Usage: bun run eval:receipts -- --draw-only | --confirm-spend";

export interface TrialFile {
  bytes: Buffer;
  mimeType: ReceiptMimeType;
}

export interface TrialDeps {
  env: Record<string, string | undefined>;
  /** Draws every receipt to a file and gives them back by id. */
  draw: (receipts: ReadonlyArray<TrialReceipt>) => ReadonlyMap<string, TrialFile>;
  client: (apiKey: string) => ReceiptReadClient;
  writeReport: (json: string) => string;
  print: (line: string) => void;
  printError: (line: string) => void;
  now?: () => number;
}

const readOne = async (
  client: ReceiptReadClient,
  model: ReceiptModel,
  receipt: TrialReceipt,
  file: TrialFile,
  now: () => number,
): Promise<TrialRead> => {
  const started = now();
  const call = await client
    .read(model, { ...file, source: receipt.source }, () => Promise.resolve(true))
    // The error's name only: an API error message can quote the request.
    .catch((error: unknown) => ({
      outcome: `failed: ${error instanceof Error ? error.name : "error"}`,
      answer: null,
      costMicroUsd: 0,
    }));
  const read = receiptReadingOf(call.answer, receipt.source, TRIAL_TODAY);
  // A file that is no receipt fills in nothing, which is what its expected blanks check.
  const reading = read === "not_receipt" ? null : read;
  return {
    id: receipt.id,
    model,
    outcome: call.outcome,
    reading,
    results: call.outcome === "answered" ? markReading(receipt.expect, reading) : NO_ANSWER,
    costMicroUsd: call.costMicroUsd,
    latencyMs: Math.round(now() - started),
  };
};

/**
 * The accuracy trial: draws the made-up receipts, has each model read each one through the
 * production request and checks, marks the answers and gates. Returns the exit code.
 */
export const receiptTrialMain = async (
  argv: ReadonlyArray<string>,
  deps: TrialDeps,
): Promise<number> => {
  const flags = new Set(argv.filter((arg) => arg !== "--"));
  const unknown = [...flags].find((f) => f !== "--confirm-spend" && f !== "--draw-only");
  if (unknown !== undefined) {
    deps.printError(`Unknown flag ${unknown}. ${USAGE}`);
    return TRIAL_EXIT.refused;
  }
  if (flags.has("--draw-only")) {
    deps.print(`Drew ${deps.draw(TRIAL_RECEIPTS).size} receipts. No model was called.`);
    return TRIAL_EXIT.pass;
  }
  const most = RECEIPT_MODELS.reduce(
    (sum, model) => sum + receiptReadMaxCostMicroUsd(model) * TRIAL_RECEIPTS.length,
    0,
  );
  deps.print(
    `Receipt trial: ${TRIAL_RECEIPTS.length} made-up receipts, ${RECEIPT_MODELS.length} models. Estimated maximum cost ${formatUsd(most)}.`,
  );
  if (deps.env.CI || deps.env.GITHUB_ACTIONS) {
    deps.printError("The receipt trial spends money and never runs in CI.");
    return TRIAL_EXIT.refused;
  }
  const apiKey = anthropicApiKey(deps.env);
  if (!apiKey) {
    deps.printError("Set ANTHROPIC_API_KEY to run the receipt trial.");
    return TRIAL_EXIT.refused;
  }
  if (!flags.has("--confirm-spend")) {
    deps.printError(`The receipt trial costs money. Run it again with --confirm-spend. ${USAGE}`);
    return TRIAL_EXIT.refused;
  }

  const files = deps.draw(TRIAL_RECEIPTS);
  const client = deps.client(apiKey);
  const now = deps.now ?? (() => performance.now());
  const queue = RECEIPT_MODELS.flatMap((model) =>
    TRIAL_RECEIPTS.map((receipt) => ({ model, receipt })),
  );
  const reads: Array<TrialRead> = [];
  const worker = async (): Promise<void> => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const file = files.get(job.receipt.id);
      if (!file) {
        throw new Error(`Receipt ${job.receipt.id} was not drawn`);
      }
      // One at a time per worker, on purpose: the pool is the rate limit.
      reads.push(await readOne(client, job.model, job.receipt, file, now));
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  const summaries = RECEIPT_MODELS.map((model) => summariseModel(model, reads));
  deps.print(renderTrial(summaries, reads, TRIAL_RECEIPTS));
  const path = deps.writeReport(
    `${JSON.stringify({ promptVersion: RECEIPT_PROMPT_VERSION, summaries, reads }, null, 2)}\n`,
  );
  deps.print(`JSON report: ${path}`);
  return summaries.some((s) => s.ok) ? TRIAL_EXIT.pass : TRIAL_EXIT.gateFailed;
};
