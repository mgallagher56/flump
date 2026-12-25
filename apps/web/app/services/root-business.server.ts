import { BusinessOverviewResponse } from "@flump/api-contract";
import { needsBusinessName } from "~/hooks/useSpaces";
import type { SpaceProfile } from "~/hooks/useSpaces";
import type { RolloutFeatures } from "~/utils/rollout";
import { backendFetch } from "./backend-client.server";
import { KeptReads } from "./kept-reads.server";

/** How long the name is reused: the root loader runs on every page change. */
export const ROOT_BUSINESS_TTL_MS = 30_000;

const kept = new KeptReads<string | null>(ROOT_BUSINESS_TTL_MS);

/** Forgets every kept name (tests). */
export function forgetRootBusinesses(): void {
  kept.clear();
}

/** After a save of the name, so the next page shows the new one. */
export function forgetRootBusiness(accessToken: string): void {
  kept.forget(accessToken);
}

/**
 * The name of the person's business, for the switch in the header. Null when they have set up
 * none, and undefined when it cannot be read.
 */
export async function loadBusinessName(
  accessToken: string,
  signal?: AbortSignal,
  now: () => number = Date.now,
): Promise<string | null | undefined> {
  const hit = kept.get(accessToken, now());
  if (hit) {
    return hit.value;
  }
  try {
    const { business } = await backendFetch("/business", {
      accessToken,
      signal,
      schema: BusinessOverviewResponse,
    });
    const name = business?.name ?? null;
    kept.set(accessToken, name, now());
    return name;
  } catch {
    return undefined;
  }
}

/**
 * The name for the page's frame: null where the frame has no use for it, so nothing is asked. The
 * root loader and the area gate both read it here, so a refused page has the same switch as any other.
 */
export async function loadFrameBusinessName(
  accessToken: string | null | undefined,
  {
    profile,
    features,
    pathname,
    signal,
  }: {
    profile: SpaceProfile | null;
    features: RolloutFeatures;
    pathname: string;
    signal?: AbortSignal;
  },
): Promise<string | null | undefined> {
  return accessToken && needsBusinessName(profile, features, pathname)
    ? await loadBusinessName(accessToken, signal)
    : null;
}
