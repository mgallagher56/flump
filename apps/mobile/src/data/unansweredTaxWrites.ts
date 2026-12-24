import type { CopyTaxYearRequest } from "@flump/finance-engine/self-assessment";
import type { QueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import type { AppTaxRecord } from "./taxRecords";

type Rows = ReadonlyArray<AppTaxRecord>;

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
  tried: Set<string>;
  body: string;
  key: string;
}

interface UnansweredTypedAdd {
  idsBefore: Set<string>;
  tried: Set<string>;
  keys: Map<string, string>;
}

interface Unanswered {
  adds: Map<string, UnansweredAdd>;
  typed: Map<string, UnansweredTypedAdd>;
  copy: UnansweredCopy | null;
  copied: Set<string>;
  beforeEdits: Map<string, AppTaxRecord>;
  answered: Set<string>;
  endsDone: Set<string>;
}

const byClient = new WeakMap<QueryClient, Unanswered>();

export const unansweredOf = (client: QueryClient): Unanswered => {
  const held = byClient.get(client) ?? {
    adds: new Map(),
    typed: new Map(),
    copy: null,
    copied: new Set(),
    beforeEdits: new Map(),
    answered: new Set(),
    endsDone: new Set(),
  };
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

const idsOf = (rows: Rows): Set<string> => new Set(rows.map((row) => row.id));

export const idsKnown = ({ answered }: Unanswered, rows: Rows): Set<string> =>
  new Set([...idsOf(rows), ...answered]);

export function explainNewRecords(
  { adds, typed, copy, answered }: Unanswered,
  ids: ReadonlyArray<string>,
): void {
  for (const id of ids) {
    answered.add(id);
    for (const held of [...adds.values(), ...typed.values()]) {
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

type Compared = Pick<
  AppTaxRecord,
  "source" | "type" | "category" | "name" | "frequency" | "date"
> & { amount: number | string; accountId?: string | null };

export const figureOf = (r: Pick<AppTaxRecord, "accountId" | "category" | "date">) =>
  JSON.stringify([r.accountId ?? null, r.category, r.date]);

export const valuesOf = (r: Compared) =>
  JSON.stringify([r.source, r.type, r.category, r.name, r.frequency, r.date, Number(r.amount)]);

export const triedAs = (r: Compared) => JSON.stringify([valuesOf(r), r.accountId ?? null]);

export const beforeEdits = (unanswered: Unanswered, rows: Rows): Array<AppTaxRecord> =>
  rows.map((row) => unanswered.beforeEdits.get(row.id) ?? row);

export const landedTypedAdd = (held: UnansweredTypedAdd, rows: Rows) =>
  rows.find((row) => !held.idsBefore.has(row.id) && held.tried.has(triedAs(row)));

export const isTypedAdd = ({ typed, copied }: Unanswered, row: AppTaxRecord): boolean =>
  !copied.has(valuesOf(row)) &&
  [...typed.values()].some((held) => landedTypedAdd(held, [row]) !== undefined);

export const endOf = ({ id, endDate }: { id: string; endDate: string }) => `${id} ${endDate}`;

const endsToSend = (ends: CopyTaxYearRequest["capPreviousRecordIds"], rows: Rows) =>
  ends.filter(({ id, endDate }) =>
    rows.some((row) => row.id === id && (row.endDate === null || row.endDate > endDate)),
  );

export function leftToCopy(
  held: UnansweredCopy,
  unanswered: Unanswered,
  request: CopyTaxYearRequest,
  choice: CopyYearChoice,
  rows: Rows,
): { left: CopyTaxYearRequest; unsure: boolean; landedIds: Array<string> } {
  const landed = new Map<string, Array<string>>();
  const landedIds: Array<string> = [];
  const added = beforeEdits(unanswered, rows).filter(
    (row) => !held.idsBefore.has(row.id) && !unanswered.adds.has(figureOf(row)),
  );
  const isUnexplained = (row: AppTaxRecord) => !isTypedAdd(unanswered, row);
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
    held.endsSent.some(
      ({ id, endDate }) =>
        !unanswered.endsDone.has(endOf({ id, endDate })) &&
        rows.some((row) => row.id === id && row.endDate === endDate),
    );
  const otherRecords = JSON.stringify(held.from) !== JSON.stringify(choice.from);
  return {
    left: { records, capPreviousRecordIds: endsToSend(request.capPreviousRecordIds, rows) },
    unsure:
      endsUnwanted ||
      (otherRecords && added.some(isUnexplained)) ||
      added.some((row) => landed.get(valuesOf(row))?.includes(row.id) && isUnexplained(row)),
    landedIds,
  };
}
