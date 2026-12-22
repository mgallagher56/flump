/**
 * The household on the phone (E34 C7, E33 S9): the reads and writes the Retirement screen's Me /
 * Household switch uses, and the pay rise calculator's Child Benefit answer (E34 C6), the same
 * `/v1` routes web's Retirement page, calculator and Settings use.
 *
 * - `GET /household`: the person's own membership, or null. Any failure is null (fail closed, as
 *   web's `loadHouseholdRetirement`): with the backend's household switch off every route here is a
 *   404, and the screen then shows no switch at all. Not asked when the rollout flags are known and
 *   leave out "household".
 * - `GET /household/retirement`: each sharing member's figures, the combined figure and the target.
 * - `POST /household/retirement-sharing` and `POST /household/retirement-target`: single values sent
 *   whole, so no `If-Match` (as the contract says). Each write reads the household retirement again.
 * - `GET /household/child-benefit-charge`: whose saved income is higher, one of three words or null.
 *   Any failure is null too, and the calculator is then as it is for one person.
 *
 * Online only. None of these is in the sealed offline cache (`offlineCache.ts` keeps an allow-list):
 * the other member's figures must not sit on the phone. Offline the switch does not show and no
 * request is sent; a write is never held for later.
 */
import type { ApiClient } from "@flump/api-client";
import {
  HouseholdChildBenefitChargeResponse,
  HouseholdResponse,
  HouseholdRetirementResponse,
  UpdateHouseholdRetirementSharingRequest,
  UpdateHouseholdRetirementSharingResponse,
  UpdateHouseholdRetirementTargetRequest,
  UpdateHouseholdRetirementTargetResponse,
} from "@flump/api-contract";
import type { HouseholdMembershipDto } from "@flump/api-contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { isFeatureOn, useFeaturesRead } from "./features";
import type { RolloutFeatures } from "./features";
import { queryKeys } from "./queryKeys";

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("No API client");
  }
  return api;
}

/**
 * `GET /household`: the person's own membership, or null when they are in none or the read failed
 * for any reason (a 404 with the backend's switch off, an outage, an answer out of step). Never
 * throws, so the screen can only ever fall back to the person's own view.
 */
export async function fetchHouseholdMembership(
  api: ApiClient | null,
  signal?: AbortSignal,
): Promise<HouseholdMembershipDto | null> {
  try {
    const answer = await need(api).request("/household", { schema: HouseholdResponse, signal });
    return answer.household;
  } catch {
    return null;
  }
}

/**
 * The household probe: the person's membership, or null. Sends nothing offline (`enabled: false`)
 * or when the rollout flags are known and leave out "household".
 */
export function useHouseholdMembership({
  enabled,
  features,
}: {
  enabled: boolean;
  features: RolloutFeatures;
}) {
  const api = useApi();
  const on = enabled && isFeatureOn(features, "household");
  const query = useQuery({
    queryKey: queryKeys.household(),
    queryFn: ({ signal }) => fetchHouseholdMembership(api, signal),
    enabled: on,
  });
  return {
    /** The membership while the probe may be shown; null when not asked, not in one, or failed. */
    membership: on ? (query.data ?? null) : null,
    refetch: () => (on ? query.refetch().then(() => undefined) : Promise.resolve()),
  };
}

/**
 * `GET /household/child-benefit-charge` (E34 C6): whose adjusted net income is higher, `you`,
 * `other` or `equal`, never an amount. Null when the backend has no answer (a member has not
 * switched the comparison on, or has no usable saved salary) or the read failed for any reason, as
 * web's `loadHouseholdHigherIncome`. Never throws.
 */
export async function fetchHouseholdHigherIncome(
  api: ApiClient | null,
  signal?: AbortSignal,
): Promise<HouseholdChildBenefitChargeResponse["higherIncome"]> {
  try {
    const answer = await need(api).request("/household/child-benefit-charge", {
      schema: HouseholdChildBenefitChargeResponse,
      signal,
    });
    return answer.higherIncome;
  } catch {
    return null;
  }
}

/**
 * The pay rise calculator's household answer, or null. It asks as Retirement does: online only, once
 * the rollout flags' first read is in, and the charge only for a household member. `enabled: false`
 * (another calculator, or offline) sends nothing and gives null whatever was read before.
 */
export function useHouseholdHigherIncome({
  enabled,
}: {
  enabled: boolean;
}): HouseholdChildBenefitChargeResponse["higherIncome"] {
  const api = useApi();
  const flags = useFeaturesRead({ enabled });
  const { membership } = useHouseholdMembership({
    enabled: enabled && !flags.waiting,
    features: flags.features,
  });
  const on = membership !== null;
  const query = useQuery({
    queryKey: queryKeys.householdHigherIncome(),
    queryFn: ({ signal }) => fetchHouseholdHigherIncome(api, signal),
    enabled: on,
  });
  return on ? (query.data ?? null) : null;
}

/** `GET /household/retirement`. */
async function fetchHouseholdRetirement(
  api: ApiClient | null,
  signal?: AbortSignal,
): Promise<HouseholdRetirementResponse> {
  return need(api).request("/household/retirement", {
    schema: HouseholdRetirementResponse,
    signal,
  });
}

/** The household retirement view. `enabled: false` (offline, the Me view) sends nothing. */
export function useHouseholdRetirement({ enabled }: { enabled: boolean }) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.householdRetirement(),
    queryFn: ({ signal }) => fetchHouseholdRetirement(api, signal),
    enabled,
  });
}

/**
 * The person's own "Share my retirement estimate" (POST, `{ shares }`). The answer goes into the
 * probe's membership, and the household retirement is read again, since the person's own figures
 * join or leave it.
 */
export function useHouseholdRetirementSharing() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (shares: boolean) =>
      need(api).request("/household/retirement-sharing", {
        method: "POST",
        body: UpdateHouseholdRetirementSharingRequest.parse({ shares }),
        schema: UpdateHouseholdRetirementSharingResponse,
      }),
    onSuccess: (answer) => {
      queryClient.setQueryData<HouseholdMembershipDto | null>(queryKeys.household(), (was) =>
        was ? { ...was, sharesRetirementEstimate: answer.sharesRetirementEstimate } : was,
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.householdRetirement() }),
  });
}

/**
 * The household's yearly target (POST, `{ yearlyGbp }`, null clears it). The household retirement
 * is read again afterwards, whatever the answer, since the differences per case follow the target.
 */
export function useHouseholdRetirementTarget() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (yearlyGbp: number | null) =>
      need(api).request("/household/retirement-target", {
        method: "POST",
        body: UpdateHouseholdRetirementTargetRequest.parse({ yearlyGbp }),
        schema: UpdateHouseholdRetirementTargetResponse,
      }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.householdRetirement() }),
  });
}
