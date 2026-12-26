import { router, useNavigationContainerRef } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { AppState, Linking, Platform, StyleSheet, View } from "react-native";
import { useSession, useStartProblem } from "../../auth/SessionProvider";
import { lockHidesShell, useAppLock } from "../../auth/useAppLock";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { isLinkWaiting } from "../../components/SheetModal/openSheets";
import { SwitcherCoverContext } from "../../components/SheetModal/switcherCover";
import { SIGN_OUT, SIGN_OUT_CONFIRM_TITLE, signOutConfirmMessage } from "../../copy/auth";
import { signOutWithWaiting } from "../../copy/offline";
import { useOutboxState } from "../../data/OutboxProvider";
import type { OwnSignInMode, SignInCodes } from "../../data/signInCodes";
import { useSavedFigures } from "../../features/offline/useSavedFigures";
import { linkedPath } from "../../navigation/nativeIntent";
import type { SharedGroupPage, SharedGroupWithoutAccount } from "../../navigation/sharedGroupPages";
import { ShellContext } from "../../navigation/shell";
import type { Shell } from "../../navigation/shell";
import { AccountDeleted } from "../AccountDeleted/AccountDeleted";
import { AppLockScreens } from "../AppLockScreens/AppLockScreens";
import { DeleteAccount } from "../DeleteAccount/DeleteAccount";
import { ExampleGate } from "../ExampleGate/ExampleGate";
import { FinishDeletion } from "../FinishDeletion/FinishDeletion";
import { Loading } from "../Loading/Loading";
import { LockCover } from "../LockCover/LockCover";
import { Misconfigured } from "../Misconfigured/Misconfigured";
import { SessionEnded } from "../SessionEnded/SessionEnded";
import { SignIn } from "../SignIn/SignIn";
import { LazySignInCode } from "../SignInCode/LazySignInCode";
import { SignInUnavailable } from "../SignInUnavailable/SignInUnavailable";
import { TermsRequired } from "../TermsRequired/TermsRequired";

/**
 * Around every signed-in route (`app/(app)/_layout.tsx`): shows the screen for the session's state
 * (plan section 5.2), and the signed-in shell (`children`, the tabs and their pages) only while
 * someone is signed in. Restored without reaching Flump, the shell stays and Home says so (S4,
 * plan 9.7). Every Sign out asks first, saying what sign-out does on this platform.
 *
 * Since S9: an erased account shows the last step of the deletion and a deleted one the
 * confirmation, both in place of the shell; the Terms screen opens "Delete your account"
 * in place; and the app lock's screens (`AppLockScreens`) replace the shell (which is not
 * rendered at all) until it is unlocked. Otherwise the shell stays mounted so a system sheet or
 * prompt leaves the person where they were; on iOS an opaque cover goes over it whenever the app is
 * away (`background` or `inactive`) (Android uses FLAG_SECURE while any screen capture reason holds).
 */
const noReconnect = () => Promise.resolve();

export interface SessionGateProps {
  /** A Group expenses group somebody was sent a link to, which needs no account to look at. */
  sharedGroup?: SharedGroupWithoutAccount;
  children?: ReactNode;
}

