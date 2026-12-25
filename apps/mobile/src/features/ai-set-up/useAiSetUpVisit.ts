import type { AiSetUpScreen } from "@flump/api-contract";
import type { AiSetUpAppId } from "@flump/copy/aiSetUp";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { NavigationRouteContext } from "expo-router/react-navigation";
import { useCallback, useContext, useMemo } from "react";
import { queryKeys } from "../../data/queryKeys";

export type PlusPayment = "pending" | "purchased";

interface AiSetUpVisit {
  readonly way: "start" | "questions" | "file" | null;
  readonly app: AiSetUpAppId | null;
  readonly agreed: boolean;
  readonly asked: AiSetUpScreen | null;
  readonly payment: PlusPayment | null;
}

const NEW_VISIT: AiSetUpVisit = {
  way: null,
  app: null,
  agreed: false,
  asked: null,
  payment: null,
};

export interface UseAiSetUpVisitResult {
  visit: AiSetUpVisit;
  change: (patch: Partial<AiSetUpVisit>) => void;
}

export function useAiSetUpVisit(): UseAiSetUpVisitResult {
  const queryClient = useQueryClient();
  const page = useContext(NavigationRouteContext)?.key ?? "";
  const { data } = useQuery<AiSetUpVisit>({
    queryKey: queryKeys.aiSetUpVisit(page),
    queryFn: () => NEW_VISIT,
    enabled: false,
    initialData: NEW_VISIT,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const change = useCallback(
    (patch: Partial<AiSetUpVisit>) => {
      queryClient.setQueryData<AiSetUpVisit>(queryKeys.aiSetUpVisit(page), (now) => ({
        ...NEW_VISIT,
        ...now,
        ...patch,
      }));
    },
    [queryClient, page],
  );
  return useMemo(() => ({ visit: data, change }), [data, change]);
}
