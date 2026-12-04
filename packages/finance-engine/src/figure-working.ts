/**
 * Explained-figures working model (W5 / UX rule G15).
 *
 * Pure and dependency-free so both web and mobile subpath entries can import it without bundling
 * tax vectors or Node helpers.
 */

export const FIGURE_WORKING_TITLE = "How this is worked out";

export type FigureWorkingSign = "+" | "-";

export interface FigureWorkingPart {
  labelKey: string;
  label?: string;
  sign: FigureWorkingSign;
  amount: number;
}

export type FigureWorking =
  | {
      kind: "sum";
      figureLabel: string;
      parts: ReadonlyArray<FigureWorkingPart>;
      total: number;
      resultLabel?: string;
      signDisplay?: "auto" | "always";
      /**
       * Write the sum in pence even when whole pounds would add up, because a note shows one of
       * its parts in pence (a Class 4 annual maximum working). Otherwise `sumWorkingShowsPence`.
       */
      showPence?: boolean;
      notes?: ReadonlyArray<string>;
      /**
       * The answer line's label when the figure's own label would not read right in front of the
       * amount ("Take-home pay a month", "Estimated to pay"). Defaults to `figureLabel`.
       */
      resultName?: string;
      /** The notes the panel shows under the lines in place of `notes`: short, one line each. */
      layoutNotes?: ReadonlyArray<string>;
    }
  | {
      kind: "formula";
      figureLabel: string;
      /** The working as one sentence: the flat text form, and what shows when there are no lines. */
      sentence: string;
      /**
       * The sum laid out one line per amount, for the panel to show instead of the sentence. Each
       * line's amount is already written (pounds, months, "12"), so the panel only lays it out.
       */
      lines?: ReadonlyArray<FigureWorkingLine>;
      /** The answer line under `lines`, after "=". */
      result?: FigureWorkingLine;
      /**
       * The notes shown under `lines` in place of `notes`, when the sentence said something the
       * lines do not (an assumption, a cap). Short: one line each.
       */
      layoutNotes?: ReadonlyArray<string>;
      total?: number;
      showPence?: boolean;
      spoken?: string;
      notes?: ReadonlyArray<string>;
    };

/** The sign written before a line of a laid-out working. */
export type FigureWorkingLineOp = "+" | "-" | "\u00f7" | "\u00d7";

/** One line of a laid-out working: its sign (none on the first line), what it is, and its amount. */
export interface FigureWorkingLine {
  op?: FigureWorkingLineOp;
  label: string;
  amount: string;
}

/** A sign as the panel shows it and as a screen reader says it. */
export interface FigureWorkingOperator {
  visual: "+" | "\u2212" | "=" | "\u00d7" | "\u00f7";
  spoken: "plus" | "minus" | "equals" | "times" | "divided by";
}

/** One laid-out line as the panel draws it. */
export interface FormattedFigureWorkingRow {
  op: FigureWorkingOperator | null;
  label: string;
  amount: string;
}

export type FigureWorkingToken =
  | { kind: "text"; value: string }
  | { kind: "operator"; visual: "\u2212" | "=" | "\u00d7"; spoken: "minus" | "equals" | "times" };

export interface FormattedFigureWorking {
  title: string;
  buttonLabel: string;
  text: string;
  spoken: string;
  tokens: ReadonlyArray<FigureWorkingToken>;
  showPence: boolean;
  /**
   * The working laid out one line per amount (first line unsigned), or null when it is a
   * sentence with nothing to lay out: then the panel shows `sentence`.
   */
  rows: ReadonlyArray<FormattedFigureWorkingRow> | null;
  /** The answer line ("= Breathing room ... about 4.5 months"), or null with no rows. */
  result: FormattedFigureWorkingRow | null;
  /** The working's sentence without its notes, for a working with no rows. */
  sentence: string;
  /** Short notes shown under the working, each its own line. */
  notes: ReadonlyArray<string>;
}

let wholeGbpFormatter: Intl.NumberFormat | null = null;
let penceGbpFormatter: Intl.NumberFormat | null = null;

