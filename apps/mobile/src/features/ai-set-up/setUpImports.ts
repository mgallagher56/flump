import { ChangeKind } from "@flump/api-contract";
import type { ImportBatchListResponse } from "@flump/api-contract";
import type { ImportBatch } from "@flump/finance-engine/imports";

type Listed = ImportBatchListResponse[number];
export type SetUpImport = Pick<Listed, "batchId" | "status" | "stillArriving" | "rows" | "holds"> &
  Pick<Listed, "changeKinds"> & { readonly counts: ImportBatch["counts"] };

export type DoneImports = Readonly<Record<string, "committed" | "expired">>;

export const setUpImports = (
  batches: ReadonlyArray<ImportBatch> | undefined,
  done: DoneImports,
): Array<SetUpImport> =>
  (batches ?? []).map((batch) => ({
    batchId: batch.batchId,
    status: batch.status === "staged" ? (done[batch.batchId] ?? batch.status) : batch.status,
    stillArriving: batch.stillArriving ?? false,
    rows: batch.rows,
    holds: batch.holds ?? null,
    changeKinds: (batch.changeKinds ?? []).flatMap(({ kind, count }) => {
      const known = ChangeKind.safeParse(kind);
      return known.success ? [{ kind: known.data, count }] : [];
    }),
    counts: batch.counts,
  }));

export function savedCounts(
  imports: ReadonlyArray<SetUpImport>,
): { accounts: number; balances: number; other: number } | null {
  const saved = imports.find((batch) => batch.status === "committed")?.counts;
  if (!saved || saved.new === undefined || saved.new === null) {
    return null;
  }
  return {
    accounts: saved.accounts ?? 0,
    balances: saved.new + (saved.overwrite ?? 0),
    other: saved.changes?.saved ?? 0,
  };
}
