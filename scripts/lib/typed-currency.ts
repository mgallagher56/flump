import { stripComments } from "./style-literals";

/**
 * Every amount is written in the person's own currency (their profile's), so a currency typed into
 * shared copy is wrong for everyone who does not use pounds. The one home is `@flump/format`:
 * `formatCurrency` for an amount, `currencySymbol` and `currencyWords` for the words around one,
 * `moneyFormat` for a formatter. Read them when the words are written (a function or a getter),
 * never in a module constant, which keeps the currency of whoever was first.
 */
const TYPED_CURRENCY_HOME = "packages/format/src/";

const PATTERNS: ReadonlyArray<RegExp> = [/£/g, /["'`]GBP["'`]/g, /\bin pounds\b/g];

/** Drawings, samples and fixtures: never shown to someone as their own money. */
const SAMPLE_FILE =
  /\.states\.tsx?$|TestData\.ts$|\/(?:foundations|test-vectors|__fixtures__|__tests__|fixtures|testing|testUtils|migrations|evals)\//;

export function isSampleFile(file: string): boolean {
  return file.startsWith(TYPED_CURRENCY_HOME) || SAMPLE_FILE.test(file);
}

/** How many times a source file types the currency itself, comments aside. */
export function countTypedCurrency(source: string): number {
  const code = stripComments(source);
  return PATTERNS.reduce((n, pattern) => n + (code.match(pattern)?.length ?? 0), 0);
}