function wholeGbp(): Intl.NumberFormat {
  if (!wholeGbpFormatter) {
    wholeGbpFormatter = new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency: "GBP",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    });
  }
  return wholeGbpFormatter;
}

function penceGbp(): Intl.NumberFormat {
  if (!penceGbpFormatter) {
    penceGbpFormatter = new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency: "GBP",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  return penceGbpFormatter;
}

const REAL_MINUS = "\u2212";
const MULTIPLY = "\u00d7";

/** Rounds symmetrically (half away from zero on magnitude) and removes minus zero. */
function roundDisplay(value: number, fractionDigits: 0 | 2): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const factor = 10 ** fractionDigits;
  const rounded = Math.round(Math.abs(value) * factor) / factor;
  if (rounded === 0) {
    return 0;
  }
  return value < 0 ? -rounded : rounded;
}

/** Accessible trigger name naming which figure is explained ("How net worth is worked out"). */
export function figureWorkingButtonLabel(figureLabel: string): string {
  const verb = figureLabel === "your savings" ? "are" : "is";
  return `How ${figureLabel} ${verb} worked out`;
}

/** Signed arithmetic sum of working parts. */
export function sumWorkingParts(parts: ReadonlyArray<FigureWorkingPart>): number {
  const raw = parts.reduce(
    (sum, part) => sum + (part.sign === "-" ? -part.amount : part.amount),
    0,
  );
  const cleaned = Math.round(raw * 1e6) / 1e6;
  return cleaned === 0 ? 0 : cleaned;
}

/** Formats a pound figure in en-GB with a real Unicode minus sign. */
export function formatWorkingPounds(
  amount: number,
  opts: { showPence?: boolean; signDisplay?: "auto" | "always" } = {},
): string {
  const showPence = opts.showPence === true;
  const signDisplay = opts.signDisplay ?? "auto";
  const dp = showPence ? 2 : 0;
  const normalised = roundDisplay(amount, dp);
  const formatted = (showPence ? penceGbp() : wholeGbp()).format(Math.abs(normalised));
  if (normalised < 0) {
    return `${REAL_MINUS}${formatted}`;
  }
  if (normalised > 0 && signDisplay === "always") {
    return `+${formatted}`;
  }
  return formatted;
}

function appendNotes(sentence: string, notes?: ReadonlyArray<string>): string {
  const cleanNotes = (notes ?? []).map((n) => n.trim()).filter(Boolean);
  if (cleanNotes.length === 0) {
    return sentence;
  }
  return `${sentence} ${cleanNotes.join(" ")}`;
}

type OperatorToken = Extract<FigureWorkingToken, { kind: "operator" }>;

/** Each operator character and the word a screen reader hears for it. */
const OPERATORS: ReadonlyMap<string, OperatorToken> = new Map<string, OperatorToken>([
  [REAL_MINUS, { kind: "operator", visual: REAL_MINUS, spoken: "minus" }],
  ["=", { kind: "operator", visual: "=", spoken: "equals" }],
  [MULTIPLY, { kind: "operator", visual: MULTIPLY, spoken: "times" }],
]);

/** Splits a working's text into words and signs, so each sign can be spoken as a word. */
export function tokenizeWorkingText(text: string): Array<FigureWorkingToken> {
  return tokenizeOperators(text);
}

/** A working's text as a screen reader should hear it, each sign as a word ("−£80" is "minus £80"). */
export function spokenWorkingText(text: string): string {
  return tokensToSpoken(tokenizeOperators(text));
}

function tokenizeOperators(text: string): Array<FigureWorkingToken> {
  const tokens: Array<FigureWorkingToken> = [];
  let buffer = "";
  for (const ch of text) {
    const operator = OPERATORS.get(ch);
    if (operator) {
      if (buffer.length > 0) {
        tokens.push({ kind: "text", value: buffer });
        buffer = "";
      }
      tokens.push({ ...operator });
    } else {
      buffer += ch;
    }
  }
  if (buffer.length > 0) {
    tokens.push({ kind: "text", value: buffer });
  }
  return tokens;
}

