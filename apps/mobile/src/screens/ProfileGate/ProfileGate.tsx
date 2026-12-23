import { PROFILE } from "@flump/copy/settings";
import type { ReactNode } from "react";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { Screen } from "../../components/Screen/Screen";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { CHECK_IN } from "../../copy/checkIn";
import { classifyApiError } from "../../data/problems";
import { useProfile } from "../../data/profile";
import type { AppProfile } from "../../data/profile";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { useNeedsSetup } from "../../features/intro/useNeedsSetup";
import { useShownOnline } from "../../features/offline/useShownOnline";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { Offline } from "../Offline/Offline";
import { TermsRequired } from "../TermsRequired/TermsRequired";

const EDGES = ["right", "bottom", "left"] as const;

export interface ProfileGateProps {
  /** Restored without reaching Flump: nothing is read, and a page never shown online says so. */
  offline: boolean;
  onRetry: () => void;
  onSignOut: () => void;
  /** The website, for the terms screen. */
  marketingOrigin: string;
  /** Names the page's loading and error states: `<testID>-loading`, `-error`, `-retry`. */
  testID: string;
  /** The page, once the profile is read and set-up is finished. */
  children: (profile: AppProfile) => ReactNode;
}

/**
 * What a Settings page about the profile shows before it can show itself: loading, a failed read,
 * terms to accept, set-up to finish, or no connection. Preferences and What you use share it.
 */
export function ProfileGate({
  offline,
  onRetry,
  onSignOut,
  marketingOrigin,
  testID,
  children,
}: ProfileGateProps) {
  const profile = useProfile({ enabled: !offline });
  const needsSetup = useNeedsSetup(profile.data);
  const loading = !offline && profile.data === undefined && !profile.isError;
  const skeleton = useDelayedLoading(loading);

  const shownOnline = useShownOnline(offline);
  if (offline && !shownOnline) {
    return <Offline onRetry={onRetry} onSignOut={onSignOut} />;
  }
  if (profile.isError && profile.data === undefined) {
    const problem = classifyApiError(profile.error);
    const retry = () => void profile.refetch();
    if (problem === "termsNotAccepted") {
      return (
        <TermsRequired
          marketingOrigin={marketingOrigin}
          onRetry={retry}
          onSignOut={onSignOut}
          edges={EDGES}
        />
      );
    }
    return (
      <Screen edges={EDGES}>
        <ErrorState
          heading={CHECK_IN.loadErrorHeading}
          body={problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody}
          retryLabel={CHECK_IN.tryAgain}
          testID={`${testID}-error`}
          retryTestID={`${testID}-retry`}
          onRetry={retry}
        />
      </Screen>
    );
  }
  if (loading || skeleton || profile.data === undefined) {
    return (
      <Screen edges={EDGES}>
        {skeleton ? <Skeleton label={PROFILE.loading} testID={`${testID}-loading`} /> : null}
      </Screen>
    );
  }
  if (profile.data === null || needsSetup) {
    return <NotSetUp edges={EDGES} />;
  }
  return children(profile.data);
}
