/**
 * The fixture server's tax records (E12 S13): `GET /v1/tax-records` a page at a time with
 * `X-Next-Cursor`, and the three writes the app sends, each body parsed with the contract's strict
 * schema first and an edit checked against `If-Match`, as the backend does. Pure functions over a
 * list; the server keeps the list until a reset.
 */
import { randomUUID } from "node:crypto";
import {
  CreateTaxRecordRequest,
  etagFor,
  TaxRecordDto,
  UpdateTaxRecordRequest,
} from "@flump/api-contract";

/**
 * Rows per page. Small on purpose, so a household of two records takes two pages and every flow
 * reads past the first `X-Next-Cursor`, as the app must against a real backend's longer lists.
 */
const TAX_RECORD_PAGE_SIZE = 1;

/** A seeded record: the fields a household names; the rest are the backend's defaults. */
export interface TaxRecordSeed {
  name: string;
  source: TaxRecordDto["source"];
  type: TaxRecordDto["type"];
  category: string;
  amount: number;
  frequency: TaxRecordDto["frequency"];
  date: string;
}

/** The household's records as `GET /tax-records` answers them, with ids made now. */
export function seedTaxRecords(
  userId: string,
  at: Date,
  seeds: ReadonlyArray<TaxRecordSeed>,
): Array<TaxRecordDto> {
  const iso = at.toISOString();
  return seeds.map((s) =>
    TaxRecordDto.parse({
      ...s,
      id: randomUUID(),
      userId,
      endDate: null,
      notes: null,
      receiptFilename: null,
      receiptMimeType: null,
      accountId: null,
      hasReceipt: false,
      createdAt: iso,
      updatedAt: iso,
    }),
  );
}

/** One page from `cursor` (the index of its first row), and the next page's cursor or null. */
export function taxRecordPage(
  rows: ReadonlyArray<TaxRecordDto>,
  cursor: string | null,
): { status: 200; data: Array<TaxRecordDto>; nextCursor: string | null } | { status: 400 } {
  const start = cursor === null ? 0 : Number(cursor);
  if (!Number.isInteger(start) || start < 0 || start > rows.length) {
    return { status: 400 };
  }
  const end = start + TAX_RECORD_PAGE_SIZE;
  return {
    status: 200,
    data: rows.slice(start, end),
    nextCursor: end < rows.length ? String(end) : null,
  };
}

export type TaxWriteResult =
  | { status: 200; rows: Array<TaxRecordDto>; body: unknown }
  | { status: 400; issues: Array<{ path: string; code: string; message: string }> }
  | { status: 404 }
  | { status: 412 };

const issuesOf = (error: {
  issues: ReadonlyArray<{ path: Array<PropertyKey>; code: string; message: string }>;
}) =>
  error.issues.map((i) => ({
    path: ["body", ...i.path.map(String)].join("."),
    code: i.code,
    message: i.message,
  }));

/** `POST /tax-records`: the strict body, then the saved row with the backend's defaults. */
export function createTaxRecord(
  rows: ReadonlyArray<TaxRecordDto>,
  raw: unknown,
  userId: string,
  at: Date,
): TaxWriteResult {
  const parsed = CreateTaxRecordRequest.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, issues: issuesOf(parsed.error) };
  }
  const body = parsed.data;
  const iso = at.toISOString();
  const row = TaxRecordDto.parse({
    id: randomUUID(),
    userId,
    type: body.type,
    source: body.source,
    category: body.category,
    name: body.name,
    amount: body.amount,
    frequency: body.frequency ?? "one-off",
    date: body.date,
    endDate: body.endDate ?? null,
    notes: body.notes ?? null,
    receiptFilename: null,
    receiptMimeType: null,
    accountId: body.accountId ?? null,
    hasReceipt: false,
    createdAt: iso,
    updatedAt: iso,
  });
  return { status: 200, rows: [...rows, row], body: row };
}

/** `PATCH /tax-records/:id`: the strict body, the row, then the version in If-Match when sent. */
export function updateTaxRecord(
  rows: ReadonlyArray<TaxRecordDto>,
  id: string,
  raw: unknown,
  ifMatch: string | undefined,
  at: Date,
): TaxWriteResult {
  const parsed = UpdateTaxRecordRequest.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, issues: issuesOf(parsed.error) };
  }
  const current = rows.find((r) => r.id === id);
  if (!current) {
    return { status: 404 };
  }
  if (ifMatch !== undefined && ifMatch !== etagFor(current.updatedAt)) {
    return { status: 412 };
  }
  const { receiptData: _bytes, ...fields } = parsed.data;
  const next = TaxRecordDto.parse({
    ...current,
    ...Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)),
    // A new version, always later than the last, as the backend's updatedAt.
    updatedAt: new Date(Math.max(at.getTime(), Date.parse(current.updatedAt) + 1)).toISOString(),
  });
  return { status: 200, rows: rows.map((r) => (r.id === id ? next : r)), body: next };
}

/** `DELETE /tax-records/:id`: `{ success: true }`, 404 for an unknown row. */
export function deleteTaxRecord(rows: ReadonlyArray<TaxRecordDto>, id: string): TaxWriteResult {
  if (!rows.some((r) => r.id === id)) {
    return { status: 404 };
  }
  return { status: 200, rows: rows.filter((r) => r.id !== id), body: { success: true } };
}
