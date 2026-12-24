/**
 * Split costs: groups of people sharing costs (owner, 22 December 2026), over the same `/v1` routes
 * the web pages use.
 *
 * Reads: `GET /split-groups`, and one group with `GET /split-groups/:id/activity`. Unknown fields
 * are dropped, and so is a kind of activity this version of the app has no words for, so a newer
 * backend never breaks an older app. The list and the groups held are optional reads of the sealed
 * offline cache, so they can be read offline; `enabled: false` sends nothing.
 *
 * Writes: the app makes every id and keeps it, so sending the same thing twice is safe. An edit
 * carries the version the form was opened with, never the latest one, so nobody's change is
 * overwritten unseen. A cost added while Flump cannot be reached is kept on the phone and sent
 * later (`outbox.ts`, `splitCostsKept.ts`); every other change needs a connection.
 */
import { BackendError, isAreaClosed } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
import {
  AddSplitCostRequest,
  AddSplitPaymentRequest,
  CreateSplitGroupRequest,
  ExchangeRatesResponse,
  LeaveSplitGroupRequest,
  RestoreSplitCostRequest,
  SplitActivityDto,
  SplitCostDto,
  SplitGroupResponse,
  SplitGroupSummaryDto,
  SplitLinkResponse,
  SplitPaymentDto,
  SplitPersonDto,
  SplitPersonRequest,
  SplitRemovedResponse,
  TurnOnSplitLinkRequest,
  UpdateSplitCostRequest,
  UpdateSplitGroupRequest,
  UpdateSplitPersonRequest,
} from "@flump/api-contract";
import { splitRefusedLine } from "@flump/copy/splitCosts";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo } from "react";
import { useApi } from "./ApiProvider";
import { cannotReach } from "./outbox";
import type { Outbox } from "./outbox";
import { useOutboxContext, useOutboxState } from "./OutboxProvider";
import { ifMatchFor } from "./profile";
import { queryKeys } from "./queryKeys";
import {
  isStillHere,
  keptCost,
  keptCostBody,
  summaryWithKept,
  withKeptCosts,
} from "./splitCostsKept";
import type { KeptFor } from "./splitCostsKept";
import { writeAnswer } from "./writeAnswer";

/** An object with any fields: a row read one by one, or an answer the app does not use. */
const AnyObject = RestoreSplitCostRequest.loose();

const GroupList = AnyObject.extend({ groups: SplitGroupSummaryDto.strip().array() });
const Cost = SplitCostDto.extend({
  // A way of splitting this version does not know still says what each person's part is, so the
  // cost reads as one split by exact amounts, and the balances stay right.
  method: SplitCostDto.shape.method.catch("exact"),
  parts: SplitCostDto.shape.parts.element.strip().array(),
}).strip();
const Group = SplitGroupResponse.extend({
  people: SplitPersonDto.strip().array(),
  costs: Cost.array(),
  payments: SplitPaymentDto.strip().array(),
}).strip();
const ActivityList = AnyObject.extend({ activity: AnyObject.array() });
const ActivityLine = SplitActivityDto.strip();
const Changed = SplitActivityDto.shape.changed.element;
const Link = SplitLinkResponse.extend({
  link: SplitLinkResponse.shape.link.unwrap().strip().nullable(),
}).strip();
const Rates = ExchangeRatesResponse.strip();
/** The answer to a change. Only one to the link says anything the app uses. */
const Answer = SplitRemovedResponse.partial().extend({ link: Link.shape.link.optional() }).loose();
const AddedCost = AnyObject.extend({ cost: Cost });

/** The list and one group as this phone holds them, for the sealed offline cache. */
export const KeptSplitGroups = SplitGroupSummaryDto.strip().array();
export const KeptSplitGroup = AnyObject.extend({ group: Group, activity: ActivityLine.array() });

/** One group as its page reads it: newest activity first. */
export interface SplitGroupRead {
  group: SplitGroupResponse;
  activity: ReadonlyArray<SplitActivityDto>;
}

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("No API client");
  }
  return api;
}

const groupPath = (id: string) => `/split-groups/${encodeURIComponent(id)}`;

async function fetchGroups(
  api: ApiClient | null,
  signal?: AbortSignal,
): Promise<Array<SplitGroupSummaryDto>> {
  return (await need(api).request("/split-groups", { schema: GroupList, signal })).groups;
}

