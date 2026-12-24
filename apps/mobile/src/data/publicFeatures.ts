/**
 * The areas open to everyone (`GET /features/public`), the one thing the app may read of Flump with
 * nobody signed in. The same for everyone.
 */
import { PublicFeatureListResponse } from "@flump/api-contract";
import { useQuery } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { queryKeys } from "./queryKeys";

export function usePublicFeatures(enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.publicFeatures(),
    enabled: enabled && api !== null,
    queryFn: async ({ signal }) => {
      if (!api) {
        throw new Error("No API client");
      }
      const open = await api.requestPublic("/features/public", {
        schema: PublicFeatureListResponse,
        signal,
      });
      return open.features;
    },
  });
}
