/** Oxlint's JSON reporter output (`vp lint -f json`), reduced to the fields the ratchet reads. */
interface OxlintReport {
  diagnostics?: Array<{ code?: string; filename?: string }>;
}

/** The Oxlint diagnostic code for `typescript/no-explicit-any`. */
const EXPLICIT_ANY_CODE = "typescript(no-explicit-any)";

/**
 * What the ratchet lints: every workspace, tests included. BE-14 (M21) counted the backend and the
 * packages it runs; the Vite+ migration extended it to apps/web, apps/marketing, apps/mobile,
 * apps/e2e and the rest of packages/ (coordinator ruling, 3 Dec 2026), as the Cloudflare base
 * forbids explicit any everywhere and new code should meet it.
 */
export const COUNTED_ROOTS = ["apps/", "packages/"] as const;

/** TypeScript in any workspace, specs and test helpers included. */
export function isCountedFile(path: string): boolean {
  return COUNTED_ROOTS.some((root) => path.startsWith(root)) && /\.[cm]?tsx?$/.test(path);
}

/** Per-file count of `typescript/no-explicit-any` diagnostics in an Oxlint JSON report. */
export function countExplicitAny(report: OxlintReport): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const d of report.diagnostics ?? []) {
    const path = d.filename;
    if (d.code !== EXPLICIT_ANY_CODE || !path || !isCountedFile(path)) {
      continue;
    }
    counts[path] = (counts[path] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}

export interface RatchetResult {
  /** Files with more `any` than the baseline allows: these fail the law. */
  increases: Array<string>;
  /** Files with fewer: the baseline is stale and must be lowered, so these fail too (BE-14). */
  decreases: Array<string>;
}

export function compareAnyCounts(
  counts: Record<string, number>,
  baseline: Record<string, number>,
): RatchetResult {
  const increases: Array<string> = [];
  const decreases: Array<string> = [];
  for (const [file, count] of Object.entries(counts)) {
    const allowed = baseline[file] ?? 0;
    if (count > allowed) {
      increases.push(`${file}: ${count} explicit any, baseline allows ${allowed}`);
    }
  }
  for (const [file, allowed] of Object.entries(baseline)) {
    const count = counts[file] ?? 0;
    if (count < allowed) {
      decreases.push(`${file}: baseline ${allowed}, now ${count}`);
    }
  }
  return { increases, decreases };
}
