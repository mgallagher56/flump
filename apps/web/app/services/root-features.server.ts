import { createHash } from "node:crypto";
import { FeatureListResponse } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { backendFetch } from "./backend-client.server";

/**
 * How long one person's rollout flags are reused by this server. The root loader runs on every
 * page change, and the flags change only when the owner switches an area, so one backend read per
 * person serves every page they open in this time (hosting cost audit, 11 Dec 2026: fewer backend
 * calls per page view). The backend's own cache is the same length.
 */
export const ROOT_FEATURES_TTL_MS = 30_000;

/** At most this many people's flags are kept; the oldest read is dropped first. */
const MAX_KEPT = 2000;

const kept = new Map<string, { at: number; features: ReadonlyArray<FeatureKey> }>();

/** Forgets every kept read (tests). */
export function forgetRootFeatures(): void {
  kept.clear();
}

/**
 * The areas on for this person (GET /features), or null when they cannot be read. Null means
 * "not known": the app then shows what the person chose, and the backend still refuses an area
 * that is off, so a failed read never opens anything. Kept under a hash of the access token, so
 * the answer is only ever reused for the session it was read for and the token itself is not kept.
 */
export async function loadRootFeatures(
  accessToken: string,
  signal?: AbortSignal,
  now: () => number = Date.now,
): Promise<ReadonlyArray<FeatureKey> | null> {
  const key = createHash("sha256").update(accessToken).digest("base64url");
  const hit = kept.get(key);
  if (hit && now() - hit.at < ROOT_FEATURES_TTL_MS) {
    return hit.features;
  }
  try {
    const { features } = await backendFetch("/features", {
      accessToken,
      signal,
      schema: FeatureListResponse,
    });
    kept.delete(key);
    kept.set(key, { at: now(), features });
    if (kept.size > MAX_KEPT) {
      const oldest = kept.keys().next().value;
      if (oldest !== undefined) {
        kept.delete(oldest);
      }
    }
    return features;
  } catch {
    return hit?.features ?? null;
  }
}