export function SessionGate({ sharedGroup, children }: SessionGateProps) {
  const app = useSession();
  const problem = useStartProblem();
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const [deletingInPlace, setDeletingInPlace] = useState(false);
  /** Set while Flump's own sign-in screen shows. */
  const [ownMode, setOwnMode] = useState<OwnSignInMode | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  const waitingEdits = useOutboxState().edits.length;
  const status = app?.state.status;
  const isSigningIn = status === "signedOut" || status === "signingIn" || status === "sessionEnded";
  if (ownMode && !isSigningIn) {
    setOwnMode(null);
  }
  const signedIn = status === "signedIn" || status === "restoredOffline";
  const lock = useAppLock(app?.appLock, signedIn);
  const noteNewPin = useReturnAfterUnlock(signedIn, lockHidesShell(lock.phase));
  // The sealed cache is read only while the shell itself shows: never behind the lock or the iOS
  // app switcher cover (E12 S7).
  const lockState = useRef({ locked: lock.locked, cover: lock.switcherCover });
  lockState.current = { locked: lock.locked, cover: lock.switcherCover };
  const appLock = app?.appLock;
  const appSession = app?.session;
  const canReadNow = useCallback(
    () =>
      Boolean(appSession?.isRestoredOffline()) &&
      !lockHidesShell(appLock?.getPhase() ?? "unlocked") &&
      !lockState.current.locked &&
      !lockState.current.cover,
    [appSession, appLock],
  );
  const savedFigures = useSavedFigures({
    cache: app?.offlineCache,
    offline: status === "restoredOffline",
    canRead: !lock.locked && !lock.switcherCover,
    reconnect: app ? app.session.reconnect : noReconnect,
    canReadNow,
  });
  const shell = useMemo<Shell | null>(
    () =>
      app
        ? {
            offline: status === "restoredOffline",
            saved: savedFigures.saved,
            isSavedFresh: savedFigures.isFresh,
            restoringSaved: savedFigures.restoring,
            checking: savedFigures.checking,
            tryAgainQuietly: savedFigures.tryAgain,
            signOut: () => setConfirmingSignOut(true),
            retry: () => void app.session.retry(),
            marketingOrigin: app.marketingOrigin,
            webAppOrigin: app.webAppOrigin ?? null,
            apiBaseUrl: app.apiBaseUrl,
          }
        : null,
    [
      app,
      status,
      savedFigures.saved,
      savedFigures.isFresh,
      savedFigures.restoring,
      savedFigures.checking,
      savedFigures.tryAgain,
    ],
  );
  if (!app) {
    return problem.kind === "unavailable" ? (
      <SignInUnavailable missing={problem.missing} />
    ) : (
      <Misconfigured />
    );
  }
  const { session, state, marketingOrigin } = app;
  const signIn = () => void session.signIn("sign-in");
  /** Flump's own screen while the server has it on; the browser otherwise. */
  const openSignIn = async (otherwise: "sign-in" | "sign-up") => {
    setIsAsking(true);
    const mode = (await app.signInCodes?.mode()) ?? null;
    setIsAsking(false);
    if (mode) {
      setOwnMode(mode);
    } else {
      await session.signIn(otherwise);
    }
  };
  const signOut = () => setConfirmingSignOut(true);
  const screen = gateScreen();
  return (
    <>
      {screen}
      <ConfirmDialog
        visible={confirmingSignOut}
        title={SIGN_OUT_CONFIRM_TITLE}
        // Changes kept on this phone go with the session, so the person hears of them first.
        message={signOutWithWaiting(
          waitingEdits,
          signOutConfirmMessage(Platform.OS === "android" ? "android" : "ios"),
        )}
        confirmLabel={SIGN_OUT}
        tone="default"
        onConfirm={() => {
          setConfirmingSignOut(false);
          void session.signOut();
        }}
        onCancel={() => setConfirmingSignOut(false)}
      />
    </>
  );

  /**
   * The signed-in shell, or the app lock's screens in its place until it is unlocked. The shell is
   * not rendered behind that cover: a native stack's screens sit outside a parent view's
   * accessibility flags, so a hidden shell still let a screen reader read figures. Unlock comes
   * back to the page (`useReturnAfterUnlock`); what a page held only in its own state (an unsaved
   * field) is lost, except on Profile, which saves it on the way out. While the shell is mounted on
   * iOS, the app switcher cover goes over it when away, and inside any open sheet (`SheetModal`),
   * which is a window of its own above the shell.
   */
  function signedInShell(): ReactElement {
    if (app?.appLock && lock.phase !== "unlocked") {
      return (
        <AppLockScreens
          lock={app.appLock}
          phase={lock.phase}
          onNewPin={noteNewPin}
          onSignOut={signOut}
        />
      );
    }
    // An open sheet (`SheetModal`) is a window above the shell, so it draws this same cover too.
    // `accessibilityViewIsModal`: VoiceOver reads only the cover, never the mounted shell beside it.
    // The cover is iOS only (`useAppLock`), so Android's `importantForAccessibility` is not needed.
    const cover = switcherCover();
    return (
      <SwitcherCoverContext.Provider value={cover}>
        <ShellContext.Provider value={shell}>{children}</ShellContext.Provider>
        {cover}
      </SwitcherCoverContext.Provider>
    );
  }

  function switcherCover(): ReactElement | null {
    return lock.switcherCover ? (
      <View style={StyleSheet.absoluteFill} accessibilityViewIsModal testID="app-switcher-cover">
        <LockCover />
      </View>
    ) : null;
  }

  /** A shared group names people and what they owe, so it has the app switcher's cover too. */
  function sharedGroupPage(page: SharedGroupPage): ReactElement {
    return (
      <>
        {page({ isAsking, signIn: (otherwise) => void openSignIn(otherwise) })}
        {switcherCover()}
      </>
    );
  }

  /** "Delete your account" in place of the Terms screen, which has no stack. */
  function deleteInPlace(): ReactElement {
    return <DeleteAccount onCancel={() => setDeletingInPlace(false)} />;
  }

  /** Flump's own sign-in screen, in place of the first screen or the signed-out notice. */
  function ownSignIn(mode: OwnSignInMode, codes: SignInCodes): ReactElement {
    return (
      <LazySignInCode
        mode={mode}
        marketingOrigin={marketingOrigin}
        codes={codes}
        notice={state.status === "signedOut" ? state.notice : null}
        pending={state.status === "signingIn"}
        onBack={() => setOwnMode(null)}
        onOtherPage={signIn}
        onProvider={(provider) => void session.signIn(provider)}
        onSignedIn={(result) => void session.signInWithTokens(result)}
      />
    );
  }

  function gateScreen(): ReactElement {
    switch (state.status) {
      case "loading":
      case "signingOut":
        return <Loading />;
      case "signedOut":
      case "signingIn":
        if (ownMode && app?.signInCodes) {
          return ownSignIn(ownMode, app.signInCodes);
        }
        if (sharedGroup?.page) {
          return sharedGroupPage(sharedGroup.page);
        }
        return (
          <ExampleGate
            pages={children}
            onCreateAccount={() => void openSignIn("sign-up")}
            signIn={(onLookAround) => (
              <SignIn
                notice={state.status === "signedOut" ? state.notice : null}
                pending={state.status === "signingIn" || isAsking}
                onSignIn={() => void openSignIn("sign-in")}
                onCreateAccount={() => void openSignIn("sign-up")}
                onOpenCalculators={() => router.push("/tools")}
                onOpenSharedGroup={sharedGroup?.onOpen}
                onLookAround={onLookAround}
                marketingOrigin={marketingOrigin}
              />
            )}
          />
        );
      case "signedIn":
      case "restoredOffline":
        return signedInShell();
      case "sessionEnded":
        if (ownMode && app?.signInCodes) {
          return ownSignIn(ownMode, app.signInCodes);
        }
        return sharedGroup?.page ? (
          sharedGroupPage(sharedGroup.page)
        ) : (
          <SessionEnded
            onSignIn={() => void openSignIn("sign-in")}
            onOpenSharedGroup={sharedGroup?.onOpen}
          />
        );
      case "termsRequired":
        if (deletingInPlace) {
          return deleteInPlace();
        }
        return (
          <TermsRequired
            marketingOrigin={marketingOrigin}
            onRetry={() => void session.retry()}
            onSignOut={signOut}
            onDeleteAccount={() => setDeletingInPlace(true)}
          />
        );
      case "deletionPending":
        return <FinishDeletion onSignOut={signOut} />;
      case "accountDeleted":
        return (
          <AccountDeleted
            onClose={() => {
              setDeletingInPlace(false);
              session.acknowledgeDeletion();
            }}
          />
        );
    }
  }
}

