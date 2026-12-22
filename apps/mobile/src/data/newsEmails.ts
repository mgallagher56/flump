import type { ApiClient } from "@flump/api-client";
/**
 * News and offers by email (`/news-emails`), as web's Settings has it. Online only: not in the
 * offline cache, and a change is never held for later. Joining sends the consent wording's version,
 * so the server records what was agreed to.
 */
import { NEWS_EMAIL_CONSENT, NewsEmailsResponse } from "@flump/api-contract";
import type { UpdateNewsEmailsRequest } from "@flump/api-contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { queryKeys } from "./queryKeys";

const ENDPOINT = "/news-emails";

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("Not signed in");
  }
  return api;
}

/** Whether this account can join, and whether it has. */
export function useNewsEmails(enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.newsEmails(),
    queryFn: ({ signal }) => need(api).request(ENDPOINT, { schema: NewsEmailsResponse, signal }),
    enabled,
  });
}

/** Joins or leaves; the answer replaces the cached choice. */
export function useSetNewsEmails() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (subscribed: boolean) => {
      const body: UpdateNewsEmailsRequest = subscribed
        ? { subscribed, consentVersion: NEWS_EMAIL_CONSENT.version, source: "settings" }
        : { subscribed };
      return need(api).request(ENDPOINT, { method: "PUT", schema: NewsEmailsResponse, body });
    },
    onSuccess: (answer) => queryClient.setQueryData(queryKeys.newsEmails(), answer),
    // A failure (the list closed, or the wording changed): read the choice again.
    onError: () => void queryClient.invalidateQueries({ queryKey: queryKeys.newsEmails() }),
  });
}