async function fetchGroup(
  api: ApiClient | null,
  id: string,
  signal?: AbortSignal,
): Promise<SplitGroupRead> {
  const [group, { activity }] = await Promise.all([
    need(api).request(groupPath(id), { schema: Group, signal }),
    need(api).request(`${groupPath(id)}/activity`, { schema: ActivityList, signal }),
  ]);
  return {
    group,
    activity: activity.flatMap((row) => {
      // A changed detail this version has no word for is left out, and the line stays.
      const changed = Array.isArray(row.changed)
        ? row.changed.filter((one) => Changed.safeParse(one).success)
        : row.changed;
      const line = ActivityLine.safeParse({ ...row, changed });
      return line.success ? [line.data] : [];
    }),
  };
}

/**
 * Held for as long as the app is open: read quietly, or left for another page, a group must still be
 * there, and in the sealed copy, when the signal goes. Sign-out drops them with every other read.
 */
const gcTime = Number.POSITIVE_INFINITY;
const groupsQuery = (api: ApiClient | null) => ({
  gcTime,
  queryKey: queryKeys.splitGroups(),
  queryFn: ({ signal }: { signal: AbortSignal }) => fetchGroups(api, signal),
});
const groupQuery = (api: ApiClient | null, id: string) => ({
  gcTime,
  queryKey: queryKeys.splitGroup(id),
  queryFn: ({ signal }: { signal: AbortSignal }) => fetchGroup(api, id, signal),
});

/** The person's groups, last used first, with the costs kept on this phone counted in. */
export function useSplitGroups({ enabled }: { enabled: boolean }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const { edits } = useOutboxState();
  const query = useQuery({ ...groupsQuery(api), enabled });
  const { data, dataUpdatedAt } = query;
  // Each group as held, reading nothing.
  const held = useQueries({
    queries: (data ?? []).map(({ id }) => ({ ...groupQuery(api, id), enabled: false })),
  });
  const groups = data?.map((summary, i) =>
    summaryWithKept(
      summary,
      held[i]?.data?.group,
      edits,
      (held[i]?.dataUpdatedAt ?? 0) >= dataUpdatedAt,
    ),
  );
  useEffect(() => {
    if (data) {
      forgetUnlisted(queryClient);
    }
  }, [queryClient, data]);
  return { ...query, groups };
}

/**
 * A group left or deleted is in no list: what is held of it, with its people's names, goes. One read
 * after the list is kept: it may be new, and the list from before it was made.
 */
function forgetUnlisted(queryClient: QueryClient) {
  const list = queryClient.getQueryState<Array<{ id: string }>>(queryKeys.splitGroups());
  if (!list?.data) {
    return;
  }
  const listed = new Set(list.data.map(({ id }) => JSON.stringify(queryKeys.splitGroup(id))));
  queryClient.removeQueries({
    queryKey: queryKeys.splitGroup("").slice(0, -1),
    // Not under an open page.
    type: "inactive",
    predicate: ({ queryKey, state }) =>
      state.dataUpdatedAt <= list.dataUpdatedAt && !listed.has(JSON.stringify(queryKey)),
  });
}

/** One group, with the costs kept for it on this phone drawn over what Flump sent. */
export function useSplitGroup(id: string, { enabled }: { enabled: boolean }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const { edits } = useOutboxState();
  const query = useQuery({ ...groupQuery(api, id), enabled });
  useEffect(
    () => () => {
      // Kept under this page while it was open, though the list had already lost it.
      forgetUnlisted(queryClient);
    },
    [queryClient],
  );
  const read = useMemo(
    () => query.data && { ...query.data, group: withKeptCosts(query.data.group, edits) },
    [query.data, edits],
  );
  return { ...query, read };
}

/**
 * The secret of the group's share link, null while there is none, read only while the form that
 * shows it is open. Never written to the phone, and dropped from memory once that form closes.
 */
export function useSplitGroupLink(id: string, { enabled }: { enabled: boolean }) {
  const api = useApi();
  return useQuery({
    gcTime: 0,
    queryKey: queryKeys.splitGroupLink(id),
    queryFn: async ({ signal }) => {
      const { link } = await need(api).request(`${groupPath(id)}/link`, { schema: Link, signal });
      return link?.token ?? null;
    },
    enabled,
  });
}

/** The server refreshes a day's rates every six hours at most. */
const RATES_STALE_MS = 6 * 60 * 60 * 1000;
/** The server gives its source four seconds. On a weak signal the form stops waiting after this. */
const RATES_WAIT_MS = 6000;

