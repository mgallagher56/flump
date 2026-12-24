import type { CopyTaxYearRequest } from "@flump/finance-engine/self-assessment";
import type { QueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import type { AppTaxRecord } from "./taxRecords";

interface UnansweredCopy {
  request: CopyTaxYearRequest;
  idsBefore: ReadonlySet<string>;
  partKeys: Array<string>;
}

interface Unanswered {
  adds: Map<string, string>;
  copies: Map<string, UnansweredCopy>;
}

const byClient = new WeakMap<QueryClient, Unanswered>();

const unansweredOf = (client: QueryClient): Unanswered => {
  const held = byClient.get(client) ?? { adds: new Map(), copies: new Map() };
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

export function sameAddAgain(client: QueryClient, record: object) {
  const { adds } = unansweredOf(client);
  const body = JSON.stringify(record);
  const again = adds.has(body);
  const newKey = () => {
    const key = Crypto.randomUUID();
    adds.set(body, key);
    return key;
  };
  return { key: adds.get(body) ?? newKey(), again, newKey, answered: () => adds.delete(body) };
}

const whatIsCopied = ({ records }: CopyTaxYearRequest) =>
  JSON.stringify(records.map(({ endDate: _changesOnceCopied, ...record }) => record));

export function sameCopyAgain(
  client: QueryClient,
  request: CopyTaxYearRequest,
  listed: ReadonlyArray<AppTaxRecord>,
) {
  const { copies } = unansweredOf(client);
  const what = whatIsCopied(request);
  const before = copies.get(what) ?? null;
  const start = (): UnansweredCopy => {
    const copy = { request, idsBefore: new Set(listed.map((row) => row.id)), partKeys: [] };
    copies.set(what, copy);
    return copy;
  };
  return {
    before,
    held: () => copies.get(what) ?? null,
    start,
    answered: () => copies.delete(what),
  };
}

export const keyOfPart = (copy: UnansweredCopy, part: number): string =>
  (copy.partKeys[part] ??= Crypto.randomUUID());

const fingerprint = (r: AppTaxRecord | CopyTaxYearRequest["records"][number]) =>
  JSON.stringify([r.name, r.source, r.type, r.category, r.frequency, r.date, Number(r.amount)]);

export function copyLanded(
  { request, idsBefore }: UnansweredCopy,
  rows: ReadonlyArray<AppTaxRecord>,
): boolean {
  const added = rows.flatMap((row) => (idsBefore.has(row.id) ? [] : [fingerprint(row)]));
  return request.records.every((record) => {
    const at = added.indexOf(fingerprint(record));
    return at >= 0 && added.splice(at, 1).length === 1;
  });
}

export const endsStillToSend = (
  { request }: UnansweredCopy,
  rows: ReadonlyArray<AppTaxRecord>,
): CopyTaxYearRequest["capPreviousRecordIds"] =>
  request.capPreviousRecordIds.filter(({ id, endDate }) =>
    rows.some((row) => row.id === id && (row.endDate === null || row.endDate > endDate)),
  );
