/**
 * "Copy records from another tax year" on the Self Assessment page, on the website and the phone:
 * which records are offered, what each becomes in the other year, and the requests that save them.
 */
import {
  buildCopiedRecordForTaxYear,
  getCategoriesForSource,
  getNextTaxYear,
  getPreviousTaxYear,
  getTaxYearForRecordDate,
  isRecordActiveInTaxYear,
} from "./tax-calculator.js";
import type { CopiedTaxRecord, TaxRecordFields, TaxSource } from "./tax-calculator.js";
import { isLegacySalaryRecord } from "./tax-estimate-inputs.js";
import { roundPence } from "./uk-tax-year.js";

export interface CopyTaxYearChoice {
  sourceYear: string;
  targetYear: string;
  source: TaxSource | "all";
  /** Leaves out one-off records. */
  regularOnly: boolean;
}

export interface CopyTaxYearCandidates<R> {
  records: Array<R>;
  /** Salary records left out: the salary comes from the profile. */
  skippedSalaryCount: number;
  /** Records left out because no list holds their category, so a copy would be refused. */
  skippedUnlistedCount: number;
}

/**
 * The records of a tax year that can be copied under the choices, and how many could not be. A
 * record that already counts in an earlier year being copied to is not offered: a copy would count
 * it twice.
 */
export function copyTaxYearCandidates<R extends TaxRecordFields>(
  records: ReadonlyArray<R>,
  { sourceYear, targetYear, source, regularOnly }: CopyTaxYearChoice,
): CopyTaxYearCandidates<R> {
  const matching = records.filter(
    (r) =>
      isRecordActiveInTaxYear(r, sourceYear) &&
      !(targetYear <= sourceYear && isRecordActiveInTaxYear(r, targetYear)) &&
      (source === "all" || r.source === source) &&
      !(regularOnly && r.frequency === "one-off"),
  );
  const notSalary = matching.filter((r) => !isLegacySalaryRecord(r));
  const candidates = notSalary.filter((r) =>
    getCategoriesForSource(r.source).some((c) => c.id === r.category),
  );
  return {
    records: candidates,
    skippedSalaryCount: matching.length - notSalary.length,
    skippedUnlistedCount: notSalary.length - candidates.length,
  };
}

/** One offered record as the person has it: ticked or not, with its new name and amount. */
export interface CopyTaxYearRow {
  selected: boolean;
  name: string;
  amount: number;
}

const amountOf = (record: Pick<TaxRecordFields, "amount">): number => Number(record.amount) || 0;

/** Every offered record as it starts: ticked, its name moved on to the new year, its own amount. */
export function copyTaxYearRows(
  records: ReadonlyArray<TaxRecordFields>,
  sourceYear: string,
  targetYear: string,
): Record<string, CopyTaxYearRow> {
  return Object.fromEntries(
    records.map((r) => [
      r.id,
      {
        selected: true,
        name: buildCopiedRecordForTaxYear(r, targetYear, undefined, sourceYear).name,
        amount: amountOf(r),
      },
    ]),
  );
}

/** A record's saved amount changed by a percentage, to the penny. 0 gives the saved amount back. */
export const copiedAmountAt = (record: Pick<TaxRecordFields, "amount">, pct: number): number =>
  roundPence(amountOf(record) * (1 + pct / 100));

/** The tax years a copy can go from or to: those shown, those with records, and one before to two after today's. */
export function copyTaxYearOptions({
  years,
  records,
  currentTaxYear,
  chosen,
}: {
  years: ReadonlyArray<string>;
  records: ReadonlyArray<Pick<TaxRecordFields, "date">>;
  currentTaxYear: string;
  /** The years picked now, always on offer. */
  chosen: ReadonlyArray<string>;
}): Array<string> {
  const next = getNextTaxYear(currentTaxYear);
  return [
    ...new Set([
      ...years,
      ...records.map((r) => getTaxYearForRecordDate(r.date)),
      getPreviousTaxYear(currentTaxYear),
      currentTaxYear,
      next,
      getNextTaxYear(next),
      ...chosen,
    ]),
  ].sort();
}

export interface TaxRecordEnd {
  id: string;
  endDate: string;
}

export interface CopyTaxYearRequest {
  records: Array<CopiedTaxRecord>;
  /** Earlier records to end, so a copy never counts beside the record it came from. */
  capPreviousRecordIds: Array<TaxRecordEnd>;
}

/**
 * What to save for the ticked rows. With `endEarlier`, a record copied to a later year ends on the
 * 31 March before its copy starts (records count by whole months, April to March).
 */
export function copyTaxYearRequest({
  records,
  rows,
  sourceYear,
  targetYear,
  endEarlier,
}: {
  records: ReadonlyArray<TaxRecordFields>;
  rows: Readonly<Record<string, CopyTaxYearRow>>;
  sourceYear: string;
  targetYear: string;
  endEarlier: boolean;
}): CopyTaxYearRequest {
  const lastDay = `${targetYear.slice(0, 4)}-03-31`;
  const ticked = records.flatMap((record) => {
    const row = rows[record.id];
    return row?.selected ? [{ record, row }] : [];
  });
  return {
    records: ticked.map(({ record, row }) => ({
      ...buildCopiedRecordForTaxYear(record, targetYear, row.amount, sourceYear),
      name: row.name,
    })),
    capPreviousRecordIds:
      endEarlier && targetYear > sourceYear
        ? ticked
            .filter(({ record }) => !record.endDate || record.endDate > lastDay)
            .map(({ record }) => ({ id: record.id, endDate: lastDay }))
        : [],
  };
}

const chunk = <T>(items: ReadonlyArray<T>, size: number): Array<Array<T>> =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, (i + 1) * size),
  );

/**
 * A copy as the requests that save it, at most `limit` records and `limit` ends in each, to be sent
 * in order. One request when it fits. Otherwise every record is added first and the earlier ones are
 * ended after, so a copy that stops part way never ends a record that has no successor.
 */
export function bulkTaxRecordRequests<R, C>(
  request: { records: ReadonlyArray<R>; capPreviousRecordIds: ReadonlyArray<C> },
  limit: number,
): Array<{ records: Array<R>; capPreviousRecordIds: Array<C> }> {
  const { records, capPreviousRecordIds } = request;
  if (records.length <= limit && capPreviousRecordIds.length <= limit) {
    return [{ records: [...records], capPreviousRecordIds: [...capPreviousRecordIds] }];
  }
  return [
    ...chunk(records, limit).map((r) => ({ records: r, capPreviousRecordIds: [] })),
    ...chunk(capPreviousRecordIds, limit).map((c) => ({ records: [], capPreviousRecordIds: c })),
  ];
}
