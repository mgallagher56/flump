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
      parts: readonly FigureWorkingPart[];
      total: number;
      resultLabel?: string;
      signDisplay?: "auto" | "always";
      notes?: readonly string[];
    }
  | {
      kind: "formula";
      figureLabel: string;
      sentence: string;
      total?: number;
      showPence?: boolean;
      spoken?: string;
      notes?: readonly string[];
    };

export type FigureWorkingToken =
  | { kind: "text"; value: string }
  | { kind: "operator"; visual: "\u2212" | "=" | "\u00d7"; spoken: "minus" | "equals" | "times" };

export interface FormattedFigureWorking {
  title: string;
  buttonLabel: string;
  text: string;
  spoken: string;
  tokens: readonly FigureWorkingToken[];
  showPence: boolean;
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
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** fractionDigits;
  const rounded = Math.round(Math.abs(value) * factor) / factor;
  if (rounded === 0) return 0;
  return value < 0 ? -rounded : rounded;
}

/** Accessible trigger name naming which figure is explained ("How net worth is worked out"). */
export function figureWorkingButtonLabel(figureLabel: string): string {
  const verb = figureLabel === "your savings" ? "are" : "is";
  return `How ${figureLabel} ${verb} worked out`;
}

/** Signed arithmetic sum of working parts. */
export function sumWorkingParts(parts: readonly FigureWorkingPart[]): number {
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
  if (normalised < 0) return `${REAL_MINUS}${formatted}`;
  if (normalised > 0 && signDisplay === "always") return `+${formatted}`;
  return formatted;
}

function appendNotes(sentence: string, notes?: readonly string[]): string {
  const cleanNotes = (notes ?? []).map((n) => n.trim()).filter(Boolean);
  if (cleanNotes.length === 0) return sentence;
  return `${sentence} ${cleanNotes.join(" ")}`;
}

const OPERATOR_MAP: Record<string, "minus" | "equals" | "times"> = {
  [REAL_MINUS]: "minus",
  "=": "equals",
  [MULTIPLY]: "times",
};

function tokenizeOperators(text: string): FigureWorkingToken[] {
  const tokens: FigureWorkingToken[] = [];
  let buffer = "";
  for (const ch of text) {
    const spoken = OPERATOR_MAP[ch];
    if (spoken) {
      if (buffer.length > 0) {
        tokens.push({ kind: "text", value: buffer });
        buffer = "";
      }
      tokens.push({
        kind: "operator",
        visual: ch as "\u2212" | "=" | "\u00d7",
        spoken,
      });
    } else {
      buffer += ch;
    }
  }
  if (buffer.length > 0) {
    tokens.push({ kind: "text", value: buffer });
  }
  return tokens;
}

function tokensToSpoken(tokens: readonly FigureWorkingToken[]): string {
  let out = "";
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (!token) continue;
    if (token.kind === "text") {
      out += token.value.replace(/ \+ /g, " plus ");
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

function formatSumWorking(working: Extract<FigureWorking, { kind: "sum" }>): {
  text: string;
  showPence: boolean;
} {
  const { parts, total, resultLabel, signDisplay = "auto", notes } = working;
  const hasSubPenny =
    parts.some((part) => Math.abs(Math.round(part.amount * 100) - part.amount * 100) > 1e-6) ||
    Math.abs(Math.round(total * 100) - total * 100) > 1e-6;
  const mismatchTolerance = hasSubPenny ? 0.015 : 1e-6;
  if (parts.length > 0 && Math.abs(sumWorkingParts(parts) - total) > mismatchTolerance) {
    throw new RangeError(
      `FigureWorking sum mismatch for "${working.figureLabel}": parts sum to ${sumWorkingParts(parts)}, total is ${total}`,
    );
  }
  const wholePartsSum = parts.reduce(
    (sum, part) => sum + roundDisplay(part.sign === "-" ? -part.amount : part.amount, 0),
    0,
  );
  const wholeTotal = roundDisplay(total, 0);
  const showPence = wholePartsSum !== wholeTotal;

  if (parts.length === 0) {
    const base = `${formatWorkingPounds(total, { showPence, signDisplay })}${resultLabel ? ` ${resultLabel}` : ""}.`;
    return { text: appendNotes(base, notes), showPence };
  }

  let expression = "";
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    if (!part) continue;
    const labelText = part.label ? ` ${part.label}` : "";
    if (i === 0) {
      const signed = part.sign === "-" ? -part.amount : part.amount;
      expression += `${formatWorkingPounds(signed, { showPence })}${labelText}`;
    } else {
      const op = part.sign === "-" ? REAL_MINUS : "+";
      expression += ` ${op} ${formatWorkingPounds(part.amount, { showPence })}${labelText}`;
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
      expression += ` ${op} ${formatWorkingPounds(Math.abs(penceDelta) / 100, { showPence: true })} rounding`;
    }
  }

  const totalText = formatWorkingPounds(total, { showPence, signDisplay });
  const base = `${expression} = ${totalText}${resultLabel ? ` ${resultLabel}` : ""}.`;
  return { text: appendNotes(base, notes), showPence };
}

/** Formats any FigureWorking into visible text, screen-reader speech, and render tokens. */
export function formatFigureWorking(working: FigureWorking): FormattedFigureWorking {
  const title = FIGURE_WORKING_TITLE;
  const buttonLabel = figureWorkingButtonLabel(working.figureLabel);

  if (working.kind === "formula") {
    const text = appendNotes(working.sentence, working.notes);
    const tokens = tokenizeOperators(text);
    const spoken = working.spoken
      ? appendNotes(working.spoken, working.notes)
      : tokensToSpoken(tokens);
    return { title, buttonLabel, text, spoken, tokens, showPence: working.showPence === true };
  }

  const { text, showPence } = formatSumWorking(working);
  const tokens = tokenizeOperators(text);
  const spoken = tokensToSpoken(tokens);
  return { title, buttonLabel, text, spoken, tokens, showPence };
}
