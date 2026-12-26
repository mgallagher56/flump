/**
 * The session controller (plan section 5.2): sign-in through the system browser sheet with PKCE,
 * restore on launch, refresh, and sign-out. Everything it touches is injected (`authDeps.ts` gives
 * the real ones), so every path is tested without a phone.
 *
 * Rules it keeps:
 * - The access token lives in memory only; the refresh token only in the token store.
 * - A new refresh token is saved before the new access token is used.
 * - Only a rejected refresh (WorkOS `invalid_grant`) or a refused fresh token ends a session and
 *   clears the device. A network failure never does.
 * - Sign-out clears the device first, with no network, then asks the backend to revoke the
 *   WorkOS session. It never opens a browser.
 * - The app never reads token lifetimes or the issuer: it refreshes when the API answers 401, and
 *   the backend checks the issuer. So a different lifetime or issuer cannot wrongly sign anyone in;
 *   a token the backend refuses ends the session (`checkAccount` gives `unauthorised`).
 */
import type { AuthConfig } from "../config";
import type { ServerSignOutResult } from "../data/serverSignOut";
import type { TokenResult, WorkosClient } from "../data/workos";
import { buildAuthorizeUrl, parseCallback } from "./authorizeUrl";
import type { AuthorizeScreen } from "./authorizeUrl";
import { readClaims } from "./claims";
import { base64Url, createPkce, createState } from "./pkce";
import type { PkceCrypto } from "./pkce";
import { INITIAL_STATE, sessionReducer } from "./sessionMachine";
import type { SessionEvent, SessionState } from "./sessionMachine";
import { OWNER_UNAVAILABLE } from "./tokenStore";
import type { CacheOwner, TokenStore } from "./tokenStore";

/** What the system browser sheet returned: the redirect it stopped at, or nothing. */
export type BrowserResult = { type: "success"; url: string } | { type: "closed" };

/** The account check after sign-in: `GET /v1/user-profile` with the new token. */
export type AccountCheck =
  | "ok"
  | "terms-not-accepted"
  | "unauthorised"
  | "unavailable"
  /** 410 `account_deleted`: the data is erased but the login remains (E12 S9). */
  | "account-deleted";

/** As `@flump/api-client`'s `RefreshOutcome`. */
type RefreshOutcome = "refreshed" | "ended" | "retryable";

/**
 * What a re-authentication for a recent sign-in came to (E12 S9). `confirmed`: the same person
 * signed in again and the session now carries the fresh sign-in. `differentAccount`: someone else
 * signed in; their tokens were dropped and the current session kept. `offline`: Flump could not be
 * reached, so no browser opened. Nothing else changes anything.
 */
export type ReauthResult =
  | "confirmed"
  | "differentAccount"
  | "cancelled"
  | "failed"
  | "offline"
  | "unavailable";

/** The states a re-authentication may start from: signed in, with a live login. */
const REAUTH_FROM: ReadonlySet<SessionState["status"]> = new Set<SessionState["status"]>([
  "signedIn",
  "termsRequired",
  "deletionPending",
]);

