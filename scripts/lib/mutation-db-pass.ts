/**
 * E41, owner decision of 24 December 2026: the backend's mutation run counts its database specs.
 * The unit specs run on every fault, then the database specs only on the places they miss, and the
 * two reports are joined into one here. scripts/run-mutation.ts runs both passes.
 */
import type { Mutant, MutantStatus, MutationReport } from "./mutation-score";

const MISSED: ReadonlySet<MutantStatus> = new Set(["Survived", "NoCoverage", "Timeout"]);

type Position = { line: number; column: number };

const before = (a: Position, b: Position) =>
  a.line < b.line || (a.line === b.line && a.column <= b.column);

/** Stryker `mutate` ranges for every fault the report's tests missed, nested ones folded together. */
export function missedRanges(report: MutationReport): Array<string> {
  return Object.entries(report.files).flatMap(([file, { mutants }]) => {
    const places = mutants
      .filter((mutant) => MISSED.has(mutant.status))
      .map((mutant) => mutant.location)
      .sort(
        (a, b) =>
          a.start.line - b.start.line ||
          a.start.column - b.start.column ||
          b.end.line - a.end.line ||
          b.end.column - a.end.column,
      );
    const kept: typeof places = [];
    for (const place of places) {
      const last = kept.at(-1);
      if (!last || !before(place.end, last.end)) {
        kept.push(place);
      }
    }
    // The report counts columns from 1, a `mutate` range from 0.
    return kept.map(
      ({ start, end }) => `${file}:${start.line}:${start.column - 1}-${end.line}:${end.column - 1}`,
    );
  });
}

/** Ids differ between two runs, so a fault is known by its place and its replacement. */
const keyOf = ({ location: { start, end }, mutatorName, replacement }: Mutant) =>
  JSON.stringify([start.line, start.column, end.line, end.column, mutatorName, replacement]);

const DOUBTFUL = /deadlock detected|lock timeout|(?:Test|Hook) timed out/i;

export type JoinedReport = {
  report: MutationReport;
  /** Faults that ended the database run in an error, which proves nothing: they keep the unit result. */
  errors: Array<string>;
  /** Faults counted as caught on a deadlock or a time limit, which may be no real catch. */
  doubtful: Array<string>;
};

/** The unit report, with the database pass's result for each fault the unit specs missed. */
export function joinReports(unit: MutationReport, db: MutationReport): JoinedReport {
  const errors: Array<string> = [];
  const doubtful: Array<string> = [];
  const files: MutationReport["files"] = {};
  for (const [file, entry] of Object.entries(unit.files)) {
    const second = new Map(db.files[file]?.mutants.map((mutant) => [keyOf(mutant), mutant]));
    const mutants = entry.mutants.map((mutant) => {
      const again = MISSED.has(mutant.status) ? second.get(keyOf(mutant)) : undefined;
      // A fault in code that runs once at load is ignored by the database pass: it keeps its result.
      if (!again || again.status === "Ignored" || again.status === "NoCoverage") {
        return mutant;
      }
      const where = `${file}:${mutant.location.start.line} ${mutant.mutatorName}`;
      if (again.status === "RuntimeError" || again.status === "CompileError") {
        errors.push(where);
        return mutant;
      }
      if (
        again.status === "Timeout" ||
        (again.status === "Killed" && DOUBTFUL.test(again.statusReason ?? ""))
      ) {
        doubtful.push(where);
      }
      return { ...mutant, status: again.status, statusReason: again.statusReason };
    });
    files[file] = { ...entry, mutants };
  }
  return { report: { ...unit, files }, errors, doubtful };
}
