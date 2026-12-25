import type { RouteErrorPayload } from "./backend-error";

type RootData = Partial<NonNullable<RouteErrorPayload["rootData"]>>;

/**
 * Sessions for somebody with no account, whose figures the product answers itself (Flump's
 * examples). The product registers how; with nothing registered there are none, and every session
 * is a real one.
 */
export interface StandInSessions {
  /** The session of a visitor who has none, at a page that opens to them, or null. */
  sessionFor: (request: Request, pathname: string) => Promise<StandInSession | null>;
  /** The `Set-Cookie` that ends the one a request carries, or null when it carries none. */
  endingCookie: (request: Request) => string | null;
  /** What answers the calls that carry this token, or null when it is a real session's. */
  fetchFor: (accessToken: string) => typeof fetch | null;
  /** What the root loader adds for its pages, for a page refused before that loader runs. */
  rootDataFor: (accessToken: string) => Promise<RootData | null>;
  /** What to say for a save it refused, or null for any other error. */
  refusalOf: (error: unknown) => string | null;
}

export interface StandInSession {
  user: { id: string; email: null };
  /** A name `fetchFor` knows, never a credential. */
  accessToken: string;
  headers: undefined;
}

let sessions: StandInSessions | null = null;

export function registerStandInSessions(registered: StandInSessions): void {
  sessions = registered;
}

export const standInSession = async (
  request: Request,
  pathname: string,
): Promise<StandInSession | null> => (await sessions?.sessionFor(request, pathname)) ?? null;

export const standInEndingCookie = (request: Request): string | null =>
  sessions?.endingCookie(request) ?? null;

export const standInRootData = async (accessToken: string): Promise<RootData | null> =>
  (await sessions?.rootDataFor(accessToken)) ?? null;

export const standInRefusal = (error: unknown): string | null => sessions?.refusalOf(error) ?? null;

/**
 * The `fetch` a session's calls to the backend go through: the network for a real one, and the
 * product's own answers for a stand-in. Every call that carries a session's token must use it
 * (`exampleSession.guard.test.ts`).
 */
export const fetchForSession = (accessToken: string, network: typeof fetch = fetch): typeof fetch =>
  sessions?.fetchFor(accessToken) ?? network;
