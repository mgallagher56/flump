import type { CopyTaxYearRequest } from "@flump/finance-engine/self-assessment";
import type { QueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import type { AppTaxRecord } from "./taxRecords";

type Rows = ReadonlyArray<AppTaxRecord>;
type Copied = CopyTaxYearRequest["records"][number];

export interface CopyYearChoice {
  from: ReadonlyArray<string>;
  endEarlier: boolean;
}

export interface UnansweredCopy {
  idsBefore: Set<string>;
  from: ReadonlyArray<string>;
  endsSent: CopyTaxYearRequest["capPreviousRecordIds"];
  keys: Map<string, string>;
}

interface UnansweredAdd {
  idsBefore: Set<string>;
  body: string;
  key: string;
}

interface Unanswered {
  adds: Map<string, UnansweredAdd>;
  copy: UnansweredCopy | null;
  copied: Set<string>;
}

const byClient = new WeakMap<QueryClient, Unanswered>();

export const unansweredOf = (client: QueryClient): Unanswered => {
  const held = byClient.get(client) ?? { adds: new Map(), copy: null, copied: new Set() };
  byClient.set(client, held);
  return held;
};

export const forgetUnansweredTaxWrites = (client: QueryClient): void => {
  byClient.delete(client);
};

export function samePersonSignedIn(client: QueryClient): () => boolean {
  const held = unansweredOf(client);
  return () => byClient.get(client) === held;
}

export const idsOf = (rows: Rows): Set<string> => new Set(rows.map((row) => row.id));

export function explainNewRecords({ adds, copy }: Unanswered, ids: ReadonlyArray<string>): void {
  for (const id of ids) {
    for (const held of adds.values()) {
      held.idsBefore.add(id);
    }
    copy?.idsBefore.add(id);
  }
}

export function keyFor(keys: Map<string, string>, body: object) {
  const text = JSON.stringify(body);
  const before = keys.get(text);
  const key = before ?? Crypto.randomUUID();
  keys.set(text, key);
  return { key, sentBefore: before !== undefined };
}

type Compared = AppTaxRecord | Copied;

export const figureOf = (r: Pick<AppTaxRecord, "accountId" | "category" | "date">) =>
  JSON.stringify([r.accountId ?? null, r.category, r.date]);

export const valuesOf = (r: Compared) =>
  JSON.stringify([r.source, r.type, r.category, r.name, r.frequency, r.date, Number(r.amount)]);

const endsToSend = (ends: CopyTaxYearRequest["capPreviousRecordIds"], rows: Rows) =>
  ends.filter(({ id, endDate }) =>
    rows.some((row) => row.id === id && (row.endDate === null || row.endDate > endDate)),
  );

export function leftToCopy(
  held: UnansweredCopy,
  adds: Unanswered["adds"],
  request: CopyTaxYearRequest,
  choice: CopyYearChoice,
  rows: Rows,
): { left: CopyTaxYearRequest; unsure: boolean; landedIds: Array<string> } {
  const landed = new Map<string, Array<string>>();
  const landedIds: Array<string> = [];
  const added = rows.filter((row) => !held.idsBefore.has(row.id) && !adds.has(figureOf(row)));
  for (const row of added) {
    landed.set(valuesOf(row), [...(landed.get(valuesOf(row)) ?? []), row.id]);
  }
  const records = request.records.filter((record) => {
    const id = landed.get(valuesOf(record))?.pop();
    if (id !== undefined) {
      landedIds.push(id);
    }
    return id === undefined;
  });
  const endsUnwanted =
    !choice.endEarlier &&
    held.endsSent.some(({ id, endDate }) =>
      rows.some((row) => row.id === id && row.endDate === endDate),
    );
  const otherRecords = JSON.stringify(held.from) !== JSON.stringify(choice.from);
  return {
    left: { records, capPreviousRecordIds: endsToSend(request.capPreviousRecordIds, rows) },
    unsure:
      endsUnwanted ||
      (otherRecords && added.length > 0) ||
      [...landed.values()].some((ids) => ids.length > 0),
    landedIds,
  };
}
