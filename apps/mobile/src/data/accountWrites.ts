/**
 * Adding, changing and deleting an account (E12 S8, plan 9.9b), the same `/v1` routes web's two
 * accounts actions call: `POST /accounts`, `POST /accounts/mortgage-with-property`,
 * `PATCH /accounts/:id` and `DELETE /accounts/:id`. Each body is parsed with the contract's strict
 * request schema before it is sent, so a body the backend would refuse never leaves the phone, and
 * each answer is read loosely, as S6 reads the list: a field a newer backend adds, or an older one
 * leaves out, never turns a save that landed into a failure.
 *
 * After any of them the accounts, their months and the check-in months are read again, so the
 * list, the account page, Home's hero and the two-figure strip show the change at once.
 */
import { BackendError, isAreaClosed, savedNothing, saveRefusalOf } from "@flump/api-client";
import type { ApiClient, BackendErrorKind } from "@flump/api-client";
import {
  AccountDto,
  CreateAccountRequest,
  CreateMortgageWithPropertyRequest,
  CreateMortgageWithPropertyResponse,
  DeleteAccountResponse,
  DeleteHomePairRequest,
  DeleteHomePairResponse,
  SaveHomePairRequest,
  SaveHomePairResponse,
  UpdateAccountRequest,
} from "@flump/api-contract";
import { saveHomeForm, saveNewAccount } from "@flump/finance-engine/account-form";
import type {
  AccountFormState,
  AddedAccount,
  HomeFormState,
  HomeFormTry,
  HomePair,
  HomePairAccount,
  HomePairBody,
  SaveAnswer,
  SettledSave,
} from "@flump/finance-engine/account-form";
import { useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { useApi } from "./ApiProvider";
import { cannotReach, fieldValues, valuesReplaced } from "./outbox";
import { useOutboxContext } from "./OutboxProvider";
import { ifMatchFor } from "./profile";
import { queryKeys } from "./queryKeys";

/** A saved account as an answer, read loosely: only its id is needed. */
const SavedAccount = AccountDto.partial().required({ id: true }).loose();
/** Both saved accounts, each read as loosely as one. */
const SavedPair = CreateMortgageWithPropertyResponse.extend({
  mortgage: SavedAccount,
  property: SavedAccount,
}).loose();
const Deleted = DeleteAccountResponse.loose();
/** The pair and any other mortgages as saved, each row read as loosely as one account. */
const SavedHomePair = SaveHomePairResponse.extend({
  property: SavedAccount.nullable(),
  mortgage: SavedAccount.nullable(),
  otherMortgages: SavedAccount.array().optional(),
}).loose();
type SavedRow = ReturnType<typeof SavedAccount.parse>;
const DeletedPair = DeleteHomePairResponse.loose();

/**
 * How a write ended. `conflict`: refused with 412 because the account changed somewhere else, so
 * nothing was saved and the accounts are read again. `failed`: nothing changed, with the kind of
 * failure for web's words. `invalid`: the contract refused the body, so nothing was sent.
 */
export type AccountWriteResult =
  /** `id`: the new account's, after an add. */
  | { status: "saved"; id?: string }
  /** Kept on the phone and shown, to send when Flump answers (offline, or it could not be reached). */
  | { status: "kept" }
  | { status: "conflict" }
  /** `refused`: outright, so nothing was written. Left out when it may have saved. */
  | { status: "failed"; kind: BackendErrorKind | "area-closed" | "unknown"; refused?: true }
  | { status: "invalid" };

/** Whether a save that did not go through may have landed all the same. */
export const mayHaveSaved = (result: { status: string; refused?: true }): boolean =>
  result.status === "failed" && !result.refused;

/** A save of the combined home form, with the tries before it whose answer was lost. */
interface HomeSaveInput {
  body: HomePairBody;
  current: HomeFormState;
  tries: ReadonlyArray<HomeFormTry>;
  key: string;
}

/** What the add form holds, and held at each earlier save with this key. */
interface NewAccountInput {
  current: AccountFormState;
  tries: ReadonlyArray<AccountFormState>;
  key: string;
}

/** `savedEarlier`: an earlier try had saved, and the form cannot carry on from it. */
type FormSaveResult = AccountWriteResult | { status: "savedEarlier" };

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("No API client");
  }
  return api;
}

