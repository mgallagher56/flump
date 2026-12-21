import { ASK_ANSWER_MODEL, ASK_REVIEW_MODEL } from "../ask-cost";
import type { AskModelClient } from "../ask-model.client";
import { ASK_PROMPT_VERSION } from "../ask-prompts";
import { ASK_EVAL_PERSONAS } from "./personas";
import type { AskEvalPersona } from "./personas";
import {
  askEvalCells,
  askEvalGate,
  formatMicroUsd,
  renderAskEvalMarkdown,
  summariseAskEval,
} from "./report";
import {
  askEvalMaxCostMicroUsd,
  askEvalQuestionCount,
  askEvalRefusal,
  buildAskEvalCases,
  parseAskEvalArgs,
  runAskEval,
} from "./run";

/** Exit codes: the gate passed, the gate failed, or the eval refused to run. */
export const ASK_EVAL_EXIT = { pass: 0, gateFailed: 1, refused: 2 } as const;

export interface AskEvalDeps {
  env: Record<string, string | undefined>;
  /** The production model client for the key in `env`; called only once every check has passed. */
  client: () => AskModelClient | null;
  /** Writes the JSON report. */
  writeReport: (path: string, json: string) => void;
  /** The default report path for this run. */
  defaultOut: () => string;
  print: (line: string) => void;
  printError: (line: string) => void;
  now?: () => number;
  asOf?: Date;
  personas?: ReadonlyArray<AskEvalPersona>;
}

/**
 * The whole eval: read the flags, refuse in CI or without a key or `--confirm-spend` (printing
 * the most it could cost either way), then ask, report and gate. Returns the exit code.
 */
export async function askEvalMain(argv: ReadonlyArray<string>, deps: AskEvalDeps): Promise<number> {
  const parsed = parseAskEvalArgs(argv);
  if (!parsed.ok) {
    deps.printError(parsed.error);
    return ASK_EVAL_EXIT.refused;
  }
  const { options } = parsed;
  const asOf = deps.asOf ?? new Date();
  const cases = await buildAskEvalCases(deps.personas ?? ASK_EVAL_PERSONAS, asOf);
  const questions = askEvalQuestionCount(cases, options.runs);
  deps.print(
    `Ask eval: ${questions} questions (${cases.length} persona and question pairs, ${options.runs} runs). Estimated maximum cost ${formatMicroUsd(askEvalMaxCostMicroUsd(questions))}.`,
  );
  const refusal = askEvalRefusal(deps.env, options);
  if (refusal !== null) {
    deps.printError(refusal);
    return ASK_EVAL_EXIT.refused;
  }
  const client = deps.client();
  if (client === null) {
    deps.printError("Set ANTHROPIC_API_KEY to run the ask eval.");
    return ASK_EVAL_EXIT.refused;
  }

  const attempts = await runAskEval({ client, cases, runs: options.runs, now: deps.now });
  const gate = askEvalGate(attempts, options.thresholdPercent, options.minCountedPercent);
  const models = { answer: ASK_ANSWER_MODEL, review: ASK_REVIEW_MODEL };
  deps.print(
    renderAskEvalMarkdown({
      attempts,
      gate,
      promptVersion: ASK_PROMPT_VERSION,
      models,
      runs: options.runs,
      thresholdPercent: options.thresholdPercent,
      minCountedPercent: options.minCountedPercent,
    }),
  );
  const out = options.out ?? deps.defaultOut();
  deps.writeReport(
    out,
    `${JSON.stringify(
      {
        asOf: asOf.toISOString(),
        promptVersion: ASK_PROMPT_VERSION,
        models,
        runs: options.runs,
        thresholdPercent: options.thresholdPercent,
        minCountedPercent: options.minCountedPercent,
        gate,
        overall: summariseAskEval(attempts),
        cells: askEvalCells(attempts),
        attempts,
      },
      null,
      2,
    )}\n`,
  );
  deps.print(`JSON report: ${out}`);
  return gate.ok ? ASK_EVAL_EXIT.pass : ASK_EVAL_EXIT.gateFailed;
}