function tokensToSpoken(tokens: ReadonlyArray<FigureWorkingToken>): string {
  let out = "";
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (!token) {
      continue;
    }
    if (token.kind === "text") {
      out += token.value.replaceAll(" + ", " plus ");
    } else {
      const needLeadingSpace = out.length > 0 && !out.endsWith(" ");
      const next = tokens[i + 1];
      const nextValue = next?.kind === "text" ? next.value : "";
      const needTrailingSpace = nextValue.length > 0 && !nextValue.startsWith(" ");
      out += `${needLeadingSpace ? " " : ""}${token.spoken}${needTrailingSpace ? " " : ""}`;
    }
  }
  return out;
}

function isWholePence(value: number): boolean {
  return Math.abs(Math.round(value * 100) - value * 100) <= 1e-6;
}

/**
 * Why a sum working does not add up to its total, or null when it does. Parts and total in whole
 * pence must agree to the penny; a part with sub-penny precision may miss by up to 1.5p, which the
 * formatter states as its own "rounding" term. Never widen this to hide a builder that does not
 * add up: build the parts so they reach the total (see `withPenceRounding`).
 */
export function figureWorkingMismatch(working: FigureWorking): string | null {
  if (working.kind !== "sum" || working.parts.length === 0) {
    return null;
  }
  const { parts, total } = working;
  const subPenny = !parts.every((part) => isWholePence(part.amount)) || !isWholePence(total);
  const tolerance = subPenny ? 0.015 : 1e-6;
  const sum = sumWorkingParts(parts);
  if (Math.abs(sum - total) <= tolerance) {
    return null;
  }
  return `FigureWorking sum mismatch for "${working.figureLabel}": parts sum to ${sum}, total is ${total}`;
}

/** How far a sum working misses its total, as a size only: never an amount. */
export type FigureWorkingGapSize = "pence" | "pounds" | "large";

/**
 * The size of a sum working's gap when `figureWorkingMismatch` reports one, else null: "pence"
 * under £1, "pounds" under £100, "large" from £100. For reporting a hidden working without
 * sending any figure.
 */
export function figureWorkingGapSize(working: FigureWorking): FigureWorkingGapSize | null {
  if (working.kind !== "sum" || figureWorkingMismatch(working) === null) {
    return null;
  }
  const gap = Math.abs(sumWorkingParts(working.parts) - working.total);
  if (gap < 1) {
    return "pence";
  }
  if (gap < 100) {
    return "pounds";
  }
  return "large";
}

/** Thrown by `formatFigureWorking` when a sum working does not add up (a builder bug). */
export class FigureWorkingMismatchError extends RangeError {
  constructor(message: string) {
    super(message);
    this.name = "FigureWorkingMismatchError";
  }
}

/** Sum parts rounded to the penny, with the stated rounding part when there is one. */
interface PenceRounding {
  parts: Array<FigureWorkingPart>;
  /** The rounding note, or null when no rounding part was added. */
  note: string | null;
}

/**
 * Sum parts rounded to the penny, plus a stated "rounding" part when they miss the engine's total
 * (rounded once) by a penny or two, so the parts add up exactly to the figure shown. The note says
 * why the rounding part is there. Use when each part is rounded on its own but the total is not
 * the sum of those rounded parts (weekly, yearly and joint budget rows).
 *
 * The rounding part is capped at what rounding can produce. Rounding an amount to the penny moves
 * it by at most half a penny. With `roundings` amounts rounded on their own (by default each part
 * once and the total once, so parts + 1), the rounded parts can miss the rounded total by at most
 * roundings x 0.5p; the gap is a whole number of pence, so at most floor(roundings / 2) pence.
 * Example: 3 parts and a total are 4 roundings, at most 2p. A gap over the cap is not rounding (a
 * row the parts leave out, such as a negative income row), so the parts are left alone and the
 * mismatch guard (`figureWorkingMismatch`) fires instead of the gap being called rounding.
 * Pass a larger `roundings` when a part is itself a sum of amounts rounded on their own.
 */