export interface SessionDeps {
  config: Pick<AuthConfig, "authBaseUrl" | "clientId" | "redirectUri">;
  crypto: PkceCrypto;
  workos: WorkosClient;
  tokens: TokenStore;
  openBrowser(url: string, redirectUri: string): Promise<BrowserResult>;
  checkAccount(): Promise<AccountCheck>;
  /** `POST /v1/session/sign-out` with exactly this access token: the backend revokes its `sid`. */
  endServerSession(accessToken: string): Promise<ServerSignOutResult>;
  /**
   * Runs once, before the first read of the store on launch: on iOS, clears a Keychain item left
   * by an earlier installation (`reinstall.ts`). Must not throw.
   */
  beforeFirstRestore?(): Promise<void>;
  /**
   * Clears what else the device keeps for this person (the open app lock, export files; E12 S9).
   * Runs after the tokens are cleared on sign-out, session end and deletion. Never the theme.
   */
  wipeDevice?(): Promise<void>;
  /**
   * Forgets the offline cache (E12 S7). Runs with every wipe above, and also before every new
   * sign-in, on a launch with no stored session and when a re-sign-in brings back someone else, so
   * no cache ever outlives the session that saved it. Must not throw.
   */
  clearCache?(): Promise<void>;
  /**
   * Forgets the edits waiting to sync (`data/outbox.ts`, 11 December 2026), and sets the home screen
   * widgets back to only opening the app (F4). Runs with every wipe
   * above, on a launch with no stored session, before every new sign-in, and when Flump says the
   * account is erased. Not when new terms wait to be accepted, nor when
   * a re-sign-in brings back someone else: the session they belong to is still this one, and the
   * file is sealed for its person. Must not throw.
   */
  clearEdits?(): Promise<void>;
  /**
   * Cancels the reminders scheduled on this phone and forgets their choices. `wipeDevice` does it
   * too; this runs where the rest of the device is kept but no reminder may still come: Flump says
   * the account is erased, and a launch with no stored session, in case
   * a wipe was cut short.
   */
  clearReminders?(): Promise<void>;
  /** Forgets this phone's sign-in pass, once the account it belonged to is deleted. */
  clearSignInPass?(): Promise<void>;
  /**
   * Forgets the Group expenses link last opened (`device/splitLink.ts`), whose group shows with
   * nobody signed in. Runs before the session leaves signedIn, so the group is never on show in
   * between. `starting`: the stored session turned out to be over as the app started, so a link that
   * opened the app just now is kept. Must not throw.
   */
  clearSplitLink?(starting: boolean): void;
  /**
   * The person has just typed their sign-in, so the app lock goes on to choosing a PIN. Never for a
   * restored session. Must not throw.
   */
  signedInNow?(): Promise<void>;
  /**
   * "Sign in again" starts; the answer is called when it is over, with whether the same person signed
   * in. The app lock holds until then. Must not throw.
   */
  signInAgainStarted?(): (confirmed: boolean) => void;
}

export interface Session {
  getState: () => SessionState;
  subscribe(listener: (state: SessionState) => void): () => void;
  /** On launch: use a stored refresh token if there is one. */
  restore(): Promise<void>;
  /** From `restoredOffline`: try again, showing the loading screen. */
  retry(): Promise<void>;
  /**
   * From `restoredOffline`, quietly (E12 S7): one refresh and account check while the saved figures
   * stay on screen. Signed in again on success; still offline on a network failure; ended only as
   * any refresh ends a session. Calls made while one runs share it. Never rejects.
   */
  reconnect: () => Promise<void>;
  /**
   * The phone's connection dropped (E12 S7 follow-up): from signedIn only, the same offline state a
   * launch with no network gives. The access token leaves memory, so reads wait for a reconnect as
   * they do after an offline launch; the refresh token and the offline cache stay exactly as they
   * were. Anything else is left unchanged.
   */
  connectionLost(): void;
  /** Whether the state is restoredOffline right now (E12 S7: the cache's last check). */
  isRestoredOffline(): boolean;
  /**
   * The hashed owner of the stored session, for the offline cache's seal: null when none,
   * `OWNER_UNAVAILABLE` when the store could not be read just now.
   */
  cacheOwner(): Promise<CacheOwner>;
  signIn(screen?: AuthorizeScreen): Promise<void>;
  /** Signs in with the tokens Flump's server got for an emailed code. */
  signInWithTokens(result: Extract<TokenResult, { ok: true }>): Promise<void>;
  signOut(): Promise<void>;
  /** For the API client: the access token in memory. */
  getAccessToken(): string | null;
  /** For the API client's `onUnauthorised`: one refresh shared by every caller. */
  refresh(): Promise<RefreshOutcome>;
  /**
   * For a recent sign-in (E12 S9): the same system-browser sign-in, which always asks again
   * (`max_age=0`). Never leaves the current state and never deletes anything.
   */
  reauthenticate(): Promise<ReauthResult>;
  /** The delete answered `identity_pending`, or a read answered 410: show the last step. */
  deletionPending(): void;
  /** The delete answered `deleted`: wipe the device as sign-out does, with no server call. */
  accountDeleted(): Promise<void>;
  /** From the deletion confirmation, on to the sign-in screen. */
  acknowledgeDeletion(): void;
}

