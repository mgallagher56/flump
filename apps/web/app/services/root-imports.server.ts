import { createHash } from "node:crypto";
import { ImportBatchListResponse } from "@flump/api-contract";
import { backendFetch } from "./backend-client.server";

/** How long the count is reused: the root loader runs on every page change. */
export const ROOT_IMPORTS_TTL_MS = 30_000;

const MAX_KEPT = 2000;

const kept = new Map<string, { at: number; waiting: number }>();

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
  const key = createHash("sha256").update(accessToken).digest("base64url");
  const hit = kept.get(key);
  if (hit && pathname !== "/" && !isImports(pathname) && now() - hit.at < ROOT_IMPORTS_TTL_MS) {
    return hit.waiting;
  }
  kept.delete(key);
  try {
    // Newest first, and one waits at most 7 days, so the first page holds every one that waits.
    const batches = await backendFetch("/imports", {
      accessToken,
      signal,
      schema: ImportBatchListResponse,
    });
    const waiting = batches.filter((b) => b.status === "staged").length;
    if (!isImports(pathname)) {
      kept.set(key, { at: now(), waiting });
      if (kept.size > MAX_KEPT) {
        const oldest = kept.keys().next().value;
        if (oldest !== undefined) {
          kept.delete(oldest);
        }
      }
    }
    return waiting;
  } catch {
    return 0;
  }
}
