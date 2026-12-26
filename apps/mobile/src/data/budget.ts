/**
 * The saved budget (E12 S5b, plan 9.8b; writes since S10, 9.10b): `GET /budget-entries`, the same
 * `/v1` route web reads, for Home's cards and the Budget tab. The answer is parsed with a loose pick
 * of the contract's own `BudgetEntryListResponse` (older and newer backends, as S5's account
 * reads): unknown fields are ignored, and only what a row means nothing without is required. The
 * engine reads the rest when present (`budgetEntryFromRow`).
 *
 * Writes (S10): `POST`, `PATCH` (with `If-Match`, as web's `updateEntry`) and `DELETE
 * /budget-entries/:id`. Each body is parsed with the contract's strict request schema before it is
 * sent, so a server-owned key (`isPrimaryIncome`, `isDefault`) or one with no column
 * (`contractEndDate`) can never go out. Each answer updates the one cached list.
 */
import { BackendError } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
import {
  BudgetEntryDto,
  CreateBudgetEntryRequest,
  DeleteBudgetEntryResponse,
  etagFor,
  UpdateBudgetEntryRequest,
  UserProfileResponse,
} from "@flump/api-contract";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useApi } from "./ApiProvider";
import { cannotReach, fieldValues, isLocalRow, localRowId, valuesReplaced } from "./outbox";
import type { Outbox } from "./outbox";
import { useOutboxContext } from "./OutboxProvider";
import { queryKeys } from "./queryKeys";
import { writeAnswer } from "./writeAnswer";

/**
 * A budget row: its category, amount, frequency and whether it is income are needed, since the
 * engine would read a missing one as a different figure (no frequency as monthly). The share and
 * the link may be absent: the contract reads rows from before those columns as sole and unlinked,
 * as the engine does. Unknown fields are ignored.
 */
const AppBudgetEntry = BudgetEntryDto.pick({
  id: true,
  category: true,
  name: true,
  amount: true,
  frequency: true,
  isIncome: true,
  isEssential: true,
  ownership: true,
  sharePercent: true,
  linkKind: true,
  linkAccountId: true,
  // When the entry counts, and its later amounts (22 Dec 2026).
  startMonth: true,
  endMonth: true,
  amountChanges: true,
  dueMonths: true,
  oneOff: true,
  paymentDay: true,
  // The row's version, sent back as `If-Match` on an edit (S10).
  updatedAt: true,
})
  .partial()
  .required({ category: true, amount: true, frequency: true, isIncome: true })
  .loose();
export const AppBudgetEntryList = AppBudgetEntry.array();

type BudgetEntries = ReturnType<typeof AppBudgetEntryList.parse>;
/** One saved budget row as the app holds it. */
export type AppBudgetEntry = BudgetEntries[number];

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("No API client");
  }
  return api;
}

export interface BudgetEntriesQuery {
  data?: BudgetEntries;
  error: unknown;
  isFetching: boolean;
  refetch(): unknown;
}

/** The saved budget rows, cached under their one key. */
export function useBudgetEntriesQuery(): BudgetEntriesQuery {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.budgetEntries(),
    queryFn: ({ signal }) =>
      need(api).request("/budget-entries", { schema: AppBudgetEntryList, signal }),
  });
}

/**
 * The profile facts the strip's take-home line is worked out from (`profileFactsFromProfile`),
 * each optional, other fields ignored. Parsed from the check-in's cached profile answer, so there
 * is still one request; kept apart from the check-in's own pick, so a value only these facts hold
 * (a region a newer backend adds) puts only the strip out of step.
 */
const StripProfile = UserProfileResponse.pick({
  annualSalary: true,
  employmentType: true,
  taxRegion: true,
  studentLoanPlans: true,
  pensionPercent: true,
  pensionEmployerPercent: true,
  isSalarySacrifice: true,
  isSalarySacrificeEmployerNi: true,
  monthlyTakeHome: true,
  housingStatus: true,
  monthlyHousingCost: true,
  propertyOwnershipShare: true,
  // Outside the UK take-home pay is typed, never worked out.
  country: true,
})
  .partial()
  .loose();
export type StripProfile = ReturnType<typeof StripProfile.parse>;

/** The strip's profile facts from the cached profile answer, or null when they do not parse. */
export function parseStripProfile(profile: unknown): StripProfile | null {
  const parsed = StripProfile.safeParse(profile ?? {});
  return parsed.success ? parsed.data : null;
}

/**
 * The facts the Budget tab's figures are worked out from: the strip's, the person's own
 * categories, what Breathing room counts and whether entries can be shared, each optional, other fields ignored. From the same cached
 * profile answer, so there is still one request.
 */
