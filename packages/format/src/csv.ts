const CSV_FORMULA_PREFIX = /^[=+\-@\t\r]/;

/** Puts `'` before text a spreadsheet would run as a formula, even one after leading spaces. */
export function sanitizeCsvFormula(value: string): string {
  return CSV_FORMULA_PREFIX.test(value) || CSV_FORMULA_PREFIX.test(value.trimStart())
    ? `'${value}`
    : value;
}
