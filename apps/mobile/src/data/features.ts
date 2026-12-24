/**
 * The rollout flags (plan "Flump feature flags and gradual rollout"): `GET /features`, the areas of
 * Flump open to this person, as web's root loader reads them. The phone app gets no over-the-air
 * updates, so this list, not the app build, decides which areas show.
 *
 * - One query (`queryKeys.features`), read on sign-in and again when the app comes back, and kept
 *   in the sealed offline cache as an optional read, so a phone with no connection shows the areas
 *   it last saw.
 * - Never read: null. Null shows every area the person chose, as on web: the backend refuses an
 *   area that is closed, so the app only has to be right for tidiness, never for safety.
 */
import type { ApiClient } from "@flump/api-client";
import { FeatureListResponse } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { useQuery } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { queryKeys } from "./queryKeys";

/** The areas open to this person, or null while they are not known (every area counts as open). */
export type RolloutFeatures = ReadonlyArray<FeatureKey> | null;

/** Whether an area is open. With the flags unknown (null), every area counts as open. */
export function isFeatureOn(features: RolloutFeatures | undefined, key: FeatureKey): boolean {
  return features === null || features === undefined || features.includes(key);
}

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("No API client");
  }
  return api;
}

/** `GET /features`. */
async function fetchFeatures(
  api: ApiClient | null,
  signal?: AbortSignal,
): Promise<FeatureListResponse> {
  return need(api).request("/features", { schema: FeatureListResponse, signal });
}

/**
 * The areas open to this person: the last answer read (or restored offline), else null. A failed
 * read is null too, so an outage never hides an area. `enabled: false` (offline) sends nothing.
 */
export function useFeatures({ enabled = true }: { enabled?: boolean } = {}): RolloutFeatures {
  return useFeaturesRead({ enabled }).features;
}

/** The flags as read, and whether the first read is still on its way. */
export interface FeaturesRead {
  features: RolloutFeatures;
  waiting: boolean;
  /** Nothing is held and a read or its retry may still answer; `waiting` stops at the first failure. */
  unread: boolean;
}

/**
 * The flags and whether the first read is still on its way (online, nothing held, no read has
 * failed yet), so the tab bar can wait for them as it waits for the profile: a closed tab never
 * flashes in. A failed read stops the wait for good, and null then shows every area.
 *
 * "No read has failed yet" is the query's `errorUpdatedAt` (kept across later reads), not its
 * status: a later read of a query with no data puts it back to "pending" with no error and no
 * failures, which looks exactly like the first read. Counting that as waiting made a page that
 * waits on the flags unmount, mount again and read again, in a loop, whenever reads failed.
 */
export function useFeaturesRead({ enabled = true }: { enabled?: boolean } = {}): FeaturesRead {
  const api = useApi();
  const query = useQuery({
    queryKey: queryKeys.features(),
    queryFn: ({ signal }) => fetchFeatures(api, signal),
    enabled,
  });
  return {
    features: query.data?.features ?? null,
    waiting:
      enabled &&
      query.data === undefined &&
      query.errorUpdatedAt === 0 &&
      !query.isError &&
      query.failureCount === 0,
    unread: enabled && query.data === undefined && !query.isError,
  };
}

/**
 * Whether the plan for two is on sale to this person. Unlike an area, unknown flags count as off:
 * nobody should be shown a price or a link the backend may refuse. The ways out do not ask this.
 */
export const isPlusForTwoOn = (features: RolloutFeatures): boolean =>
  features?.includes("plusForTwo") ?? false;
