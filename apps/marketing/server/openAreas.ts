import fs from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { isFeatureKey } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";

type Env = Record<string, string | undefined>;
type Fetch = (url: string, init: { signal: AbortSignal }) => Promise<Response>;

/** Where the build writes the list; `vite.config.ts` reads it into both bundles. */
export const OPEN_AREAS_FILE = path.resolve(import.meta.dirname, "../dist/open-areas.json");

/** One read that cannot reach the backend gives up rather than hanging. */
const TIMEOUT_MS = 15_000;

/**
 * A release starts the backend and the site builds from one merge, so the site can ask before the
 * new backend is serving the route (404 from the old release, or a 5xx or no answer while it
 * swaps). Those answers are retried for about five minutes; anything else fails at once.
 */
export type Retry = {
  readonly attempts: number;
  readonly intervalMs: number;
  readonly sleep: (ms: number) => Promise<void>;
};
const DEFAULT_RETRY: Retry = {
  attempts: 30,
  intervalMs: 10_000,
  sleep,
};

/** The backend is not serving the route yet: worth another try. A 4xx other than 404 is not. */
class NotReadyError extends Error {}
const notReady = (status: number) => status === 404 || status >= 500;

/**
 * The rollout areas on for everyone (plan "Flump feature flags and gradual rollout"), read once at
 * build time from the backend's public list (`GET /v1/features/public`: area keys only, no sign-in).
 * `FLUMP_API_URL` is the backend's origin. Unset (local builds, tests, a deploy not set up yet), the
 * answer is null and what has its own switch counts as closed. Set, the list must be read: a failed or
 * malformed answer fails the build, so the site never claims an area is open on a guess, and the
 * host keeps serving the last good build. A backend that is not serving the route yet is retried
 * (see `Retry`), and if it never does, the build still fails loudly with the last answer.
 */
export async function fetchOpenAreas(
  env: Env = process.env,
  fetchImpl: Fetch = fetch,
  retry: Retry = DEFAULT_RETRY,
): Promise<ReadonlyArray<FeatureKey> | null> {
  const origin = env.FLUMP_API_URL?.trim();
  if (!origin) {
    return null;
  }
  const url = `${origin.replace(/\/+$/, "")}/v1/features/public`;
  const response = await readWithRetry(url, fetchImpl, retry);
  const body: unknown = await response.json();
  const features =
    typeof body === "object" && body !== null && "features" in body ? body.features : undefined;
  if (!Array.isArray(features) || !features.every((key) => typeof key === "string")) {
    throw new Error(`The open areas from ${url} are not a list of area keys`);
  }
  // A key this build does not know (a newer backend) is left out, so it opens nothing here, and a
  // release that builds the site against the older backend still running never fails on one.
  return features.filter(isFeatureKey);
}

async function readWithRetry(url: string, fetchImpl: Fetch, retry: Retry): Promise<Response> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (response.ok) {
        return response;
      }
      const message = `Could not read the open areas from ${url}: HTTP ${response.status}`;
      throw notReady(response.status) ? new NotReadyError(message) : new Error(message);
    } catch (error) {
      // A thrown fetch (refused, reset, timed out) is a TypeError or abort: also not ready yet.
      const retryable =
        error instanceof NotReadyError ||
        error instanceof TypeError ||
        error instanceof DOMException;
      if (!retryable || attempt >= retry.attempts) {
        throw error;
      }
      await retry.sleep(retry.intervalMs);
    }
  }
}

/** Writes the list (or null) for the bundles to read, replacing any left from an earlier build. */
export async function writeOpenAreas(
  env: Env = process.env,
  fetchImpl: Fetch = fetch,
  file: string = OPEN_AREAS_FILE,
  retry: Retry = DEFAULT_RETRY,
): Promise<ReadonlyArray<FeatureKey> | null> {
  const areas = await fetchOpenAreas(env, fetchImpl, retry);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(areas)}\n`);
  return areas;
}

/**
 * Gives code the server runs from source (the sitemap, canonical links, the prerender's list of
 * pages) the list the bundles were built with: `src/utils/openAreas.ts` reads this global, which the
 * build writes into the bundles only. No file means "not known", so every switch counts as closed.
 */
export function provideOpenAreas(file: string = OPEN_AREAS_FILE): void {
  const areas: unknown = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
  Object.assign(globalThis, { __FLUMP_OPEN_AREAS__: areas });
}

if (import.meta.main) {
  const areas = await writeOpenAreas();
  // oxlint-disable-next-line eslint/no-console -- CLI entry point: reports what the build will show.
  console.log(
    areas === null
      ? "open-areas: FLUMP_API_URL not set, features with their own switch are left out"
      : `open-areas: ${areas.length} areas on for everyone (${areas.join(", ")})`,
  );
}
