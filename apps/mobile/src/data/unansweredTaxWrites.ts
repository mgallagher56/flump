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
  idsBefore: ReadonlySet<string>;
  request: CopyTaxYearRequest;
  choice: CopyYearChoice;
  keys: Map<string, string>;
}

interface UnansweredAdd {
  idsBefore: ReadonlySet<string>;
  body: string;
  key: string;
}

interface Unanswered {
  adds: Map<string, UnansweredAdd>;
  copy: UnansweredCopy | null;
}

const byClient = new WeakMap<QueryClient, Unanswered>();

export const unansweredOf = (client: QueryClient): Unanswered => {
  const held = byClient.get(client) ?? { adds: new Map(), copy: null };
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

export const idsOf = (rows: Rows): ReadonlySet<string> => new Set(rows.map((row) => row.id));

export function keyFor(keys: Map<string, string>, body: object) {
  const text = JSON.stringify(body);
  const before = keys.get(text);
  const key = before ?? Crypto.randomUUID();
  keys.set(text, key);
  return { key, sentBefore: before !== undefined };
}

type Compared = AppTaxRecord | Copied;

const valuesOf = (r: Compared) =>
  JSON.stringify([r.source, r.type, r.category, r.name, r.frequency, r.date, Number(r.amount)]);

const endsToSend = (ends: CopyTaxYearRequest["capPreviousRecordIds"], rows: Rows) =>
  ends.filter(({ id, endDate }) =>
    rows.some((row) => row.id === id && (row.endDate === null || row.endDate > endDate)),
  );

export function leftToCopy(
  held: UnansweredCopy,
  request: CopyTaxYearRequest,
  choice: CopyYearChoice,
  rows: Rows,
): { left: CopyTaxYearRequest; unsure: boolean } {
  const landed = new Map<string, number>();
  for (const row of rows) {
    if (!held.idsBefore.has(row.id)) {
      landed.set(valuesOf(row), (landed.get(valuesOf(row)) ?? 0) + 1);
    }
  }
  const records = request.records.filter((record) => {
    const there = landed.get(valuesOf(record)) ?? 0;
    landed.set(valuesOf(record), Math.max(0, there - 1));
    return there === 0;
  });
  const { capPreviousRecordIds: heldEnds } = held.request;
  const endsUnwanted =
    held.choice.endEarlier &&
    !choice.endEarlier &&
    endsToSend(heldEnds, rows).length < heldEnds.length;
  const otherRecords = JSON.stringify(held.choice.from) !== JSON.stringify(choice.from);
  return {
    left: { records, capPreviousRecordIds: endsToSend(request.capPreviousRecordIds, rows) },
    unsure:
      endsUnwanted ||
      (otherRecords && rows.some((row) => !held.idsBefore.has(row.id))) ||
      [...landed.values()].some((n) => n > 0),
  };
}