const BudgetProfile = StripProfile.extend(
  UserProfileResponse.pick({
    customBudgetCategories: true,
    breathingRoomExcludedAccountIds: true,
    breathingRoomKeptIncomeIds: true,
    partnerMode: true,
  }).partial().shape,
).loose();
export type BudgetProfile = ReturnType<typeof BudgetProfile.parse>;

/** What the Breathing room target saves: a change to it marks that part of the page only. */
export const BREATHING_ROOM_TARGET_FIELDS: ReadonlyArray<string> = ["breathingRoomTargetMonths"];

/** The Budget tab's profile facts from the cached profile answer, or null when they do not parse. */
export function parseBudgetProfile(profile: unknown): BudgetProfile | null {
  const parsed = BudgetProfile.safeParse(profile ?? {});
  return parsed.success ? parsed.data : null;
}

/** A new row: the contract's create body. */
export type NewBudgetEntry = CreateBudgetEntryRequest;
/** What an edit may change: the contract's update body. */
export type BudgetEntryUpdate = UpdateBudgetEntryRequest;

/** Web's `versionEtag`: the `If-Match` for a version, or none when it is missing or not a date. */
function ifMatchFor(updatedAt: string | null | undefined): string | undefined {
  if (typeof updatedAt !== "string" || Number.isNaN(Date.parse(updatedAt))) {
    return undefined;
  }
  return etagFor(updatedAt);
}

/**
 * `POST /budget-entries`. Throws before sending a body the contract refuses, or a BackendError.
 * The caller names the Idempotency-Key: the client's default reads the global
 * `crypto.randomUUID`, which Hermes does not have, so without one the add never left the phone.
 */
export async function createBudgetEntry(
  api: ApiClient | null,
  entry: NewBudgetEntry,
  idempotencyKey: string,
): Promise<AppBudgetEntry> {
  const body = CreateBudgetEntryRequest.parse(entry);
  return need(api).request("/budget-entries", {
    method: "POST",
    body,
    schema: AppBudgetEntry,
    idempotencyKey,
  });
}

