/**
 * What the app reads while somebody looks around with an example: an API client of its own, whose
 * `fetch` answers from built-in figures (`@flump/example`), and a query client of its own. Neither
 * can reach Flump, the person's session or anything kept on the phone.
 */
import type { FeatureKey } from "@flump/api-contract";
import type { ExampleId } from "@flump/copy/example";
import { createExampleFetch } from "@flump/example/exampleFetch";
import type { QueryClient } from "@tanstack/react-query";
import { createAppApiClient } from "./apiClient";
import type { ApiClient } from "./apiClient";
import { createQueryClient } from "./queryClient";

export interface ExampleData {
  readonly api: ApiClient;
  readonly queryClient: QueryClient;
  /** Shows another example in the pages already open. */
  show(id: ExampleId): void;
}

export function createExampleData(options: {
  id: ExampleId;
  open: ReadonlyArray<FeatureKey>;
  onSave: () => void;
}): ExampleData {
  const answersFor = (id: ExampleId) =>
    createExampleFetch({ ...options, id, now: () => new Date() });
  let answer = answersFor(options.id);
  const queryClient = createQueryClient();
  return {
    api: createAppApiClient({
      // Reserved for names that must never resolve (RFC 2606), should anything try it.
      apiBaseUrl: "https://example.invalid",
      session: { getAccessToken: () => "example", refresh: async () => "ended" },
      client: { version: "0.0.0", platform: "android" },
      fetch: (input, init) => answer(input, init),
      newIdempotencyKey: () => "example",
    }),
    queryClient,
    show(id) {
      answer = answersFor(id);
      // The pages in view keep their old figures until the new ones are in, a moment later.
      queryClient.removeQueries({ type: "inactive" });
      queryClient.invalidateQueries().catch(() => undefined);
    },
  };
}
