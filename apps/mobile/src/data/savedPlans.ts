import { BackendError, isAreaClosed } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
import {
  PlanListResponse,
  PlanRemovedResponse,
  PlanResponse,
  SavePlanRequest,
} from "@flump/api-contract";
import type { PlanDto } from "@flump/api-contract";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { useApi } from "./ApiProvider";
import { useOutboxContext } from "./OutboxProvider";
import { ifMatchFor } from "./profile";
import { queryKeys } from "./queryKeys";
import { writeAnswer } from "./writeAnswer";

const Plan = PlanListResponse.shape.plans.element.strip();
export const KeptSavedPlans = Plan.array();
const PlanList = PlanListResponse.extend({ plans: KeptSavedPlans }).strip();
const PlanAnswer = PlanResponse.extend({ plan: Plan }).strip();
const PlanRemoved = PlanRemovedResponse.strip();

const key = queryKeys.savedPlans();

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("No API client");
  }
  return api;
}

const planPath = (id: string) => `/plans/${encodeURIComponent(id)}`;

const savedPlansQuery = (api: ApiClient | null) => ({
  gcTime: Number.POSITIVE_INFINITY,
  queryKey: key,
  queryFn: async ({ signal }: { signal: AbortSignal }) =>
    (await need(api).request("/plans", { schema: PlanList, signal })).plans,
});

export function useSavedPlans({ enabled }: { enabled: boolean }) {
  return useQuery({ ...savedPlansQuery(useApi()), enabled });
}

export function useSavedPlansReading() {
  const queryClient = useQueryClient();
  const { data, dataUpdatedAt } = useSavedPlans({ enabled: false });
  const onOwnTooOld = useCallback(() => {
    queryClient.removeQueries({ queryKey: key, exact: true });
  }, [queryClient]);
  const held = data !== undefined;
  return { readable: held, ownSavedAt: held ? dataUpdatedAt : null, onOwnTooOld };
}

export async function readSavedPlansQuietly(
  queryClient: QueryClient,
  api: ApiClient | null,
): Promise<void> {
  const flags = queryClient.getQueryData<{ features: ReadonlyArray<string> }>(queryKeys.features());
  if (flags?.features.includes("plans")) {
    await queryClient.prefetchQuery(savedPlansQuery(api));
  }
}

type SavePlanFailure = "offline" | "atLimit" | "gone" | "failed";
export type SavePlanResult =
  | { result: "saved"; plan: PlanDto }
  | { result: "conflict"; latest: PlanDto | undefined }
  | { result: SavePlanFailure };
type RemovePlanResult = "removed" | "offline" | "failed";

export interface PlanWrites {
  create: (plan: SavePlanRequest, idempotencyKey: string) => Promise<SavePlanResult>;
  update: (id: string, plan: SavePlanRequest, version: string) => Promise<SavePlanResult>;
  remove: (id: string) => Promise<RemovePlanResult>;
}

const failureOf = (error: unknown): SavePlanFailure | "conflict" => {
  if (!(error instanceof BackendError)) {
    return "failed";
  }
  if (error.code === "plan_limit_reached") {
    return "atLimit";
  }
  if (error.status === 412) {
    return "conflict";
  }
  return error.status === 404 && !isAreaClosed(error) ? "gone" : "failed";
};

export function useSavedPlanWrites(): PlanWrites {
  const api = useApi();
  const queryClient = useQueryClient();
  const offline = useOutboxContext()?.offline === true;
  return useMemo(() => {
    const setPlans = (change: (plans: Array<PlanDto>) => Array<PlanDto>) =>
      writeAnswer<Array<PlanDto>>(queryClient, key, (plans) => plans && change(plans));
    const readAgain = () => queryClient.invalidateQueries({ queryKey: key }).catch(() => undefined);
    const save = async (
      id: string | null,
      send: () => Promise<{ plan: PlanDto }>,
    ): Promise<SavePlanResult> => {
      if (offline) {
        return { result: "offline" };
      }
      try {
        const { plan } = await send();
        await setPlans((plans) => [plan, ...plans.filter((other) => other.id !== plan.id)]);
        return { result: "saved", plan };
      } catch (error) {
        const result = failureOf(error);
        if (result !== "conflict") {
          void readAgain();
          return { result };
        }
        await readAgain();
        const plans = queryClient.getQueryData<Array<PlanDto>>(key);
        return { result, latest: plans?.find((plan) => plan.id === id) };
      }
    };
    return {
      create: (plan, idempotencyKey) =>
        save(null, () =>
          need(api).request("/plans", {
            method: "POST",
            body: SavePlanRequest.parse(plan),
            schema: PlanAnswer,
            idempotencyKey,
          }),
        ),
      update: (id, plan, version) =>
        save(id, () => {
          const ifMatch = ifMatchFor(version);
          return need(api).request(planPath(id), {
            method: "PUT",
            body: SavePlanRequest.parse(plan),
            schema: PlanAnswer,
            ...(ifMatch && { ifMatch }),
          });
        }),
      remove: async (id) => {
        if (offline) {
          return "offline";
        }
        try {
          await need(api).request(planPath(id), { method: "DELETE", schema: PlanRemoved });
        } catch (error) {
          if (failureOf(error) !== "gone") {
            void readAgain();
            return "failed";
          }
        }
        await setPlans((plans) => plans.filter((plan) => plan.id !== id));
        void readAgain();
        return "removed";
      },
    };
  }, [api, offline, queryClient]);
}