/** Looks up a day's exchange rates for the cost form. Answers null when they cannot be had. */
export function useLoadExchangeRates(): (day: string) => Promise<ExchangeRatesResponse | null> {
  const api = useApi();
  const queryClient = useQueryClient();
  return useCallback(
    async (day) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const tooLong = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), RATES_WAIT_MS);
      });
      const rates = queryClient
        .fetchQuery({
          queryKey: queryKeys.exchangeRates(day),
          queryFn: ({ signal }) =>
            need(api).request(`/exchange-rates/${encodeURIComponent(day)}`, {
              schema: Rates,
              signal,
            }),
          // A day with none yet is asked for again.
          staleTime: ({ state }) => (state.data?.rates ? RATES_STALE_MS : 0),
          // Somebody is filling in a form, and can type the rate.
          retry: false,
        })
        .catch(() => null);
      return Promise.race([rates, tooLong]).finally(() => clearTimeout(timer));
    },
    [api, queryClient],
  );
}

const readingKey = (id: string | null): QueryKey =>
  id === null ? queryKeys.splitGroups() : queryKeys.splitGroup(id);

/**
 * What a Split costs page tells `OfflineReading` about its own read (as `usePlanReading` does for
 * the retirement plan): whether it is held, when Flump sent it, and the way to drop it after 7
 * days. `id` is the group's, or null for the list. It reads nothing itself.
 */
export function useSplitCostsReading(id: string | null) {
  const api = useApi();
  const queryClient = useQueryClient();
  const query = id === null ? groupsQuery(api) : groupQuery(api, id);
  const { data, dataUpdatedAt } = useQuery<unknown>({ ...query, enabled: false });
  const held = data !== undefined;
  const onOwnTooOld = useCallback(() => {
    queryClient.removeQueries({ queryKey: readingKey(id), exact: true });
  }, [queryClient, id]);
  return { readable: held, ownSavedAt: held ? dataUpdatedAt : null, onOwnTooOld };
}

/** How many of the groups last used are read quietly, so they are here when the signal is not. */
const QUIET_GROUPS = 3;

/**
 * Reads the list, and the groups last used, for the sealed offline cache: a person adds a cost
 * where they spend, often with no signal and before opening the group that day. Nothing is read
 * unless the area is known to be open. A failure shows nowhere: each page reads its own again.
 */
export async function readSplitCostsQuietly(
  queryClient: QueryClient,
  api: ApiClient | null,
): Promise<void> {
  const flags = queryClient.getQueryData<{ features: ReadonlyArray<string> }>(queryKeys.features());
  if (!flags?.features.includes("splitCosts")) {
    return;
  }
  await queryClient.prefetchQuery(groupsQuery(api));
  const groups = queryClient.getQueryData<Array<SplitGroupSummaryDto>>(queryKeys.splitGroups());
  forgetUnlisted(queryClient);
  await Promise.all(
    (groups ?? [])
      .slice(0, QUIET_GROUPS)
      .map((group) => queryClient.prefetchQuery(groupQuery(api, group.id))),
  );
}

/** The group is not there for this person: deleted, left, or never theirs. */
export const isGroupGone = (error: unknown): boolean =>
  error instanceof BackendError && error.status === 404 && !isAreaClosed(error);

/**
 * Whether the group now read shows that a change was made, whatever its answer was. An edit or a
 * new cost or person says nothing here: their forms stay open, to be sent again.
 */
export function hasLanded(change: SplitChange, group: SplitGroupResponse): boolean {
  switch (change.intent) {
    case "add-payment":
      return group.payments.some((p) => p.id === change.body.id);
    case "delete-payment":
      return !group.payments.some((p) => p.id === change.id);
    case "delete-cost":
      return !group.costs.some((c) => c.id === change.id);
    case "restore-cost":
      return group.costs.some((c) => c.id === change.id);
    case "remove-person":
      return !group.people.some((p) => p.id === change.id);
    case "end-access":
      return !group.people.some((p) => p.id === change.id && p.hasFlump);
    default:
      return false;
  }
}