export function withPenceRounding(
  parts: ReadonlyArray<FigureWorkingPart>,
  total: number,
  roundings: number = parts.length + 1,
): PenceRounding {
  const rounded = parts.map((part) => ({ ...part, amount: roundDisplay(part.amount, 2) }));
  const partsPence = rounded.reduce(
    (sum, part) => sum + Math.round((part.sign === "-" ? -part.amount : part.amount) * 100),
    0,
  );
  const deltaPence = Math.round(roundDisplay(total, 2) * 100) - partsPence;
  const capPence = Math.floor(roundings / 2);
  if (rounded.length === 0 || deltaPence === 0 || Math.abs(deltaPence) > capPence) {
    return { parts: rounded, note: null };
  }
  const amount = Math.abs(deltaPence) / 100;
  rounded.push({
    labelKey: "rounding",
    label: "rounding",
    sign: deltaPence > 0 ? "+" : "-",
    amount,
  });
  return {
    parts: rounded,
    note: `Each amount is rounded to the penny, so ${formatWorkingPounds(amount, { showPence: true })} of rounding makes the parts add up.`,
  };
}

/**
 * Whether a sum working is written in pence: when its whole-pound parts would not add up to the
 * whole-pound total, or when a part that is not zero would read as £0 (a 20p interest part, a 1p
 * rounding part).
 */
export function sumWorkingShowsPence(
  parts: ReadonlyArray<FigureWorkingPart>,
  total: number,
): boolean {
  const wholePartsSum = parts.reduce(
    (sum, part) => sum + roundDisplay(part.sign === "-" ? -part.amount : part.amount, 0),
    0,
  );
  if (wholePartsSum !== roundDisplay(total, 0)) {
    return true;
  }
  return parts.some((part) => part.amount !== 0 && roundDisplay(part.amount, 0) === 0);
}

interface FormattedSum {
  text: string;
  sentence: string;
  showPence: boolean;
  /** Null for a sum with no parts: there is nothing to lay out, so its sentence shows. */
  rows: Array<FormattedFigureWorkingRow> | null;
  result: FormattedFigureWorkingRow | null;
}

const LINE_OPERATORS: Readonly<Record<FigureWorkingLineOp | "=", FigureWorkingOperator>> = {
  "+": { visual: "+", spoken: "plus" },
  "-": { visual: REAL_MINUS, spoken: "minus" },
  "\u00f7": { visual: "\u00f7", spoken: "divided by" },
  "\u00d7": { visual: MULTIPLY, spoken: "times" },
  "=": { visual: "=", spoken: "equals" },
};

/**
 * "your savings" as a line's label: "Your savings". Only the first letter changes, and only when
 * the first word has no capital already, so a name someone typed ("eToro", "iSave") is kept.
 */
export function workingLineLabel(label: string): string {
  const trimmed = label.trim();
  const firstWord = trimmed.split(/\s/u)[0] ?? "";
  if (trimmed.length === 0 || firstWord !== firstWord.toLowerCase()) {
    return trimmed;
  }
  return `${trimmed.charAt(0).toUpperCase()}${trimmed.slice(1)}`;
}

function cleanNotes(notes?: ReadonlyArray<string>): Array<string> {
  return (notes ?? []).map((n) => n.trim()).filter(Boolean);
}

