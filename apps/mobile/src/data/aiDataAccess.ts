/**
 * AI data access (owner, 20 Dec 2026) through the data door: `GET /ai-data-access` and the
 * conditional `PUT /ai-data-access`, the same routes web's Connect AI tab uses. What AI may read is
 * the person's privacy choice, so it is read fresh each time and never kept in `offlineCache` or
 * `queryClient` (as the Connect AI tokens are not).
 */
import { BackendError } from "@flump/api-client";
import { AiDataAccessResponse, UpdateAiDataAccessRequest } from "@flump/api-contract";
import type { AiDataSet } from "@flump/api-contract";
import type { ApiClient } from "./apiClient";
import { ifMatchFor } from "./profile";

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("No API client");
  }
  return api;
}

/** The saved choices: nothing shared, names hidden and version 0 for anyone who has not chosen. */
export async function fetchAiDataAccess(
  api: ApiClient | null,
  signal?: AbortSignal,
): Promise<AiDataAccessResponse> {
  return need(api).request("/ai-data-access", { schema: AiDataAccessResponse, signal });
}

/**
 * Saves the whole choice against the version last read: in the body, and as `If-Match` once there
 * is a saved version to match. Throws a BackendError; see `isStaleAiDataAccessSave`.
 */
export async function saveAiDataAccess(
  api: ApiClient | null,
  current: Pick<AiDataAccessResponse, "version" | "updatedAt">,
  choice: { dataSets: ReadonlyArray<AiDataSet>; showPersonalDetails: boolean },
): Promise<AiDataAccessResponse> {
  const body = UpdateAiDataAccessRequest.parse({
    dataSets: [...choice.dataSets],
    showPersonalDetails: choice.showPersonalDetails,
    version: current.version,
  });
  const ifMatch = ifMatchFor(current.updatedAt);
  return need(api).request("/ai-data-access", {
    method: "PUT",
    body,
    schema: AiDataAccessResponse,
    ...(ifMatch && { ifMatch }),
  });
}

/** A save refused as stale: 412 for `If-Match`, or 409 `conflict` for the version in the body. */
export function isStaleAiDataAccessSave(error: unknown): boolean {
  return (
    error instanceof BackendError &&
    (error.status === 412 || (error.status === 409 && error.code === "conflict"))
  );
}
