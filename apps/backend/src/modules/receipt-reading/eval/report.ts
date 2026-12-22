import type { ReceiptReading } from "@flump/api-contract";
import type { ReceiptModel } from "../receipt-read.client";
import type { TrialReceipt } from "./__fixtures__/receipts";

const TRIAL_FIELDS = ["amount", "date", "merchant", "category"] as const;
export type TrialField = (typeof TRIAL_FIELDS)[number];
/** `wrong` is a filled-in value that is not the right one; `blank` missed one that was there. */
export type FieldResult = "right" | "blank" | "wrong";

export interface TrialRead {
  id: string;
  model: ReceiptModel;
  /** How the call ended, or `failed` when it threw. */
  outcome: string;
  reading: ReceiptReading | null;
  results: Readonly<Record<TrialField, FieldResult>>;
  costMicroUsd: number;
  latencyMs: number;
}

/**
 * The gate per field, in percent of reads. A wrong amount or date is what a person may save
 * without noticing, so it is held tightest; a blank only costs them some typing.
 */
const TRIAL_GATE: Readonly<Record<TrialField, { minRight: number; maxWrong: number }>> = {
  amount: { minRight: 95, maxWrong: 2.5 },
  date: { minRight: 90, maxWrong: 2.5 },
  merchant: { minRight: 85, maxWrong: 10 },
  category: { minRight: 80, maxWrong: 15 },
};

const plain = (name: string): string =>
  name
    .toLowerCase()
    .replaceAll("&", "and")
    .replaceAll(/\b(ltd|limited|llp|plc)\b/g, "")
    .replaceAll(/[^\p{L}\p{N}]/gu, "");

const mark = <T>(got: T | null, wanted: boolean, matches: (got: T) => boolean): FieldResult => {
  if (got === null) {
    return wanted ? "blank" : "right";
  }
  return wanted && matches(got) ? "right" : "wrong";
};

/** A call that gave no answer read nothing, so no field counts as right, not even a blank one. */
export const NO_ANSWER: Readonly<Record<TrialField, FieldResult>> = {
  amount: "blank",
  date: "blank",
  merchant: "blank",
  category: "blank",
};

/** Marks an answer field by field. No reading at all is every field left blank. */
export const markReading = (
  expect: TrialReceipt["expect"],
  reading: ReceiptReading | null,
): Record<TrialField, FieldResult> => {
  return {
    amount: mark(reading?.amount ?? null, expect.amount !== null, (a) => a === expect.amount),
    date: mark(reading?.date ?? null, expect.date !== null, (d) => d === expect.date),
    merchant: mark(
      reading?.merchant ?? null,
      expect.merchant !== null,
      (m) => plain(m) === plain(expect.merchant ?? ""),
    ),
    category: mark(reading?.category ?? null, expect.categories.length > 0, (c) =>
      expect.categories.includes(c),
    ),
  };
};

const percent = (part: number, whole: number): number =>
  whole === 0 ? 0 : Math.round((part / whole) * 1000) / 10;

export interface ModelSummary {
  model: ReceiptModel;
  reads: number;
  fields: Record<TrialField, { right: number; blank: number; wrong: number; ok: boolean }>;
  failedCalls: number;
  meanCostMicroUsd: number;
  medianLatencyMs: number;
  ok: boolean;
}

const summariseField = (reads: ReadonlyArray<TrialRead>, field: TrialField) => {
  const share = (result: FieldResult) =>
    percent(reads.filter((r) => r.results[field] === result).length, reads.length);
  const right = share("right");
  const wrong = share("wrong");
  const { minRight, maxWrong } = TRIAL_GATE[field];
  return { right, blank: share("blank"), wrong, ok: right >= minRight && wrong <= maxWrong };
};

/** One model's reads as shares per field, and whether it passed every field's gate. */
export const summariseModel = (
  model: ReceiptModel,
  all: ReadonlyArray<TrialRead>,
): ModelSummary => {
  const reads = all.filter((r) => r.model === model);
  const fields = {
    amount: summariseField(reads, "amount"),
    date: summariseField(reads, "date"),
    merchant: summariseField(reads, "merchant"),
    category: summariseField(reads, "category"),
  };
  const answered = reads.filter((r) => r.outcome === "answered");
  const latencies = reads.map((r) => r.latencyMs);
  latencies.sort((a, b) => a - b);
  return {
    model,
    reads: reads.length,
    fields,
    failedCalls: reads.length - answered.length,
    meanCostMicroUsd: Math.round(
      answered.reduce((sum, r) => sum + r.costMicroUsd, 0) / Math.max(answered.length, 1),
    ),
    medianLatencyMs: latencies[Math.floor(latencies.length / 2)] ?? 0,
    ok: reads.length > 0 && TRIAL_FIELDS.every((f) => fields[f].ok),
  };
};

export const formatUsd = (microUsd: number): string => `US$${(microUsd / 1_000_000).toFixed(4)}`;

/** The report a person reads: one row per model and field, then every field that was not right. */
export const renderTrial = (
  summaries: ReadonlyArray<ModelSummary>,
  reads: ReadonlyArray<TrialRead>,
  receipts: ReadonlyArray<TrialReceipt>,
): string => {
  const expected = new Map(receipts.map((r) => [r.id, r.expect]));
  const rows = summaries.flatMap((s) =>
    TRIAL_FIELDS.map((f) => {
      const { right, blank, wrong, ok } = s.fields[f];
      return `| ${s.model} | ${f} | ${right}% | ${blank}% | ${wrong}% | ${ok ? "pass" : "FAIL"} |`;
    }),
  );
  const misses = reads.flatMap((r) =>
    TRIAL_FIELDS.flatMap((f) => {
      if (r.results[f] === "right") {
        return [];
      }
      const want = expected.get(r.id);
      const wanted = f === "category" ? want?.categories.join(" or ") : want?.[f];
      return [
        `| ${r.model} | ${r.id} | ${f} | ${r.results[f]} | ${wanted || "blank"} | ${r.reading?.[f] ?? "blank"} | ${r.outcome} |`,
      ];
    }),
  );
  return [
    "| Model | Field | Right | Left blank | Wrong | Gate |",
    "| --- | --- | --- | --- | --- | --- |",
    ...rows,
    "",
    ...summaries.map(
      (s) =>
        `${s.model}: ${s.ok ? "PASS" : "FAIL"}, ${s.reads} reads, ${s.failedCalls} calls with no answer, ${formatUsd(s.meanCostMicroUsd)} an answered receipt, ${(s.medianLatencyMs / 1000).toFixed(1)} s typical.`,
    ),
    "",
    "| Model | Receipt | Field | Result | Expected | Read | Call |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...misses,
  ].join("\n");
};
