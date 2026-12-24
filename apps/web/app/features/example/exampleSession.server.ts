import type { FeatureKey } from "@flump/api-contract";
import { EXAMPLE_IDS } from "@flump/copy/example";
import type { ExampleId } from "@flump/copy/example";
import { createExampleFetch } from "@flump/example/exampleFetch";
import { readExampleCookie } from "./exampleCookie.server";

/**
 * Stands where an access token does while somebody looks around with an example. It is a name, not
 * a credential: the backend would refuse it, and `exampleFetchFor` keeps it from being sent there.
 */
const TOKEN_PREFIX = "example-figures:";

const OPEN_AREAS_TTL_MS = 30_000;
let kept: { at: number; areas: ReadonlyArray<FeatureKey> } | null = null;

/** Forgets the kept list (tests). */
export function forgetOpenAreas(): void {
  kept = null;
}

/** The areas open to everyone, kept as long as a person's own are: a page asks many times. */
async function openAreas(): Promise<ReadonlyArray<FeatureKey>> {
  if (kept && Date.now() - kept.at < OPEN_AREAS_TTL_MS) {
    return kept.areas;
  }
  // Loaded when first needed: it reads the backend's address, which the session helpers must not
  // need before their own start-up checks have run.
  const { loadPublicFeatures } = await import("~/services/public-features.server");
  const areas = await loadPublicFeatures();
  // None is also the answer when they cannot be read, so it is asked again.
  kept = areas.length > 0 ? { at: Date.now(), areas } : null;
  return areas;
}

export interface ExampleSession {
  user: { id: string; email: null };
  accessToken: string;
  headers: undefined;
}

/** The example a session's token names, or null for a real session's. */
function exampleOfToken(accessToken: string | null | undefined): ExampleId | null {
  return EXAMPLE_IDS.find((id) => accessToken === `${TOKEN_PREFIX}${id}`) ?? null;
}

/**
 * The session of somebody looking around, or null when they are not or the area has closed. Only
 * asked once there is no real session, so an example never stands in front of an account.
 */
export async function exampleSession(request: Request): Promise<ExampleSession | null> {
  const id = readExampleCookie(request);
  if (!id || !(await openAreas()).includes("exampleView")) {
    return null;
  }
  return {
    user: { id: `example-${id}`, email: null },
    accessToken: `${TOKEN_PREFIX}${id}`,
    headers: undefined,
  };
}

/**
 * The `fetch` a session's calls to the backend go through: the network for a real one, and the
 * built-in figures, which have no way to a network, for an example. Every call that carries a
 * session's token must use it (`exampleSession.guard.test.ts`).
 */
export function fetchForSession(accessToken: string, network: typeof fetch = fetch): typeof fetch {
  const id = exampleOfToken(accessToken);
  if (id === null) {
    return network;
  }
  return async (input, init) => {
    const open = await openAreas();
    return createExampleFetch({ id, open, now: () => new Date(), onSave: () => undefined })(
      input,
      init,
    );
  };
}