/** One change to a group. `version` is the `updatedAt` the form was opened with. */
export type SplitChange =
  | { intent: "update-group"; body: UpdateSplitGroupRequest; version: string }
  | { intent: "leave-group"; deletesGroup: boolean }
  | { intent: "add-person"; body: SplitPersonRequest }
  | { intent: "update-person"; id: string; body: UpdateSplitPersonRequest; version: string }
  | { intent: "remove-person"; id: string }
  | { intent: "add-cost"; body: AddSplitCostRequest }
  | { intent: "update-cost"; id: string; body: UpdateSplitCostRequest; version: string }
  | { intent: "delete-cost"; id: string }
  | { intent: "restore-cost"; id: string }
  | { intent: "add-payment"; body: AddSplitPaymentRequest }
  | { intent: "delete-payment"; id: string }
  | { intent: "turn-on-link" }
  | { intent: "turn-off-link" }
  | { intent: "end-access"; id: string; version: string };

/**
 * How a change ended:
 * - `saved`
 * - `kept`: a cost kept on this phone, to send when Flump answers
 * - `conflict`: somebody changed the same thing since the form was opened (412)
 * - `refused`: a definite no, with the line that says why
 * - `failed`: no clear answer (no signal, a timeout, the server failing). It may have been saved;
 *   sending it again is safe.
 * After every one the group is read again, so the page shows what there is.
 */
export type SplitOutcome =
  | { status: "saved" }
  | { status: "kept" }
  | { status: "conflict" }
  | { status: "refused"; line: string }
  | { status: "failed" };

/** Refused as it was sent. A 401 or a 429 is not one: nothing about the change is wrong. */
const REFUSED: ReadonlySet<number> = new Set([400, 404, 409, 422]);

function outcomeOf(error: unknown, intent: string): SplitOutcome {
  if (!(error instanceof BackendError)) {
    // The forms check first, so this is a value one of them let through: nothing was sent.
    return { status: "refused", line: splitRefusedLine(intent, 400) };
  }
  if (error.status === 412) {
    return { status: "conflict" };
  }
  return error.status !== undefined && REFUSED.has(error.status) && !isAreaClosed(error)
    ? { status: "refused", line: splitRefusedLine(intent, error.status) }
    : { status: "failed" };
}

interface Sent {
  method: "POST" | "PATCH" | "DELETE";
  path: string;
  body?: unknown;
  version?: string;
}

const at = (kind: string, id: string) => `/${kind}/${encodeURIComponent(id)}`;

/** The route of a change, under its group, with its body checked by the route's own schema. */
function requestFor(change: SplitChange): Sent {
  switch (change.intent) {
    case "update-group":
      return {
        method: "PATCH",
        path: "",
        body: UpdateSplitGroupRequest.parse(change.body),
        version: change.version,
      };
    case "leave-group":
      return {
        method: "POST",
        path: "/leave",
        body: LeaveSplitGroupRequest.parse({ deletesGroup: change.deletesGroup }),
      };
    case "add-person":
      return { method: "POST", path: "/people", body: SplitPersonRequest.parse(change.body) };
    case "update-person":
      return {
        method: "PATCH",
        path: at("people", change.id),
        body: UpdateSplitPersonRequest.parse(change.body),
        version: change.version,
      };
    case "remove-person":
      return { method: "DELETE", path: at("people", change.id) };
    case "add-cost":
      return { method: "POST", path: "/costs", body: AddSplitCostRequest.parse(change.body) };
    case "update-cost":
      return {
        method: "PATCH",
        path: at("costs", change.id),
        body: UpdateSplitCostRequest.parse(change.body),
        version: change.version,
      };
    case "delete-cost":
      return { method: "DELETE", path: at("costs", change.id) };
    case "restore-cost":
      return { method: "POST", path: `${at("costs", change.id)}/restore`, body: {} };
    case "add-payment":
      return { method: "POST", path: "/payments", body: AddSplitPaymentRequest.parse(change.body) };
    case "delete-payment":
      return { method: "DELETE", path: at("payments", change.id) };
    case "turn-on-link":
      return { method: "POST", path: "/link", body: TurnOnSplitLinkRequest.parse({}) };
    case "turn-off-link":
      return { method: "DELETE", path: "/link" };
    case "end-access":
      return {
        method: "DELETE",
        path: `${at("people", change.id)}/access`,
        version: change.version,
      };
    default:
      return change satisfies never;
  }
}

