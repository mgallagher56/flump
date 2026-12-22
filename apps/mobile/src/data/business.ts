/**
 * The Business area: what a company pays for (owner, 22 December 2026), over the same `/v1` routes
 * the web page uses. `enabled: false` sends nothing. Not in the offline cache.
 *
 * An add carries a key that its page keeps until Flump has answered, so sending it again after a
 * lost answer never adds the cost twice. An edit carries the version its form was opened with, so a
 * change made somewhere else is refused, never overwritten unseen.
 */
import { BackendError, isAreaClosed } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
import {
  BusinessCostDto,
  BusinessCostRemovedResponse,
  BusinessDto,
  BusinessOverviewResponse,
  BusinessPaymentDto,
  SaveBusinessCostRequest,
  SaveBusinessRequest,
} from "@flump/api-contract";
import { businessRefusedLine } from "@flump/copy/business";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useApi } from "./ApiProvider";
import { ifMatchFor } from "./profile";
import { queryKeys } from "./queryKeys";

/** Unknown fields are dropped, so a newer backend never breaks an older app. */
const Cost = BusinessCostDto.extend({
  original: BusinessCostDto.shape.original.unwrap().strip().nullable(),
}).strip();
const Payment = BusinessPaymentDto.extend({
  original: BusinessPaymentDto.shape.original.unwrap().strip().nullable(),
}).strip();
const Overview = BusinessOverviewResponse.extend({
  business: BusinessDto.strip().nullable(),
  costs: Cost.array(),
  payments: Payment.array(),
}).strip();
const Answer = BusinessCostRemovedResponse.partial().loose();

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("No API client");
  }
  return api;
}

/** The business, or null before it has a name, with everything it pays for. */
export function useBusiness({ enabled }: { enabled: boolean }) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.business(),
    queryFn: ({ signal }): Promise<BusinessOverviewResponse> =>
      need(api).request("/business", { schema: Overview, signal }),
    enabled,
  });
}

/** One change. `version` is the `updatedAt` the form was opened with. */
export type BusinessChange =
  /** A first name has no version. */
  | { intent: "save-business"; body: SaveBusinessRequest; version: string | undefined }
  | { intent: "add-cost"; body: SaveBusinessCostRequest; key: string }
  | { intent: "update-cost"; id: string; body: SaveBusinessCostRequest; version: string }
  | { intent: "delete-cost"; id: string };

/**
 * How a change ended:
 * - `saved`
 * - `conflict`: changed somewhere else since the form was opened (412)
 * - `refused`: a definite no, with the line that says why. `keyUsed`: an add's key was saved before
 *   with other details, so the next add needs a new one
 * - `failed`: no clear answer (no signal, a timeout, the server failing). It may have been saved
 */
export type BusinessOutcome =
  | { status: "saved" }
  | { status: "conflict" }
  | { status: "refused"; line: string; keyUsed: boolean }
  | { status: "failed" };

/** Refused as it was sent. A 401 or a 429 is not one: nothing about the change is wrong. */
const REFUSED: ReadonlySet<number> = new Set([400, 404, 409, 422]);

function outcomeOf(error: unknown, intent: BusinessChange["intent"]): BusinessOutcome {
  if (!(error instanceof BackendError)) {
    // The forms check first, so this is a value one of them let through: nothing was sent.
    return { status: "refused", line: businessRefusedLine(intent, 400), keyUsed: false };
  }
  const { status } = error;
  if (status === 412) {
    return { status: "conflict" };
  }
  return status !== undefined && REFUSED.has(status) && !isAreaClosed(error)
    ? {
        status: "refused",
        line: businessRefusedLine(intent, status),
        keyUsed: intent === "add-cost" && status === 422,
      }
    : { status: "failed" };
}

async function send(api: ApiClient, change: BusinessChange): Promise<void> {
  switch (change.intent) {
    case "save-business": {
      await api.request("/business", {
        method: "PUT",
        body: SaveBusinessRequest.parse(change.body),
        schema: Answer,
        ifMatch: ifMatchFor(change.version),
      });
      return;
    }
    case "add-cost": {
      await api.request("/business/costs", {
        method: "POST",
        body: SaveBusinessCostRequest.parse(change.body),
        schema: Answer,
        idempotencyKey: change.key,
      });
      return;
    }
    case "update-cost": {
      await api.request(`/business/costs/${encodeURIComponent(change.id)}`, {
        method: "PATCH",
        body: SaveBusinessCostRequest.parse(change.body),
        schema: Answer,
        ifMatch: ifMatchFor(change.version),
      });
      return;
    }
    case "delete-cost": {
      await api.request(`/business/costs/${encodeURIComponent(change.id)}`, {
        method: "DELETE",
        schema: Answer,
      });
      return;
    }
    default:
      change satisfies never;
  }
}

/**
 * Sends a change, then reads the business again before it answers, so a form closes onto the new
 * figures. `latest` is what is then held.
 */
export function useBusinessChanges(): (
  change: BusinessChange,
) => Promise<{ outcome: BusinessOutcome; latest: BusinessOverviewResponse | undefined }> {
  const api = useApi();
  const queryClient = useQueryClient();
  return useCallback(
    async (change) => {
      const queryKey = queryKeys.business();
      let outcome: BusinessOutcome = { status: "saved" };
      try {
        await send(need(api), change);
      } catch (error) {
        outcome = outcomeOf(error, change.intent);
      }
      const reading = queryClient.invalidateQueries({ queryKey });
      if (outcome.status !== "failed") {
        // After a failure Flump may be out of reach: the form is not kept for a second timeout.
        await reading;
      }
      return { outcome, latest: queryClient.getQueryData<BusinessOverviewResponse>(queryKey) };
    },
    [api, queryClient],
  );
}
