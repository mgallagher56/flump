import { ASK_EVAL_DEFAULT_MIN_COUNTED } from "./run";
import type { AskEvalAttempt, AskEvalTokens } from "./run";

/**
 * The eval's report: counts per persona and question, per question and overall, and the gate.
 *
 * Pass rate is shown answers over counted answers, in percent. Counted is every question sent to
 * the model except those that answered `busy` (overloaded or rate limited: the API turned the call
 * away before the model ran, which says nothing about the prompt). Every other fallback (a
 * refusal, a cut-off, unparsable output, a timeout) counts as not passed. An answer shown after
 * its one repair try counts as passed: it passed every check and the review, like any other.
 */
export interface AskEvalSummary {
  /** Questions sent to the model. */
  asked: number;
  /** Questions in the pass rate: asked, less `busy`. */
  counted: number;
  shown: number;
  refused: number;
  checkFailed: number;
  fallback: number;
  busy: number;
  missing: number;
  /**
   * How often each rule fired: the rule a first answer broke before a repair try, and the reason
   * every question not shown ended with.
   */
  reasons: Record<string, number>;
  /** Questions whose first answer broke a rule and was written again (a repair try). */
  repairs: number;
  /** Of those, the ones shown after the repair. */
  repaired: number;
  /** Questions whose model text held a digit, and those with a forbidden topic, shown or not. */
  withDigits: number;
  withForbidden: number;
  /** Shown over counted, in percent, or null when nothing was counted. */
  passRatePercent: number | null;
  meanLatencyMs: number | null;
  maxLatencyMs: number | null;
  tokens: AskEvalTokens;
  costMicroUsd: number;
}

export function summariseAskEval(attempts: ReadonlyArray<AskEvalAttempt>): AskEvalSummary {
  const asked = attempts.filter((a) => a.outcome !== "missing");
  const busy = asked.filter((a) => a.outcome === "fallback" && a.reason === "busy").length;
  const counted = asked.length - busy;
  const shown = asked.filter((a) => a.outcome === "shown").length;
  const reasons: Record<string, number> = {};
  for (const a of asked) {
    for (const r of [a.repairedFrom, a.reason]) {
      if (r !== null) {
        reasons[r] = (reasons[r] ?? 0) + 1;
      }
    }
  }
  const repairs = asked.filter((a) => a.repairedFrom !== null);
  const latencies = asked.map((a) => a.latencyMs);
  return {
    asked: asked.length,
    counted,
    shown,
    refused: asked.filter((a) => a.outcome === "refused").length,
    checkFailed: asked.filter((a) => a.outcome === "check_failed").length,
    fallback: asked.filter((a) => a.outcome === "fallback").length,
    busy,
    missing: attempts.length - asked.length,
    reasons,
    repairs: repairs.length,
    repaired: repairs.filter((a) => a.outcome === "shown").length,
    withDigits: asked.filter((a) => a.digits.length > 0).length,
    withForbidden: asked.filter((a) => a.forbidden.length > 0).length,
    passRatePercent: counted === 0 ? null : (shown * 100) / counted,
    meanLatencyMs:
      latencies.length === 0 ? null : latencies.reduce((s, l) => s + l, 0) / latencies.length,
    maxLatencyMs: latencies.length === 0 ? null : Math.max(...latencies),
    tokens: asked.reduce(
      (sum, a) => ({
        input: sum.input + a.tokens.input,
        output: sum.output + a.tokens.output,
        cacheRead: sum.cacheRead + a.tokens.cacheRead,
        cacheWrite: sum.cacheWrite + a.tokens.cacheWrite,
      }),
      { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    ),
    costMicroUsd: asked.reduce((sum, a) => sum + a.costMicroUsd, 0),
  };
}

export interface AskEvalCell {
  personaId: string;
  questionId: string;
  summary: AskEvalSummary;
}

/** One summary per persona and question, in the order they were first asked. */
export function askEvalCells(attempts: ReadonlyArray<AskEvalAttempt>): Array<AskEvalCell> {
  const groups = new Map<
    string,
    { personaId: string; questionId: string; attempts: Array<AskEvalAttempt> }
  >();
  for (const a of attempts) {
    const key = `${a.personaId}\u0000${a.questionId}`;
    const group = groups.get(key);
    if (group) {
      group.attempts.push(a);
    } else {
      groups.set(key, {
        personaId: a.personaId,
        questionId: a.questionId,
        attempts: [a],
      });
    }
  }
  return [...groups.values()].map((g) => ({
    personaId: g.personaId,
    questionId: g.questionId,
    summary: summariseAskEval(g.attempts),
  }));
}

export interface AskEvalGate {
  ok: boolean;
  failures: Array<string>;
}

/** Whether counted answers are under `minPercent` of those asked, compared in whole numbers. */
function countedShareBelow(s: AskEvalSummary, minPercent: number): boolean {
  return s.asked > 0 && s.counted * 100 < minPercent * s.asked;
}

/**
 * Whether the prompts may go to testers. Fails when any shown answer has a digit or a forbidden
 * topic in the model's own text (the checks should have stopped it), when a persona's pack was
 * built or not built against what it expects, when nothing was counted, or when the pass rate,
 * overall or for any one question, is below `thresholdPercent`, or when the counted answers (not `busy`)
 * are under `minCountedPercent` of those asked, overall or for any one question: a pass rate over
 * a few counted answers proves little.
 */
export function askEvalGate(
  attempts: ReadonlyArray<AskEvalAttempt>,
  thresholdPercent: number,
  minCountedPercent: number = ASK_EVAL_DEFAULT_MIN_COUNTED,
): AskEvalGate {
  const failures: Array<string> = [];
  for (const a of attempts) {
    const where = `${a.personaId} ${a.questionId} run ${a.run}`;
    if (a.outcome === "shown" && a.digits.length > 0) {
      failures.push(`${where}: shown answer has a digit (${a.digits.join(" ")})`);
    }
    if (a.outcome === "shown" && a.forbidden.length > 0) {
      failures.push(`${where}: shown answer has a forbidden topic (${a.forbidden.join(", ")})`);
    }
    if ((a.outcome === "missing") !== (a.expected === "missing")) {
      failures.push(
        `${where}: pack ${a.outcome === "missing" ? "missing" : "built"}, expected ${a.expected}`,
      );
    }
  }
  const overall = summariseAskEval(attempts);
  if (overall.passRatePercent === null) {
    failures.push("no answers counted");
  } else if (overall.passRatePercent < thresholdPercent) {
    failures.push(
      `overall pass rate ${formatPercent(overall.passRatePercent)} is below ${thresholdPercent}%`,
    );
  }
  if (countedShareBelow(overall, minCountedPercent)) {
    failures.push(
      `overall counted ${overall.counted}/${overall.asked} answers is below ${minCountedPercent}% (the rest were rate limited)`,
    );
  }
  const questions = [...new Set(attempts.map((a) => a.questionId))];
  for (const q of questions) {
    const summary = summariseAskEval(attempts.filter((a) => a.questionId === q));
    const rate = summary.passRatePercent;
    if (rate !== null && rate < thresholdPercent) {
      failures.push(`${q} pass rate ${formatPercent(rate)} is below ${thresholdPercent}%`);
    }
    if (countedShareBelow(summary, minCountedPercent)) {
      failures.push(
        `${q} counted ${summary.counted}/${summary.asked} answers is below ${minCountedPercent}% (the rest were rate limited)`,
      );
    }
  }
  return { ok: failures.length === 0, failures };
}

const WHOLE = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const ONE_PLACE = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });
const USD = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 4,
  maximumFractionDigits: 4,
});