/** Sends a change. Answers with the secret of the group's link, where the change was to that. */
async function send(
  api: ApiClient | null,
  group: string,
  change: SplitChange,
): Promise<string | null> {
  const { method, path, body, version } = requestFor(change);
  const ifMatch = version === undefined ? undefined : ifMatchFor(version);
  if (version !== undefined && !ifMatch) {
    throw new Error("A change to a group is never sent without the version it was made against");
  }
  const { link } = await need(api).request(`${groupPath(group)}${path}`, {
    method,
    body,
    schema: Answer,
    ifMatch,
  });
  return link?.token ?? null;
}

/** Whether anybody has changed a cost since it was added. */
export const isUntouched = (cost: Pick<SplitCostDto, "createdAt" | "updatedAt">): boolean =>
  cost.updatedAt === cost.createdAt;

/** Flump's answer to a cost: the cost, and its group as read at `readAt`, a moment before. */
interface CostAnswer {
  cost: SplitCostDto;
  group: SplitGroupResponse;
  readAt: number;
}

/**
 * Sends a cost kept on this phone. An earlier send of it may have landed with its answer lost, so
 * its group is read first. There already and untouched, what is kept here is the person's latest
 * word on it, and corrects it. Changed by somebody since, theirs stays. `leaving` is awaited just
 * before the cost is sent.
 */
