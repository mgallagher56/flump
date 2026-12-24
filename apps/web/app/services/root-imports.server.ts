import { ImportBatchListResponse } from "@flump/api-contract";
import { backendFetch } from "./backend-client.server";
import { KeptReads } from "./kept-reads.server";

/** How long the count is reused: the root loader runs on every page change. */
export const ROOT_IMPORTS_TTL_MS = 30_000;

const kept = new KeptReads<number>(ROOT_IMPORTS_TTL_MS);

/** Forgets every kept count (tests). */
export function forgetRootImports(): void {
  kept.clear();
}

const isImports = (pathname: string) => /^\/app\/imports(\/|$)/.test(pathname);

/**
 * How many imports wait for the person's review, for the signs on Home, in the menu and in
 * Settings. Zero when it cannot be read: a sign is only shown for an import that is there. Home reads
 * it afresh. So does Imports, which keeps no count of its own, since saving or discarding there changes it before the next page.
 */
export async function loadWaitingImports(
  accessToken: string,
  pathname: string,
  signal?: AbortSignal,
  now: () => number = Date.now,
): Promise<number> {
  const hit = pathname === "/" || isImports(pathname) ? undefined : kept.get(accessToken, now());
  if (hit) {
    return hit.value;
  }
  kept.forget(accessToken);
  try {
    // Newest first, and one waits at most 7 days, so the first page holds every one that waits.
    const batches = await backendFetch("/imports", {
      accessToken,
      signal,
      schema: ImportBatchListResponse,
    });
    const waiting = batches.filter((b) => b.status === "staged").length;
    if (!isImports(pathname)) {
      kept.set(accessToken, waiting, now());
    }
    return waiting;
  } catch {
    return 0;
  }
}