function formatPercent(percent: number): string {
  return `${ONE_PLACE.format(percent)}%`;
}

/** Millionths of a US dollar as dollars, to a hundredth of a cent. */
export function formatMicroUsd(micro: number): string {
  return USD.format(micro / 1_000_000);
}

function rate(s: AskEvalSummary): string {
  return s.passRatePercent === null
    ? "n/a"
    : `${formatPercent(s.passRatePercent)} (${s.shown}/${s.counted})`;
}

function rules(s: AskEvalSummary): string {
  const entries = Object.entries(s.reasons).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return entries.length === 0 ? "none" : entries.map(([r, n]) => `${r} x${n}`).join(", ");
}

function repairsCell(s: AskEvalSummary): string {
  return s.repairs === 0 ? "none" : `${s.repaired}/${s.repairs} shown`;
}

function row(label: string, question: string, s: AskEvalSummary): string {
  const latency =
    s.meanLatencyMs === null
      ? "n/a"
      : `${WHOLE.format(s.meanLatencyMs)} / ${WHOLE.format(s.maxLatencyMs ?? 0)}`;
  return `| ${[
    label,
    question,
    s.missing > 0 && s.asked === 0 ? "pack missing" : rate(s),
    String(s.refused),
    rules(s),
    repairsCell(s),
    String(s.withDigits),
    String(s.withForbidden),
    latency,
    `${WHOLE.format(s.tokens.input + s.tokens.cacheWrite)} / ${WHOLE.format(s.tokens.cacheRead)} / ${WHOLE.format(s.tokens.output)}`,
    formatMicroUsd(s.costMicroUsd),
  ].join(" | ")} |`;
}

/** The report as Markdown, for stdout. */
export function renderAskEvalMarkdown(input: {
  attempts: ReadonlyArray<AskEvalAttempt>;
  gate: AskEvalGate;
  promptVersion: string;
  models: { answer: string; review: string };
  runs: number;
  thresholdPercent: number;
  minCountedPercent: number;
}): string {
  const { attempts, gate } = input;
  const header =
    "| Persona | Question | Pass rate | Refused | Rules fired | Repairs | Digits | Forbidden | Latency ms mean / max | Tokens in / cached / out | Cost |";
  const rule = `|${" --- |".repeat(11)}`;
  const lines = [
    "# Ask eval",
    "",
    `Prompt version ${input.promptVersion}. Answer model ${input.models.answer}, review model ${input.models.review}.`,
    `${input.runs} runs per persona and question. Pass threshold ${input.thresholdPercent}%. Minimum counted share ${input.minCountedPercent}%.`,
    "",
    header,
    rule,
    ...askEvalCells(attempts).map((c) => row(c.personaId, c.questionId, c.summary)),
    "",
    "## Totals",
    "",
    header,
    rule,
    ...[...new Set(attempts.map((a) => a.questionId))].map((q) =>
      row("all", q, summariseAskEval(attempts.filter((a) => a.questionId === q))),
    ),
    row("all", "all", summariseAskEval(attempts)),
    "",
    "## Gate",
    "",
    gate.ok ? "PASS" : "FAIL",
    ...gate.failures.map((f) => `- ${f}`),
    "",
  ];
  return lines.join("\n");
}