/** `POST /accounts`: the account added, and whether an earlier request with this key added it. */
async function sendAccount(
  api: ApiClient | null,
  body: unknown,
  idempotencyKey: string | undefined,
): Promise<SaveAnswer<AddedAccount>> {
  let replayed = false;
  const saved = await need(api).request("/accounts", {
    method: "POST",
    body: CreateAccountRequest.parse(body),
    schema: SavedAccount,
    idempotencyKey,
    onReplayed: () => {
      replayed = true;
    },
  });
  return { saved, replayed };
}

/** `POST /accounts`. A retry with the same key and body never adds twice. */
export async function postAccount(
  api: ApiClient | null,
  body: unknown,
  idempotencyKey: string,
): Promise<string> {
  return (await sendAccount(api, body, idempotencyKey)).saved.id;
}

/** `POST /accounts/mortgage-with-property`: both added and linked in one transaction. */
export async function postMortgageWithProperty(
  api: ApiClient | null,
  body: unknown,
  idempotencyKey: string,
): Promise<void> {
  await need(api).request("/accounts/mortgage-with-property", {
    method: "POST",
    body: CreateMortgageWithPropertyRequest.parse(body),
    schema: SavedPair,
    idempotencyKey,
  });
}

/** `PATCH /accounts/:id` with `If-Match` for the version read, as web's `versionField`. */
export async function patchAccount(
  api: ApiClient | null,
  id: string,
  body: unknown,
  updatedAt: string | null | undefined,
): Promise<void> {
  const ifMatch = ifMatchFor(updatedAt);
  await need(api).request(`/accounts/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: UpdateAccountRequest.parse(body),
    schema: SavedAccount,
    ...(ifMatch && { ifMatch }),
  });
}

const pairRow = (account: SavedRow, type: "Property" | "Mortgage"): HomePairAccount => ({
  ...account,
  type,
});

/**
 * `POST /accounts/home-pair`: a home and its mortgage saved together from the combined home form,
 * in one transaction, each saved row at the version the form read (in the body).
 */
export async function postHomePair(
  api: ApiClient | null,
  body: unknown,
  idempotencyKey: string | undefined,
): Promise<SaveAnswer<HomePair>> {
  let replayed = false;
  const saved = await need(api).request("/accounts/home-pair", {
    method: "POST",
    body: SaveHomePairRequest.parse(body),
    schema: SavedHomePair,
    idempotencyKey,
    onReplayed: () => {
      replayed = true;
    },
  });
  const pair = {
    property: saved.property && pairRow(saved.property, "Property"),
    mortgage: saved.mortgage && pairRow(saved.mortgage, "Mortgage"),
    ...(saved.otherMortgages && {
      otherMortgages: saved.otherMortgages.map((m) => pairRow(m, "Mortgage")),
    }),
  };
  return { saved: pair, replayed };
}

/**
 * Runs a form's save, which settles an earlier try whose answer was lost (`settled-save.ts`). After
 * any save that may have landed the accounts are read again, so one that did save shows.
 */
async function settleForm(
  save: () => Promise<SettledSave>,
  queryClient: QueryClient,
  savedId: () => string | undefined = () => undefined,
): Promise<FormSaveResult> {
  let savedEarlier = false;
  const result = await settle(async () => {
    const saved = await save();
    if (saved.status === "savedEarlier") {
      savedEarlier = true;
    } else if (saved.status === "failed") {
      throw saved.error;
    }
    return savedId();
  }, queryClient);
  if (savedEarlier) {
    return { status: "savedEarlier" };
  }
  if (result.status === "failed") {
    void invalidateAccounts(queryClient).catch(() => undefined);
  }
  return result;
}

/** Saves the combined home form (`saveHomeForm`). */
const sendHomeForm = (
  api: ApiClient | null,
  queryClient: QueryClient,
  input: HomeSaveInput,
): Promise<FormSaveResult> =>
  settleForm(
    () =>
      saveHomeForm({
        ...input,
        send: (body, key) => postHomePair(api, body, key),
        refusalOf: saveRefusalOf,
      }),
    queryClient,
  );

/** Adds an account from its form (`saveNewAccount`). */
const sendNewAccount = (
  api: ApiClient | null,
  queryClient: QueryClient,
  input: NewAccountInput,
): Promise<FormSaveResult> => {
  let id: string | undefined;
  return settleForm(
    () =>
      saveNewAccount({
        ...input,
        send: async (body, key) => {
          const answer = await sendAccount(api, body, key);
          id = answer.saved.id;
          return answer;
        },
        update: (account, body) => patchAccount(api, account.id, body, account.updatedAt),
        refusalOf: saveRefusalOf,
      }),
    queryClient,
    () => id,
  );
};

/** `POST /accounts/home-pair/delete`: the rows named, with their balance history, together. */
export async function postDeleteHomePair(api: ApiClient | null, body: unknown): Promise<void> {
  await need(api).request("/accounts/home-pair/delete", {
    method: "POST",
    body: DeleteHomePairRequest.parse(body),
    schema: DeletedPair,
  });
}

/** `DELETE /accounts/:id`: the account and its balance history. */
export async function deleteAccountById(api: ApiClient | null, id: string): Promise<void> {
  await need(api).request(`/accounts/${encodeURIComponent(id)}`, {
    method: "DELETE",
    schema: Deleted,
  });
}

/** The reads an account write changes. */
function invalidateAccounts(queryClient: QueryClient): Promise<void> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.accounts() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.accountDetails() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.checkIns() }),
  ]).then(() => undefined);
}

/**
 * Takes a deleted account and its months out of the cached reads as soon as the delete lands, so
 * the list never shows it while it is read again (S8 device check: the old row stayed for up to a
 * second). Only after the backend confirms: taken out before, the edit form would lose the account
 * it is showing, and a failed delete would need putting back.
 */
function dropAccount(queryClient: QueryClient, id: string): void {
  queryClient.setQueryData<ReadonlyArray<{ id: string }>>(queryKeys.accounts(), (rows) =>
    rows?.filter((row) => row.id !== id),
  );
  queryClient.setQueryData<ReadonlyArray<{ accountId: string }>>(
    queryKeys.accountDetails(),
    (rows) => rows?.filter((row) => row.accountId !== id),
  );
}

/** Runs a write and says how it ended; never rejects. */
async function settle(
  write: () => Promise<string | undefined> | Promise<void>,
  queryClient: QueryClient,
  { awaitRefresh = true, landed }: { awaitRefresh?: boolean; landed?: () => void } = {},
): Promise<AccountWriteResult> {
  let id: string | undefined;
  try {
    id = (await write()) ?? undefined;
  } catch (error) {
    if (error instanceof BackendError) {
      if (error.status === 412) {
        // The saved account is read again, so the form's next save sends its version.
        await invalidateAccounts(queryClient).catch(() => undefined);
        return { status: "conflict" };
      }
      const kind = isAreaClosed(error) ? "area-closed" : error.kind;
      return savedNothing(error)
        ? { status: "failed", kind, refused: true }
        : { status: "failed", kind };
    }
    // The contract refused the body before anything was sent.
    if (error instanceof Error && error.name === "ZodError") {
      return { status: "invalid" };
    }
    return { status: "failed", kind: "unknown" };
  }
  landed?.();
  // A failed refresh keeps what is on screen; the save itself landed. After a delete the screen
  // leaves first: waiting would show the deleted account as not found for a moment.
  const refresh = invalidateAccounts(queryClient).catch(() => undefined);
  if (awaitRefresh) {
    await refresh;
  }
  return id ? { status: "saved", id } : { status: "saved" };
}

export interface AccountWrites {
  saveNewAccount(input: NewAccountInput): Promise<FormSaveResult>;
  createMortgageWithProperty(body: unknown, idempotencyKey: string): Promise<AccountWriteResult>;
  update(
    id: string,
    body: unknown,
    updatedAt: string | null | undefined,
  ): Promise<AccountWriteResult>;
  /**
   * Closes the account, or opens it again. Sent now or not at all, never kept to send later: it
   * sets the balance, this month's figure and a linked budget line to £0 together on the server.
   */
  setClosed(
    id: string,
    closed: boolean,
    updatedAt: string | null | undefined,
  ): Promise<AccountWriteResult>;
  remove(id: string): Promise<AccountWriteResult>;
  saveHomePair(input: HomeSaveInput): Promise<FormSaveResult>;
  /** Deletes the rows named; `ids` are taken out of the cached reads once it lands. */
  removeHomePair(
    body: { propertyId?: string; mortgageIds?: Array<string> },
    ids: ReadonlyArray<string>,
  ): Promise<AccountWriteResult>;
}

/**
 * Offline (11 December 2026): a change to an account is kept on the phone, shown at once and sent
 * when Flump answers again (`outbox.ts`). Adds and deletes still need a connection.
 */
async function updateLater(
  outbox: NonNullable<ReturnType<typeof useOutboxContext>>["outbox"],
  queryClient: QueryClient,
  id: string,
  body: unknown,
  updatedAt: string | null | undefined,
): Promise<AccountWriteResult> {
  const parsed = UpdateAccountRequest.safeParse(body);
  if (!parsed.success) {
    return { status: "invalid" };
  }
  const current = queryClient
    .getQueryData<ReadonlyArray<{ id: string }>>(queryKeys.accounts())
    ?.find((row) => row.id === id);
  try {
    await outbox.update({
      kind: "account.update",
      target: id,
      body: parsed.data,
      base: valuesReplaced(fieldValues(current), parsed.data),
      version: updatedAt ?? null,
    });
    return { status: "kept" };
  } catch {
    return { status: "failed", kind: "unknown" };
  }
}

/** The writes, each reading the accounts again once it lands. */
export function useAccountWrites(): AccountWrites {
  const api = useApi();
  const queryClient = useQueryClient();
  const outbox = useOutboxContext();
  const later = outbox?.offline ? outbox.outbox : null;
  return useMemo(() => {
    const updateAccount: AccountWrites["update"] = async (id, body, updatedAt) => {
      if (later) {
        return updateLater(later, queryClient, id, body, updatedAt);
      }
      if (outbox?.outbox.waitsFor(id)) {
        // A change made offline still waits for this account: this one goes in turn behind it.
        const result = await updateLater(outbox.outbox, queryClient, id, body, updatedAt);
        void outbox.outbox.flush();
        return result;
      }
      const send = { unreached: false };
      const result = await settle(async () => {
        try {
          await patchAccount(api, id, body, updatedAt);
        } catch (error) {
          send.unreached = cannotReach(error);
          throw error;
        }
      }, queryClient);
      // Flump could not be reached (the network may be up): kept, sent with the same version.
      return send.unreached && outbox
        ? updateLater(outbox.outbox, queryClient, id, body, updatedAt)
        : result;
    };
    const update: AccountWrites["update"] = async (id, body, updatedAt) => {
      const result = await updateAccount(id, body, updatedAt);
      // Kept and still waiting: the page in front says so once (`useKeptAccountNotice`).
      if (result.status === "kept" && outbox?.outbox.waitsFor(id)) {
        outbox.keptNotices.note(id);
      }
      return result;
    };
    return {
      saveNewAccount: (input) => sendNewAccount(api, queryClient, input),
      createMortgageWithProperty: (body, key) =>
        settle(() => postMortgageWithProperty(api, body, key), queryClient),
      update,
      setClosed: (id, closed, updatedAt) =>
        settle(() => patchAccount(api, id, { closed }, updatedAt), queryClient, {
          // Closing takes a budget line linked to the account to £0 too, and ends its sharing.
          landed: () => {
            void queryClient.invalidateQueries({ queryKey: queryKeys.budgetEntries() });
            void queryClient.invalidateQueries({ queryKey: queryKeys.household() });
          },
        }),
      remove: (id) =>
        settle(() => deleteAccountById(api, id), queryClient, {
          awaitRefresh: false,
          landed: () => {
            dropAccount(queryClient, id);
            // A change to it still waiting has nothing left to change.
            void outbox?.outbox.forget(id);
          },
        }),
      saveHomePair: (input) => sendHomeForm(api, queryClient, input),
      removeHomePair: (body, ids) =>
        settle(() => postDeleteHomePair(api, body), queryClient, {
          awaitRefresh: false,
          landed: () => {
            for (const id of ids) {
              dropAccount(queryClient, id);
            }
          },
        }),
    };
  }, [api, later, outbox, queryClient]);
}