type RootState = ReturnType<ReturnType<typeof useNavigationContainerRef>["getRootState"]>;

interface ShownPage {
  state: RootState;
  route: string | undefined;
}

interface StackState {
  index?: number;
  routes: ReadonlyArray<{ name: string; state?: StackState }>;
}

function frontPage(state: StackState): string | undefined {
  const route = state.routes[state.index ?? state.routes.length - 1];
  return route?.state ? frontPage(route.state) : route?.name;
}

/**
 * After a real lock (60 seconds away), Unlock returns to the page the person was on, with the same
 * stack under it: the tab it was opened from and the pages between, so Back and the tab bar work as
 * before the lock. The shell is not rendered while locked, so its stack starts again at Home when it
 * comes back; the navigation state last shown while unlocked is kept here and reset back in once
 * unlocked (replacing only the page left it alone, with no Back and no tab bar, and system Back left
 * the app). A link that brings the app back to its lock, or is pressed while the lock shows (a
 * widget's button), opens on top of that page: the reset would otherwise throw away where the router
 * put it. Change PIN is not gone back to once signing in again has set a new PIN, as it would ask
 * for the old one: Security shows instead. Nothing is kept past signing out or the session ending,
 * so the next sign-in starts afresh.
 */
function useReturnAfterUnlock(signedIn: boolean, locked: boolean) {
  const navigation = useNavigationContainerRef();
  const lastShown = useRef<ShownPage | null>(null);
  const returnTo = useRef<ShownPage | null>(null);
  const hasNewPin = useRef(false);
  const linked = useRef<ReturnType<typeof linkedPath>>(null);
  // Each new state as it arrives: read when the pathname changes, the root state can still be the
  // one before. The lock takes its copy (below) before unmounting the shell empties the stack.
  useEffect(
    () =>
      navigation.addListener("state", () => {
        const state = navigation.getRootState();
        lastShown.current = { state, route: frontPage(state) };
      }),
    [navigation],
  );
  useEffect(() => {
    if (!signedIn) {
      return;
    }
    // Held from the moment it arrives: the phone hands over the link that opens the app before it
    // says the app is active, which is when the lock comes on.
    const links = Linking.addEventListener("url", ({ url }) => {
      linked.current = linkedPath(url) ?? linked.current;
    });
    return () => links.remove();
  }, [signedIn]);
  useEffect(() => {
    if (!signedIn || locked) {
      return;
    }
    // Leaving the app unlocked: the router has opened any link held so far, so no later lock may,
    // unless it still waits for a form over the page, which a lock would take away.
    const away = AppState.addEventListener("change", (next) => {
      if (next === "background" && !isLinkWaiting()) {
        linked.current = null;
      }
    });
    return () => away.remove();
  }, [signedIn, locked]);
  useEffect(() => {
    if (!signedIn) {
      lastShown.current = null;
      returnTo.current = null;
      linked.current = null;
      hasNewPin.current = false;
      return;
    }
    if (locked) {
      returnTo.current ??= lastShown.current;
      return;
    }
    const target = returnTo.current;
    const link = linked.current;
    const isPinChosen = hasNewPin.current;
    returnTo.current = null;
    linked.current = null;
    hasNewPin.current = false;
    if (target !== null) {
      navigation.reset(target.state);
      if (isPinChosen && target.route === "settings/change-pin") {
        router.dismissTo("/settings/security");
      }
      if (link !== null) {
        router.navigate(link);
      }
    }
  }, [signedIn, locked, navigation]);
  return (isChosen: boolean) => {
    hasNewPin.current = isChosen;
  };
}