export function createSession(deps: SessionDeps): Session {
  let state: SessionState = INITIAL_STATE;
  let accessToken: string | null = null;
  let refreshing: Promise<RefreshOutcome> | null = null;
  /**
   * Bumped whenever the device is cleared. A WorkOS answer that arrives after a clear (sign-out
   * during a refresh or a code exchange) belongs to a session that is gone and is dropped unsaved.
   */
  let epoch = 0;
  /**
   * Bumped when the connection drops mid-session. A refresh that started before a drop and lands
   * after it must not put an access token back while offline: only a reconnect's account check may.
   */
  let drops = 0;
  /** Still on the first loading screen: nothing has been shown to anybody yet. */
  let starting = true;
  const listeners = new Set<(state: SessionState) => void>();

  function dispatch(event: SessionEvent) {
    const next = sessionReducer(state, event);
    if (next === state) {
      return;
    }
    state = next;
    starting = false;
    for (const listener of listeners) {
      listener(state);
    }
  }

  /** Clears memory and the store. The store's failure is not fatal: memory is already clear. */
  async function clearDevice() {
    epoch += 1;
    accessToken = null;
    await deps.tokens.clear();
  }

  /** Then the rest of what the device keeps for this person. Its failure stops nothing. */
  async function wipeRest() {
    await clearCache();
    await clearEdits();
    try {
      await deps.wipeDevice?.();
    } catch {
      // The tokens are gone already; files and reminders left behind go on the next launch.
    }
  }

  /** The waiting edits. Their failure stops nothing: the key is gone or the file never opens. */
  async function clearEdits() {
    try {
      await deps.clearEdits?.();
    } catch {
      // A stand-in might throw; the real one never does.
    }
  }

  /** The scheduled reminders alone. Their failure stops nothing. */
  async function clearReminders() {
    try {
      await deps.clearReminders?.();
    } catch {
      // Tried again on the next launch with no session.
    }
  }

  /** The offline cache alone. Its failure stops nothing: its key is gone or it is never read. */
  async function clearCache() {
    try {
      await deps.clearCache?.();
    } catch {
      // `OfflineCache.wipe` never throws; a stand-in might.
    }
  }

  /**
   * The session leaves signedIn (or restoredOffline) before the wipe, which clears the app lock
   * and allows screen capture: done the other way round, the gate would mount the signed-in
   * shell, capturable, until the event came.
   */
  async function endSession() {
    deps.clearSplitLink?.(starting);
    await clearDevice();
    dispatch({ type: "SESSION_ENDED" });
    await wipeRest();
  }

  /**
   * Saves the new refresh token first; only then does the new access token go into use. Returns
   * false, saving nothing, when the device was cleared since `startedAt`.
   */
  async function adopt(result: Extract<TokenResult, { ok: true }>, startedAt: number) {
    if (epoch !== startedAt) {
      return false;
    }
    await deps.tokens.save(result.tokens.refreshToken);
    if (epoch !== startedAt) {
      // Cleared while saving: take the new token back out.
      await deps.tokens.clear();
      return false;
    }
    await saveOwner(result.tokens.accessToken);
    if (epoch !== startedAt) {
      await deps.tokens.clear();
      return false;
    }
    accessToken = result.tokens.accessToken;
    return true;
  }

  /**
   * Records whose session this is, as a SHA-256 of the token's `sub` (E12 S7), for the offline
   * cache's seal. Best effort: a token with no readable person, or a store that refuses, leaves no
   * owner, which only turns the cache off. Never throws.
   */
  async function saveOwner(token: string) {
    if (!deps.tokens.saveOwner) {
      return;
    }
    try {
      const sub = subjectOf(token);
      await deps.tokens.saveOwner(sub ? base64Url(await deps.crypto.sha256(sub)) : "");
    } catch {
      // `saveOwner` removes an older owner itself when it cannot save.
    }
  }

  /** After new tokens: does the API take the token, and can this person's data be shown? */
  async function settle() {
    const account = await deps.checkAccount();
    if (account === "ok") {
      dispatch({ type: "SIGNED_IN" });
    } else if (account === "terms-not-accepted") {
      await leaveData({ type: "TERMS_REQUIRED" });
    } else if (account === "unavailable") {
      dispatch({ type: "OFFLINE" });
    } else if (account === "account-deleted") {
      await leaveData({ type: "DELETION_PENDING" });
    } else {
      await endSession();
    }
  }

  /**
   * A state where screens hold no figures (terms to accept, an erased account): saved figures
   * from before must not come back on a later offline start, so the cache goes too (E12 S7).
   */
  async function leaveData(event: SessionEvent) {
    dispatch(event);
    await clearCache();
    // New terms to accept: the edits wait for the person, who is still this session's.
    // So do the reminders. Otherwise a reminder would name a date Flump no longer holds or shows.
    if (event.type !== "TERMS_REQUIRED") {
      await clearEdits();
      await clearReminders();
    }
  }

  function refresh(): Promise<RefreshOutcome> {
    // Signing out: the refresh token is still on the phone until the device is cleared, and a
    // request refused for the token just dropped must not bring a new one back.
    if (state.status === "signingOut") {
      return Promise.resolve("ended");
    }
    if (!refreshing) {
      refreshing = (async (): Promise<RefreshOutcome> => {
        let stored: string | null;
        try {
          stored = await deps.tokens.read();
        } catch {
          return "retryable";
        }
        if (!stored) {
          await endSession();
          return "ended";
        }
        const startedAt = epoch;
        const dropsAtStart = drops;
        const result = await deps.workos.refresh(stored);
        // Signed out while WorkOS answered: nothing to save, nothing more to end.
        if (epoch !== startedAt) {
          return "ended";
        }
        if (result.ok) {
          try {
            if (!(await adopt(result, startedAt))) {
              return "ended";
            }
            // Dropped while WorkOS answered: the new refresh token is kept (it is the live one),
            // but no read goes to Flump until a reconnect's account check passes.
            if (drops !== dropsAtStart && state.status === "restoredOffline") {
              accessToken = null;
            }
          } catch {
            // The store refused the new token. The old one may be spent; the next refresh will say.
            return "retryable";
          }
          return "refreshed";
        }
        if (result.reason === "rejected") {
          await endSession();
          return "ended";
        }
        return "retryable";
      })().finally(() => {
        refreshing = null;
      });
    }
    return refreshing;
  }

  let prepared = false;

  async function restore() {
    if (state.status !== "loading") {
      return;
    }
    if (!prepared) {
      prepared = true;
      await deps.beforeFirstRestore?.();
    }
    let stored: string | null;
    try {
      stored = await deps.tokens.read();
    } catch {
      // The store could not be read now (an iPhone still locked): keep the token, try again later.
      return dispatch({ type: "OFFLINE" });
    }
    if (!stored) {
      // Nobody is signed in: a cache left by a wipe that failed, or a restored backup, goes now.
      await clearCache();
      await clearEdits();
      await clearReminders();
      return dispatch({ type: "NO_SESSION" });
    }
    const outcome = await refresh();
    if (outcome === "refreshed") {
      await settle();
    } else if (outcome === "retryable") {
      dispatch({ type: "OFFLINE" });
    }
    // "ended" has already moved to sessionEnded.
  }

  async function signIn(screen: AuthorizeScreen = "sign-in") {
    if (state.status !== "signedOut" && state.status !== "sessionEnded") {
      return;
    }
    dispatch({ type: "SIGN_IN_STARTED" });
    // Every sign-in starts with no saved figures and no waiting edits, whoever signed in last.
    await clearCache();
    await clearEdits();
    const startedAt = epoch;
    try {
      const { verifier, challenge } = await createPkce(deps.crypto);
      const expectedState = createState(deps.crypto);
      const url = buildAuthorizeUrl(deps.config, { challenge, state: expectedState }, screen);
      const browser = await deps.openBrowser(url, deps.config.redirectUri);
      if (browser.type !== "success") {
        return dispatch({ type: "SIGN_IN_CANCELLED" });
      }

      const callback = parseCallback(browser.url, deps.config.redirectUri, expectedState);
      if (callback.kind === "denied") {
        return dispatch({ type: "SIGN_IN_FAILED", notice: "denied" });
      }
      if (callback.kind !== "code") {
        return dispatch({ type: "SIGN_IN_FAILED", notice: "failed" });
      }

      const exchanged = await deps.workos.exchangeCode(callback.code, verifier);
      if (!exchanged.ok) {
        const notice = exchanged.reason === "unavailable" ? "unavailable" : "failed";
        return dispatch({ type: "SIGN_IN_FAILED", notice });
      }
      if (!(await adopt(exchanged, startedAt))) {
        return;
      }
      await deps.signedInNow?.();
      await settle();
    } catch {
      // The secure store or the browser failed. Leave nothing half signed in.
      await clearDevice();
      dispatch({ type: "SIGN_IN_FAILED", notice: "failed" });
    }
  }

  async function signInWithTokens(result: Extract<TokenResult, { ok: true }>) {
    if (state.status !== "signedOut" && state.status !== "sessionEnded") {
      return;
    }
    dispatch({ type: "SIGN_IN_STARTED" });
    await clearCache();
    await clearEdits();
    const startedAt = epoch;
    try {
      if (await adopt(result, startedAt)) {
        await deps.signedInNow?.();
        await settle();
      }
    } catch {
      await clearDevice();
      dispatch({ type: "SIGN_IN_FAILED", notice: "failed" });
    }
  }

  const isRestoredOffline = () => state.status === "restoredOffline";

  let reconnecting: Promise<void> | null = null;

  function reconnect(): Promise<void> {
    if (state.status !== "restoredOffline") {
      return Promise.resolve();
    }
    if (!reconnecting) {
      reconnecting = (async () => {
        let outcome = await refresh();
        // Joined a refresh begun before the connection dropped: it saved the new refresh token but
        // kept no access token, so the account check would wait on this reconnect. Refresh once more
        // (now offline, it keeps its token) before the check.
        if (outcome === "refreshed" && !accessToken && state.status === "restoredOffline") {
          outcome = await refresh();
        }
        if (outcome !== "refreshed" || !accessToken) {
          return;
        }
        if (state.status !== "restoredOffline") {
          return;
        }
        await settle();
        // Still offline (the account check did not answer): drop the new access token, so no read
        // goes to Flump before the check passes. The saved refresh token is kept for the next try.
        if (state.status === "restoredOffline") {
          accessToken = null;
        }
      })()
        .catch(() => undefined)
        .finally(() => {
          reconnecting = null;
        });
    }
    return reconnecting;
  }

  function connectionLost() {
    if (state.status !== "signedIn") {
      return;
    }
    drops += 1;
    accessToken = null;
    dispatch({ type: "CONNECTION_LOST" });
  }

  async function retry() {
    if (state.status !== "restoredOffline" && state.status !== "termsRequired") {
      return;
    }
    dispatch({ type: "RETRY_STARTED" });
    await restore();
  }

  async function signOut() {
    const started: SessionEvent = { type: "SIGN_OUT_STARTED" };
    // Nobody to sign out (loading, signing in, signing out already): nothing is dropped.
    if (state.status === "signingOut" || sessionReducer(state, started).status !== "signingOut") {
      return;
    }
    // Held in local variables only, for the server call after the device is clear. Out of memory
    // before anything hears of the sign-out: no request leaves signed in from here on. A refresh or
    // a sign-in already under way belongs to the session that is ending: it may save no token now.
    const heldAccess = accessToken;
    accessToken = null;
    epoch += 1;
    deps.clearSplitLink?.(false);
    dispatch(started);
    // Re-read: a listener may have moved it (TypeScript still holds the earlier narrowing).
    if ((state as SessionState).status !== "signingOut") {
      return;
    }
    let heldRefresh: string | null = null;
    try {
      heldRefresh = await deps.tokens.read();
    } catch {
      // A locked store: the server call falls back to the access token alone.
    }
    await clearDevice();
    await wipeRest();
    dispatch({ type: "SIGNED_OUT" });
    await endServerSession(heldAccess, heldRefresh);
  }

  /**
   * The account is deleted (E12 S9): the device is wiped exactly as at sign-out, but no server
   * sign-out is sent, since the login it would end is gone.
   */
  async function accountDeleted() {
    const status = state.status;
    if (status !== "signedIn" && status !== "termsRequired" && status !== "deletionPending") {
      return;
    }
    deps.clearSplitLink?.(false);
    await clearDevice();
    // Out of signedIn before the wipe clears the lock, as in `endSession`.
    dispatch({ type: "ACCOUNT_DELETED" });
    await deps.clearSignInPass?.();
    await wipeRest();
  }

  let reauthenticating: Promise<ReauthResult> | null = null;

  function reauthenticate(): Promise<ReauthResult> {
    reauthenticating ??= reauthenticateOnline().finally(() => {
      reauthenticating = null;
    });
    return reauthenticating;
  }

  /**
   * Restored offline, it reconnects first: behind the app lock nothing else does, and a phone with a
   * connection that could not reach Flump at launch would refuse every press.
   */
  async function reauthenticateOnline(): Promise<ReauthResult> {
    if (state.status === "restoredOffline") {
      await reconnect();
      if (isRestoredOffline()) {
        return "offline";
      }
    }
    if (!REAUTH_FROM.has(state.status)) {
      return "failed";
    }
    const ended = deps.signInAgainStarted?.();
    const result = await runReauthentication();
    ended?.(result === "confirmed");
    return result;
  }

  /**
   * The new tokens are adopted only when they name the same person as the current ones (`sub`):
   * otherwise someone else signed in, and their tokens are dropped unsaved. On a match the new
   * refresh token is saved first, then the access token is swapped, then the old WorkOS session is
   * revoked (best effort) when its `sid` differs from the new one. Nothing is deleted, and the
   * state stays as it was. If the connection dropped meanwhile, the quiet reconnect brings it back.
   *
   * Who is signed in is read before the browser opens: a drop while it is open takes the access
   * token out of memory, but not the session.
   */
  async function runReauthentication(): Promise<ReauthResult> {
    const startedAt = epoch;
    const heldAccess = accessToken;
    if (!heldAccess) {
      return "failed";
    }
    try {
      const { verifier, challenge } = await createPkce(deps.crypto);
      const expectedState = createState(deps.crypto);
      const url = buildAuthorizeUrl(deps.config, { challenge, state: expectedState }, "sign-in");
      const browser = await deps.openBrowser(url, deps.config.redirectUri);
      if (browser.type !== "success") {
        return "cancelled";
      }
      const callback = parseCallback(browser.url, deps.config.redirectUri, expectedState);
      if (callback.kind !== "code") {
        return "failed";
      }
      const exchanged = await deps.workos.exchangeCode(callback.code, verifier);
      if (!exchanged.ok) {
        return exchanged.reason === "unavailable" ? "unavailable" : "failed";
      }
      // Signed out while the browser was open: the new tokens belong to nothing.
      if (epoch !== startedAt) {
        return "failed";
      }

      const currentSub = subjectOf(heldAccess);
      if (!currentSub || subjectOf(exchanged.tokens.accessToken) !== currentSub) {
        // Someone else's fresh session is ended too, so it does not linger; the current one stays.
        await revokeQuietly(exchanged.tokens.accessToken);
        // Belt and braces: no saved figure survives a second person signing in on this phone. The
        // current person's figures are saved again on their next read.
        await clearCache();
        return "differentAccount";
      }

      // One lock with refresh: wait out a refresh in flight (it would save the old session's
      // token after ours), then take the refresh slot before the first await, so a refresh asked
      // for while the new tokens go in joins them instead of rotating the old session's token.
      while (refreshing) {
        await refreshing.catch(() => undefined);
      }
      if (epoch !== startedAt) {
        return "failed";
      }
      let release: (outcome: RefreshOutcome) => void = () => {};
      const lock = new Promise<RefreshOutcome>((resolve) => {
        release = resolve;
      });
      refreshing = lock;
      const oldAccess = accessToken ?? heldAccess;
      let heldRefresh: string | null = null;
      let adopted = false;
      try {
        try {
          heldRefresh = await deps.tokens.read();
        } catch {
          // The old session is then revoked with the access token alone.
        }
        adopted = await adopt(exchanged, startedAt);
        release(adopted ? "refreshed" : "ended");
      } catch (error) {
        release("retryable");
        throw error;
      } finally {
        if (refreshing === lock) {
          refreshing = null;
        }
      }
      if (!adopted) {
        return "failed";
      }
      // WorkOS may hand back the same session through Android's Custom Tab: revoking it would end
      // the new sign-in. Only a session id that is readable in both and differs is revoked.
      const oldSid = sessionIdOf(oldAccess);
      const newSid = sessionIdOf(exchanged.tokens.accessToken);
      if (oldSid && newSid && oldSid !== newSid) {
        await endServerSession(oldAccess, heldRefresh);
      }
      // A reconnect already checking the account keeps its token: taking it away would leave the
      // session signed in with none.
      while (reconnecting) {
        await reconnecting;
      }
      if (state.status === "restoredOffline") {
        // As in `connectionLost`: no read goes to Flump until a reconnect's account check passes.
        accessToken = null;
        await reconnect();
      }
      return "confirmed";
    } catch {
      // The browser or the store failed: the current session carries on as it was.
      return "failed";
    }
  }

  async function revokeQuietly(access: string) {
    try {
      await deps.endServerSession(access);
    } catch {
      // Best effort.
    }
  }

  /**
   * Asks the backend to revoke this sign-in's WorkOS session (E12 S2b, decided by a Fable decider
   * on 26 November 2026): no browser opens on either platform. Best effort and silent: the device
   * is already clear, and with no network the session lasts until WorkOS's own timeouts. If the
   * access token has expired (it lasts 300 seconds), one refresh is made in memory only, never
   * saved, and the call is tried once more with the new token.
   */
  async function endServerSession(access: string | null, refreshToken: string | null) {
    try {
      if (access) {
        const first = await deps.endServerSession(access);
        if (first !== "unauthorised") {
          return;
        }
      }
      if (!refreshToken) {
        return;
      }
      const fresh = await deps.workos.refresh(refreshToken);
      if (fresh.ok) {
        await deps.endServerSession(fresh.tokens.accessToken);
      }
    } catch {
      // Nothing to undo: the device is clear.
    }
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    restore,
    retry,
    reconnect,
    connectionLost,
    isRestoredOffline,
    async cacheOwner() {
      try {
        return (await deps.tokens.readOwner?.()) || null;
      } catch {
        return OWNER_UNAVAILABLE;
      }
    },
    signIn,
    signInWithTokens,
    signOut,
    getAccessToken: () => accessToken,
    refresh,
    reauthenticate,
    deletionPending: () => void leaveData({ type: "DELETION_PENDING" }),
    accountDeleted,
    acknowledgeDeletion: () => dispatch({ type: "DELETION_ACKNOWLEDGED" }),
  };
}

/** A string claim of a token, or null when it cannot be read. */
function claimOf(token: string, name: "sub" | "sid"): string | null {
  const value = readClaims(token)?.[name];
  return typeof value === "string" && value !== "" ? value : null;
}

/** The person a token names. */
const subjectOf = (token: string) => claimOf(token, "sub");
/** The WorkOS session a token belongs to. */
const sessionIdOf = (token: string) => claimOf(token, "sid");
