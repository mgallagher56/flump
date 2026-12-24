import type { Session } from "./session";
import type { SessionState } from "./sessionMachine";
import type { AppSession } from "./SessionProvider";

const SIGNED_IN: SessionState = { status: "signedIn" };
const nothing = async () => undefined;

/**
 * The session the pages see while somebody looks around with an example. It reads as signed in and
 * does nothing: it holds no token, reaches no server and clears nothing. The person's real session
 * stays signed out beside it.
 */
const EXAMPLE_SESSION: Session = {
  getState: () => SIGNED_IN,
  subscribe: () => () => undefined,
  restore: nothing,
  retry: nothing,
  reconnect: nothing,
  connectionLost: () => undefined,
  isRestoredOffline: () => false,
  cacheOwner: async () => null,
  signIn: nothing,
  signInWithTokens: nothing,
  signOut: nothing,
  getAccessToken: () => null,
  refresh: async () => "ended",
  reauthenticate: async () => "cancelled",
  deletionPending: () => undefined,
  accountDeleted: nothing,
  acknowledgeDeletion: () => undefined,
};

/**
 * Only the public addresses are the app's own. Every part that keeps something on the phone (the
 * offline copy, waiting edits, reminders, widgets, the app lock) is left out, so none runs.
 */
export function exampleSession(app: AppSession, api: AppSession["api"]): AppSession {
  return {
    session: EXAMPLE_SESSION,
    api,
    marketingOrigin: app.marketingOrigin,
    webAppOrigin: app.webAppOrigin,
    apiBaseUrl: app.apiBaseUrl,
  };
}
