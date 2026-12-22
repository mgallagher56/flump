/**
 * Split costs: groups of people sharing costs (owner, 22 December 2026), over the same `/v1` routes
 * the web pages use.
 *
 * Reads: `GET /split-groups`, and one group with `GET /split-groups/:id/activity`. Unknown fields
 * are dropped, and so is a kind of activity this version of the app has no words for, so a newer
 * backend never breaks an older app. Never sealed for offline yet: `enabled: false` sends nothing.
 *
 * Writes: the app makes every id and keeps it, so sending the same thing twice is safe. An edit
 * carries the version the form was opened with, never the latest one, so nobody's change is
 * overwritten unseen.
 */
import { BackendError, isAreaClosed } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
import {
  AddSplitCostRequest,
  AddSplitPaymentRequest,
  CreateSplitGroupRequest,
  LeaveSplitGroupRequest,
  RestoreSplitCostRequest,
  SplitActivityDto,
  SplitCostDto,
  SplitGroupResponse,
  SplitGroupSummaryDto,
  SplitPaymentDto,
  SplitPersonDto,
  SplitPersonRequest,
  SplitRemovedResponse,
  UpdateSplitCostRequest,
  UpdateSplitGroupRequest,
  UpdateSplitPersonRequest,
} from "@flump/api-contract";
import { splitRefusedLine } from "@flump/copy/splitCosts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useApi } from "./ApiProvider";
import { ifMatchFor } from "./profile";
import { queryKeys } from "./queryKeys";

/** An object with any fields: a row read one by one, or an answer the app does not use. */
const AnyObject = RestoreSplitCostRequest.loose();

const GroupList = AnyObject.extend({ groups: SplitGroupSummaryDto.strip().array() });
const Group = SplitGroupResponse.extend({
  people: SplitPersonDto.strip().array(),
  costs: SplitCostDto.extend({
    // A way of splitting this version does not know still says what each person's part is, so the
    // cost reads as one split by exact amounts, and the balances stay right.
    method: SplitCostDto.shape.method.catch("exact"),
    parts: SplitCostDto.shape.parts.element.strip().array(),
  })
    .strip()
    .array(),
  payments: SplitPaymentDto.strip().array(),
}).strip();
const ActivityList = AnyObject.extend({ activity: AnyObject.array() });
const ActivityLine = SplitActivityDto.strip();
const Changed = SplitActivityDto.shape.changed.element;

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

/** The person's groups, last used first. */
export function useSplitGroups({ enabled }: { enabled: boolean }) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.splitGroups(),
    queryFn: ({ signal }) => fetchGroups(api, signal),
    enabled,
  });
}

export function useSplitGroup(id: string, { enabled }: { enabled: boolean }) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.splitGroup(id),
    queryFn: ({ signal }) => fetchGroup(api, id, signal),
    enabled,
  });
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
  | { intent: "delete-payment"; id: string };

/**
 * How a change ended:
 * - `saved`
 * - `conflict`: somebody changed the same thing since the form was opened (412)
 * - `refused`: a definite no, with the line that says why
 * - `failed`: no clear answer (no signal, a timeout, the server failing). It may have been saved;
 *   sending it again is safe.
 * After every one the group is read again, so the page shows what there is.
 */
export type SplitOutcome =
  | { status: "saved" }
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
    default:
      return change satisfies never;
  }
}

async function send(api: ApiClient | null, group: string, change: SplitChange): Promise<void> {
  const { method, path, body, version } = requestFor(change);
  const ifMatch = version === undefined ? undefined : ifMatchFor(version);
  if (version !== undefined && !ifMatch) {
    throw new Error("A change to a group is never sent without the version it was made against");
  }
  await need(api).request(`${groupPath(group)}${path}`, {
    method,
    body,
    schema: SplitRemovedResponse.partial().loose(),
    ifMatch,
  });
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
  return useCallback(
    async (change) => {
      let outcome: SplitOutcome = { status: "saved" };
      try {
        await send(api, id, change);
      } catch (error) {
        outcome = outcomeOf(error, change.intent);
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
      }
      return outcome;
    },
    [api, id, queryClient],
  );
}