export async function sendAddedCost(
  api: ApiClient,
  group: KeptFor,
  { id, ...cost }: AddSplitCostRequest,
  leaving: () => Promise<void>,
): Promise<CostAnswer> {
  const path = `${groupPath(group.id)}/costs`;
  const readAt = Date.now();
  const now = await api.request(groupPath(group.id), { schema: Group });
  if (now.currency !== group.currency) {
    // The amount was typed in the group's old currency, so it is not the cost any more.
    throw new BackendError("client", path, 409);
  }
  const landed = now.costs.find((c) => c.id === id);
  if (landed && !isUntouched(landed)) {
    return { cost: landed, group: now, readAt };
  }
  await leaving();
  if (!landed) {
    const answer = await api.request(path, {
      method: "POST",
      body: AddSplitCostRequest.parse({ id, ...cost }),
      schema: AddedCost,
    });
    return { cost: answer.cost, group: now, readAt };
  }
  try {
    const answer = await api.request(`${path}/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: UpdateSplitCostRequest.parse(cost),
      schema: AddedCost,
      ifMatch: ifMatchFor(landed.updatedAt),
    });
    return { cost: answer.cost, group: now, readAt };
  } catch (error) {
    if (error instanceof BackendError && error.status === 412) {
      // Changed by somebody in the moment between.
      return { cost: landed, group: now, readAt };
    }
    throw error;
  }
}

/**
 * Puts a cost Flump has just answered with into its group, then has every group read again. It goes
 * into `group`, read a moment before, never into the copy held: that may be days old, and the write
 * would date it as read now. Unless the page has read it again since: then that is the newer one.
 */
export async function landCost(
  queryClient: QueryClient,
  { cost, group, readAt }: CostAnswer,
): Promise<void> {
  const key = queryKeys.splitGroup(group.id);
  const readSince = (queryClient.getQueryState(key)?.dataUpdatedAt ?? 0) > readAt;
  await writeAnswer<SplitGroupRead>(queryClient, key, (read) => {
    if (!read) {
      return read;
    }
    const latest = readSince ? read.group : group;
    const costs = [cost, ...latest.costs.filter((c) => c.id !== cost.id)];
    return { ...read, group: { ...latest, costs } };
  });
  // Not awaited: the cost is with Flump, and shown.
  queryClient.invalidateQueries({ queryKey: queryKeys.splitCosts() }).catch(() => undefined);
}

/** Whether it is now on the phone: an edit that could not be written there is not kept. */
const kept = (write: Promise<void>): Promise<SplitOutcome> =>
  write.then(
    () => ({ status: "kept" }),
    () => ({ status: "failed" }),
  );

/** Keeps a new cost here. `sentAt` is set when a send of it has left the phone. */
function keepCost(outbox: Outbox, group: KeptFor, cost: AddSplitCostRequest, sentAt?: number) {
  const body = keptCostBody(group, cost);
  return kept(outbox.add({ id: cost.id, kind: "splitCost.add", target: cost.id, body, sentAt }));
}

/**
 * A change to a cost kept on this phone, or its delete, made here while the cost has never been
 * sent. Null for any other change: that goes to Flump.
 */
async function changeKept(
  outbox: Outbox,
  group: KeptFor,
  change: SplitChange,
): Promise<SplitOutcome | null> {
  if (change.intent !== "update-cost" && change.intent !== "delete-cost") {
    return null;
  }
  const { id } = change;
  const edit = keptCost(outbox.getState().edits, id);
  if (!edit) {
    return null;
  }
  if (!isStillHere(edit) || outbox.isSending(id)) {
    // On its way: Flump may have it as it was, so this waits until its answer is known.
    return { status: "failed" };
  }
  if (change.intent === "delete-cost") {
    return { status: (await outbox.discard(id)) ? "saved" : "failed" };
  }
  if (edit.body.currency !== group.currency) {
    // The group's currency changed under it: an amount in the old one is never relabelled.
    return { status: "conflict" };
  }
  const body = keptCostBody(group, { id, ...change.body });
  return kept(outbox.update({ kind: "splitCost.add", target: id, body }));
}

/** Makes a group. Its page reads it when it opens. */
export function useCreateSplitGroup(): (body: CreateSplitGroupRequest) => Promise<SplitOutcome> {
  const api = useApi();
  const queryClient = useQueryClient();
  return useCallback(
    async (body) => {
      let outcome: SplitOutcome = { status: "saved" };
      try {
        await need(api).request("/split-groups", {
          method: "POST",
          body: CreateSplitGroupRequest.parse(body),
          schema: AnyObject,
        });
      } catch (error) {
        outcome = outcomeOf(error, "create-group");
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.splitGroups() });
      return outcome;
    },
    [api, queryClient],
  );
}

/**
 * Sends a change to a group, then reads the group again before it answers, so the form that sent it
 * closes onto the new figures. After leaving, only the list is read: the group's page is closing.
 */
export function useSplitGroupChanges(id: string): (change: SplitChange) => Promise<SplitOutcome> {
  const api = useApi();
  const queryClient = useQueryClient();
  const context = useOutboxContext();
  const outbox = context?.outbox;
  const offline = context?.offline ?? false;
  return useCallback(
    async (change) => {
      let outcome: SplitOutcome = { status: "saved" };
      const sentAt = Date.now();
      const held = queryClient.getQueryData<SplitGroupRead>(queryKeys.splitGroup(id))?.group;
      try {
        if (outbox && held) {
          if (offline && change.intent === "add-cost") {
            return await keepCost(outbox, held, change.body);
          }
          const here = await changeKept(outbox, held, change);
          if (here) {
            return here;
          }
        }
        const token = await send(api, id, change);
        if (change.intent === "turn-on-link" || change.intent === "turn-off-link") {
          // From the answer itself: a read that failed now would leave the new link unseen.
          await writeAnswer<string | null>(queryClient, queryKeys.splitGroupLink(id), token);
        }
      } catch (error) {
        if (outbox && held && change.intent === "add-cost" && cannotReach(error)) {
          // The network may be up. Under the same id, so it is there once even if this send landed.
          return keepCost(outbox, held, change.body, sentAt);
        }
        outcome = outcomeOf(error, change.intent);
      }
      if (outcome.status !== "saved" || change.intent === "end-access") {
        // Whether the link is on may have changed without an answer, or in somebody else's hands.
        // Ending somebody's access turns it off.
        void queryClient.invalidateQueries({ queryKey: queryKeys.splitGroupLink(id) });
      }
      const left = change.intent === "leave-group" && outcome.status === "saved";
      void queryClient.invalidateQueries({ queryKey: queryKeys.splitGroups() });
      const group = { queryKey: queryKeys.splitGroup(id) };
      if (left) {
        await queryClient.invalidateQueries({ ...group, refetchType: "none" });
      } else if (outcome.status === "failed") {
        // Flump may be out of reach: the form is not kept waiting for a second timeout.
        void queryClient.invalidateQueries(group);
      } else {
        await queryClient.invalidateQueries(group);
        const readAt = queryClient.getQueryState(group.queryKey)?.dataUpdatedAt ?? 0;
        const needsLatest = outcome.status === "conflict" || change.intent === "add-cost";
        if (outcome.status !== "saved" && needsLatest && readAt < sentAt) {
          // The latest could not be read, so a form has nothing to go on from, and no telling
          // whether an add turned down is there already. Trying again asks for it again, with
          // whatever has been typed by then.
          return { status: "failed" };
        }
      }
      return outcome;
    },
    [api, id, offline, outbox, queryClient],
  );
}
