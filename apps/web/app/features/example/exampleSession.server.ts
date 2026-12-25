import type { FeatureKey } from "@flump/api-contract";
import { EXAMPLE_IDS, EXAMPLE_NOTICE } from "@flump/copy/example";
import type { ExampleId } from "@flump/copy/example";
import { exampleDetails } from "@flump/example/details";
import { createExampleFetch } from "@flump/example/exampleFetch";
import { examplesOffered } from "@flump/example/people";
import type { ExampleShown } from "~/hooks/useExample";
import { isExampleReadOnly } from "~/services/exampleRefusal";
import { readPublicFeatures } from "~/services/public-features.server";
import { registerStandInSessions } from "~/services/standInSession.server";
import type { StandInSession } from "~/services/standInSession.server";
import { clearExampleCookie, readExampleCookie } from "./exampleCookie.server";
import { opensInExample } from "./examplePaths";

/**
 * Stands where an access token does while somebody looks around with an example. It is a name, not
 * a credential: the backend would refuse it, and `exampleFetchFor` keeps it from being sent there.
 */
const TOKEN_PREFIX = "example-figures:";

const OPEN_AREAS_TTL_MS = 30_000;
/** After a read that failed. */
const RETRY_AFTER_MS = 5000;
let kept: { until: number; areas: ReadonlyArray<FeatureKey> } | null = null;
/** The read under way, which everybody asking meanwhile shares. */
let reading: Promise<ReadonlyArray<FeatureKey>> | null = null;

/** Forgets the kept list (tests). */
export function forgetOpenAreas(): void {
  kept = null;
  reading = null;
}

/** The areas open to everyone, kept as long as a person's own are: a page asks many times. */
async function openAreas(): Promise<ReadonlyArray<FeatureKey>> {
  if (kept && Date.now() < kept.until) {
    return kept.areas;
  }
  reading ??= readOpenAreas();
  return reading;
}

async function readOpenAreas(): Promise<ReadonlyArray<FeatureKey>> {
  let areas: ReadonlyArray<FeatureKey>;
  let ttl = OPEN_AREAS_TTL_MS;
  try {
    areas = await readPublicFeatures();
  } catch {
    // The last list read, so that one failed read does not shut an example somebody is looking at.
    areas = kept?.areas ?? [];
    ttl = RETRY_AFTER_MS;
  }
  kept = { until: Date.now() + ttl, areas };
  reading = null;
  return areas;
}

/** The example a session's token names, or null for a real session's. */
function exampleOfToken(accessToken: string | null | undefined): ExampleId | null {
  return EXAMPLE_IDS.find((id) => accessToken === `${TOKEN_PREFIX}${id}`) ?? null;
}

/** The examples a visitor can choose from now: none while the area is closed. */
export async function offeredExamples(): Promise<ReadonlyArray<ExampleId>> {
  const open = await openAreas();
  return open.includes("exampleView") ? examplesOffered(open) : [];
}

/** How long another page waits to know whether to mention the examples. */
const MENTION_WAIT_MS = 300;

/** Whether to mention the examples on a page about something else, which never waits long for it. */
export async function hasExamplesNow(): Promise<boolean> {
  const tooSlow = new Promise<ReadonlyArray<ExampleId>>((resolve) => {
    setTimeout(() => resolve([]), MENTION_WAIT_MS);
  });
  return (await Promise.race([offeredExamples(), tooSlow])).length > 0;
}

/** The example chosen, or null when there is none or it is not offered now. */
export async function chosenExample(request: Request): Promise<ExampleId | null> {
  const id = readExampleCookie(request);
  return id && (await offeredExamples()).includes(id) ? id : null;
}

/** What the app shows around an example's pages, or null for a real session or none. */
export async function exampleShown(accessToken: string | null): Promise<ExampleShown | null> {
  const id = exampleOfToken(accessToken);
  return id && { id, offered: await offeredExamples(), details: exampleDetails(id) };
}

/**
 * The session of somebody looking around at a page an example opens, or null. Only asked once there
 * is no real session, so an example never stands in front of an account. `pathname` is the page's
 * own, never a client navigation's `.data` address.
 */
async function exampleSession(request: Request, pathname: string): Promise<StandInSession | null> {
  const id = opensInExample(pathname) ? await chosenExample(request) : null;
  if (!id) {
    return null;
  }
  return {
    user: { id: `example-${id}`, email: null },
    accessToken: `${TOKEN_PREFIX}${id}`,
    headers: undefined,
  };
}

/** Answers an example's calls from the built-in figures, which have no way to a network. */
function exampleFetchFor(accessToken: string): typeof fetch | null {
  const id = exampleOfToken(accessToken);
  if (!id) {
    return null;
  }
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const open = await openAreas();
    return createExampleFetch({ id, open, now: () => new Date(), onSave: () => undefined })(
      input,
      init,
    );
  };
}

registerStandInSessions({
  sessionFor: exampleSession,
  endingCookie: (request) => (readExampleCookie(request) ? clearExampleCookie(request) : null),
  fetchFor: exampleFetchFor,
  rootDataFor: async (accessToken) => {
    const example = await exampleShown(accessToken);
    return example && { example };
  },
  refusalOf: (error) => (isExampleReadOnly(error) ? EXAMPLE_NOTICE.message : null),
});