/** `PATCH /budget-entries/:id` with the version last read as `If-Match`. */
export async function updateBudgetEntry(
  api: ApiClient | null,
  id: string,
  update: BudgetEntryUpdate,
  updatedAt: string | null | undefined,
): Promise<AppBudgetEntry> {
  const body = UpdateBudgetEntryRequest.parse(update);
  const ifMatch = ifMatchFor(updatedAt);
  return need(api).request(`/budget-entries/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body,
    schema: AppBudgetEntry,
    ...(ifMatch && { ifMatch }),
  });
}

/** `DELETE /budget-entries/:id`. An empty answer is a delete too, as web allows. */
async function deleteBudgetEntry(api: ApiClient | null, id: string): Promise<void> {
  await need(api).request(`/budget-entries/${encodeURIComponent(id)}`, {
    method: "DELETE",
    schema: DeleteBudgetEntryResponse.loose(),
    allowEmpty: true,
  });
}

/**
 * How a write ended: saved (Flump has it, and the answer is in the cached list), kept (kept on the
 * phone and shown, to send when Flump answers: offline, or Flump could not be reached), conflict
 * (the row changed somewhere else: nothing saved, the list read again, 412) or failed (nothing
 * changed).
 */
export type BudgetWriteResult = "saved" | "kept" | "conflict" | "failed";

/** The one cached list every write updates. */
const key = queryKeys.budgetEntries();

export async function setBudgetRows(
  queryClient: QueryClient,
  change: (rows: BudgetEntries) => BudgetEntries,
): Promise<void> {
  await writeAnswer<BudgetEntries>(queryClient, key, (rows) => change(rows ?? []));
  queryClient.invalidateQueries({ queryKey: queryKeys.householdBudget() }).catch(() => undefined);
}

export const isConflict = (error: unknown) => error instanceof BackendError && error.status === 412;

export interface BudgetWrites {
  /** `idempotencyKey`: one per add the person makes, the same on its retries. */
  add: (entry: NewBudgetEntry, idempotencyKey: string) => Promise<BudgetWriteResult>;
  update(id: string, update: BudgetEntryUpdate): Promise<BudgetWriteResult>;
  remove(id: string): Promise<BudgetWriteResult>;
}

/**
 * The Budget tab's three writes. Each answer is written into the one cached list, so the figures,
 * Home's cards and the next screen follow at once. A 412 reads the list again, so the next try
 * sends the current version (web's `updateEntry`); the caller keeps what was typed.
 *
 * Offline (11 December 2026) an add or a change is kept on the phone and shown at once, and sent
 * when Flump answers again (`outbox.ts`); so is one made online that cannot reach Flump (`cannotReach`).
 * A delete still needs a connection, except of a row added
 * offline and not sent yet, which is simply not sent.
 */
export function useBudgetWrites(): BudgetWrites {
  const api = useApi();
  const queryClient = useQueryClient();
  const outbox = useOutboxContext();
  const later = outbox?.offline ? outbox.outbox : null;
  const setRows = useCallback(
    (change: (rows: BudgetEntries) => BudgetEntries) => setBudgetRows(queryClient, change),
    [queryClient],
  );
  // A save that failed may still have been stored, so the rows are read again behind the message.
  const readAgain = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: key }).catch(() => undefined);
  }, [queryClient]);
  const add = useCallback(
    async (entry: NewBudgetEntry, idempotencyKey: string): Promise<BudgetWriteResult> => {
      // Kept under the add's own key; `sentAt` when a send already left the phone, so it is
      // replayed under that key and never saved twice.
      const keep = async (queue: Outbox, sentAt?: number): Promise<BudgetWriteResult> => {
        try {
          await queue.add({
            id: idempotencyKey,
            kind: "budget.add",
            target: localRowId(idempotencyKey),
            body: CreateBudgetEntryRequest.parse(entry),
            idempotencyKey,
            ...(sentAt !== undefined && { sentAt }),
          });
          return "kept";
        } catch {
          return "failed";
        }
      };
      if (later) {
        return keep(later);
      }
      const sentAt = Date.now();
      try {
        const created = await createBudgetEntry(api, entry, idempotencyKey);
        // Read again after a failed try, the row may be here already.
        await setRows((rows) => [...rows.filter((row) => row.id !== created.id), created]);
        return "saved";
      } catch (error) {
        // Flump could not be reached (the network may be up): kept to send when it answers.
        if (outbox && cannotReach(error)) {
          return keep(outbox.outbox, sentAt);
        }
        readAgain();
        return "failed";
      }
    },
    [api, later, outbox, readAgain, setRows],
  );
  const update = useCallback(
    async (id: string, change: BudgetEntryUpdate): Promise<BudgetWriteResult> => {
      const current = queryClient.getQueryData<BudgetEntries>(key)?.find((row) => row.id === id);
      // A row added offline and not yet given its id, or one with a change still waiting, takes
      // this change in turn behind it, online too: never sent under a local id, never overtaking.
      const queue =
        later ?? (outbox && (isLocalRow(id) || outbox.outbox.waitsFor(id)) ? outbox.outbox : null);
      // Sent with the version read, so a change whose answer was lost merges as already there.
      const keep = async (into: Outbox): Promise<BudgetWriteResult> => {
        try {
          const body = UpdateBudgetEntryRequest.parse(change);
          await into.update({
            kind: "budget.update",
            target: id,
            body,
            base: valuesReplaced(fieldValues(current), body),
            version: current?.updatedAt ?? null,
          });
          return "kept";
        } catch {
          return "failed";
        }
      };
      if (queue) {
        const result = await keep(queue);
        if (result === "kept" && !later) {
          void queue.flush();
        }
        return result;
      }
      try {
        const saved = await updateBudgetEntry(api, id, change, current?.updatedAt);
        await setRows((rows) => rows.map((row) => (row.id === id ? saved : row)));
        return "saved";
      } catch (error) {
        if (outbox && cannotReach(error)) {
          return keep(outbox.outbox);
        }
        if (!isConflict(error)) {
          readAgain();
          return "failed";
        }
        await queryClient.invalidateQueries({ queryKey: key }).catch(() => undefined);
        return "conflict";
      }
    },
    [api, later, outbox, queryClient, readAgain, setRows],
  );
  const remove = useCallback(
    async (id: string): Promise<BudgetWriteResult> => {
      const waitingAdd = outbox?.outbox
        .getState()
        .edits.find((edit) => edit.kind === "budget.add" && edit.target === id);
      if (waitingAdd) {
        const neverSaved =
          waitingAdd.sentAt === undefined ||
          waitingAdd.check?.reason === "refused" ||
          waitingAdd.check?.reason === "gone";
        if (!neverSaved || outbox?.outbox.isSending(waitingAdd.id)) {
          // It may be with Flump already, under an id this phone does not know yet: deleting it
          // waits until its answer is in (or the person has said whether it was added).
          return "failed";
        }
        // Never saved: dropping it is the whole delete, online or not.
        const dropped = await outbox?.outbox.discard(waitingAdd.id);
        return dropped === true ? "saved" : "failed";
      }
      if (later || isLocalRow(id)) {
        return "failed";
      }
      try {
        await deleteBudgetEntry(api, id);
      } catch {
        // The row stays: the server still has it.
        return "failed";
      }
      // A change to it still waiting has nothing left to change.
      await outbox?.outbox.forget(id);
      await setRows((rows) => rows.filter((row) => row.id !== id));
      return "saved";
    },
    [api, later, outbox, setRows],
  );
  return { add, update, remove };
}
