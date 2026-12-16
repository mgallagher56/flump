import fs from "node:fs";
import path from "node:path";
import { isFeatureKey } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";

type Env = Record<string, string | undefined>;
type Fetch = (url: string, init: { signal: AbortSignal }) => Promise<Response>;

/** Where the build writes the list; `vite.config.ts` reads it into both bundles. */
export const OPEN_AREAS_FILE = path.resolve(import.meta.dirname, "../dist/open-areas.json");

/** A build that cannot reach the backend gives up rather than hanging. */
const TIMEOUT_MS = 15_000;

/**
 * The rollout areas on for everyone (plan "Flump feature flags and gradual rollout"), read once at
 * build time from the backend's public list (`GET /v1/features/public`: area keys only, no sign-in).
 * `FLUMP_API_URL` is the backend's origin. Unset (local builds, tests, a deploy not set up yet), the
 * answer is null and every area shows as it does today. Set, the list must be read: a failed or
 * malformed answer fails the build, so the site never claims an area is open on a guess, and the
 * host keeps serving the last good build.
 */
export async function fetchOpenAreas(
  env: Env = process.env,
  fetchImpl: Fetch = fetch,
): Promise<ReadonlyArray<FeatureKey> | null> {
  const origin = env.FLUMP_API_URL?.trim();
  if (!origin) {
    return null;
  }
  const url = `${origin.replace(/\/+$/, "")}/v1/features/public`;
  const response = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) {
    throw new Error(`Could not read the open areas from ${url}: HTTP ${response.status}`);
  }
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

/** Writes the list (or null) for the bundles to read, replacing any left from an earlier build. */
export async function writeOpenAreas(
  env: Env = process.env,
  fetchImpl: Fetch = fetch,
  file: string = OPEN_AREAS_FILE,
): Promise<ReadonlyArray<FeatureKey> | null> {
  const areas = await fetchOpenAreas(env, fetchImpl);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(areas)}\n`);
  return areas;
}

if (import.meta.main) {
  const areas = await writeOpenAreas();
  // oxlint-disable-next-line eslint/no-console -- CLI entry point: reports what the build will show.
  console.log(
    areas === null
      ? "open-areas: FLUMP_API_URL not set, every area shows as open"
      : `open-areas: ${areas.length} areas on for everyone (${areas.join(", ")})`,
  );
}