function formatSumWorking(working: Extract<FigureWorking, { kind: "sum" }>): FormattedSum {
  const { parts, total, resultLabel, signDisplay = "auto", notes } = working;
  const mismatch = figureWorkingMismatch(working);
  if (mismatch) {
    throw new FigureWorkingMismatchError(mismatch);
  }
  const showPence = working.showPence === true || sumWorkingShowsPence(parts, total);

  const totalText = formatWorkingPounds(total, { showPence, signDisplay });
  const result: FormattedFigureWorkingRow = {
    op: LINE_OPERATORS["="],
    label: workingLineLabel(working.resultName ?? working.figureLabel),
    amount: totalText,
  };
  const rows: Array<FormattedFigureWorkingRow> = [];

  if (parts.length === 0) {
    const base = `${totalText}${resultLabel ? ` ${resultLabel}` : ""}.`;
    return { text: appendNotes(base, notes), sentence: base, showPence, rows: null, result: null };
  }

  let expression = "";
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    if (!part) {
      continue;
    }
    const labelText = part.label ? ` ${part.label}` : "";
    const label = workingLineLabel(part.label ?? "");
    if (i === 0) {
      const signed = part.sign === "-" ? -part.amount : part.amount;
      const amount = formatWorkingPounds(signed, { showPence });
      expression += `${amount}${labelText}`;
      rows.push({ op: null, label, amount });
    } else {
      // Taking away a negative amount is written as adding it (never "− −£2,000"): the same sum.
      // Only a negative amount flips the sign, so "− £0 going out" keeps its minus.
      const subtract = (part.sign === "-") !== part.amount < 0;
      const op = subtract ? REAL_MINUS : "+";
      const amount = formatWorkingPounds(Math.abs(part.amount), { showPence });
      expression += ` ${op} ${amount}${labelText}`;
      rows.push({ op: LINE_OPERATORS[subtract ? "-" : "+"], label, amount });
    }
  }

  if (showPence) {
    const pencePartsSum = parts.reduce(
      (sum, part) =>
        sum + Math.round(roundDisplay(part.sign === "-" ? -part.amount : part.amount, 2) * 100),
      0,
    );
    const penceTotal = Math.round(roundDisplay(total, 2) * 100);
    const penceDelta = penceTotal - pencePartsSum;
    if (penceDelta !== 0) {
      const op = penceDelta > 0 ? "+" : REAL_MINUS;
      const amount = formatWorkingPounds(Math.abs(penceDelta) / 100, { showPence: true });
      expression += ` ${op} ${amount} rounding`;
      rows.push({ op: LINE_OPERATORS[penceDelta > 0 ? "+" : "-"], label: "Rounding", amount });
    }
  }

  const base = `${expression} = ${totalText}${resultLabel ? ` ${resultLabel}` : ""}.`;
  return { text: appendNotes(base, notes), sentence: base, showPence, rows, result };
}

/** Formats any FigureWorking into visible text, screen-reader speech, and render tokens. */
export function formatFigureWorking(working: FigureWorking): FormattedFigureWorking {
  const title = FIGURE_WORKING_TITLE;
  const buttonLabel = figureWorkingButtonLabel(working.figureLabel);

  const notes = cleanNotes(working.notes);

  if (working.kind === "formula") {
    const text = appendNotes(working.sentence, working.notes);
    const tokens = tokenizeOperators(text);
    const spoken = working.spoken
      ? appendNotes(working.spoken, working.notes)
      : tokensToSpoken(tokens);
    const lines = working.lines ?? [];
    const laidOut = lines.length > 0 && working.result !== undefined;
    const rows = laidOut
      ? lines.map((line, index) => ({
          op: index === 0 || !line.op ? null : LINE_OPERATORS[line.op],
          label: workingLineLabel(line.label),
          amount: line.amount,
        }))
      : null;
    const result =
      laidOut && working.result
        ? {
            op: LINE_OPERATORS["="],
            label: workingLineLabel(working.result.label),
            amount: working.result.amount,
          }
        : null;
    return {
      title,
      buttonLabel,
      text,
      spoken,
      tokens,
      showPence: working.showPence === true,
      rows,
      result,
      sentence: working.sentence,
      notes: laidOut && working.layoutNotes ? cleanNotes(working.layoutNotes) : notes,
    };
  }

  const { text, sentence, showPence, rows, result } = formatSumWorking(working);
  const tokens = tokenizeOperators(text);
  const spoken = tokensToSpoken(tokens);
  const sumNotes = working.layoutNotes ? cleanNotes(working.layoutNotes) : notes;
  return {
    title,
    buttonLabel,
    text,
    spoken,
    tokens,
    showPence,
    rows,
    result,
    sentence,
    notes: sumNotes,
  };
}
