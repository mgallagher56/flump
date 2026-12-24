import type { CopyTaxYearRequest } from "@flump/finance-engine/self-assessment";
import type { QueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import type { AppTaxRecord } from "./taxRecords";

type Rows = ReadonlyArray<AppTaxRecord>;
type Copied = CopyTaxYearRequest["records"][number];

interface UnansweredCopy {
  idsBefore: ReadonlySet<string>;
  asked: Array<Copied>;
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

const kindOf = (r: Compared) => JSON.stringify([r.source, r.type, r.category]);
const valuesOf = (r: Compared) =>
  JSON.stringify([kindOf(r), r.name, r.frequency, r.date, Number(r.amount)]);

export function leftToCopy(
  { idsBefore, asked }: UnansweredCopy,
  request: CopyTaxYearRequest,
  rows: Rows,
): { left: CopyTaxYearRequest; unsure: boolean } {
  const landed = new Map<string, Array<AppTaxRecord>>();
  for (const row of rows) {
    if (!idsBefore.has(row.id)) {
      landed.set(valuesOf(row), [...(landed.get(valuesOf(row)) ?? []), row]);
    }
  }
  const records = request.records.filter((r) => landed.get(valuesOf(r))?.pop() === undefined);
  const kinds = new Set(asked.map(kindOf));
  return {
    left: {
      records,
      capPreviousRecordIds: request.capPreviousRecordIds.filter(({ id, endDate }) =>
        rows.some((row) => row.id === id && (row.endDate === null || row.endDate > endDate)),
      ),
    },
    unsure: [...landed.values()].flat().some((row) => kinds.has(kindOf(row))),
  };
}
