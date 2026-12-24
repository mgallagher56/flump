import { ONBOARDING_APP } from "@flump/copy/onboarding";
import type { ReactNode } from "react";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { Screen } from "../../components/Screen/Screen";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { CHECK_IN } from "../../copy/checkIn";
import { useFeaturesRead } from "../../data/features";
import { classifyApiError } from "../../data/problems";
import { useProfile } from "../../data/profile";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { useAiSetUpOffer } from "../../features/ai-set-up/useAiSetUpOffer";
import { useShownOnline } from "../../features/offline/useShownOnline";
import { Offline } from "../Offline/Offline";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { AiSetUp } from "./AiSetUp";
import type { AiSetUpProps } from "./AiSetUp";

const EDGES = ["right", "bottom", "left"] as const;

export interface AiSetUpLaterProps extends Pick<
  AiSetUpProps,
  | "offline"
  | "marketingOrigin"
  | "clipboard"
  | "onFinished"
  | "onLeave"
  | "onRetry"
  | "onSignOut"
  | "onOpenImports"
  | "onOpenHistory"
> {
  address: string | undefined;
  closed: ReactNode;
  setUpFirst: ReactNode;
  header?: (shown: boolean) => ReactNode;
}

export function AiSetUpLater({ address, closed, setUpFirst, header, ...flow }: AiSetUpLaterProps) {
  const { offline, marketingOrigin, onRetry, onSignOut } = flow;
  const profile = useProfile({ enabled: !offline });
  const flags = useFeaturesRead({ enabled: !offline });
  const offer = useAiSetUpOffer(flags.features, { offline });
  const shownOnline = useShownOnline(offline);
  const loading =
    !offline &&
    ((profile.data === undefined && !profile.isError) || flags.waiting || offer.waiting);
  const skeleton = useDelayedLoading(loading);
  if (offline && !shownOnline) {
    return <Offline onRetry={onRetry} onSignOut={onSignOut} />;
  }
  if (profile.isError && profile.data === undefined) {
    const retry = () => void profile.refetch();
    const problem = classifyApiError(profile.error);
    return problem === "termsNotAccepted" ? (
      <TermsRequired
        marketingOrigin={marketingOrigin}
        onRetry={retry}
        onSignOut={onSignOut}
        edges={EDGES}
      />
    ) : (
      <Screen edges={EDGES}>
        <ErrorState
          heading={ONBOARDING_APP.loadErrorHeading}
          body={problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody}
          retryLabel={CHECK_IN.tryAgain}
          testID="ai-set-up-error"
          retryTestID="ai-set-up-retry"
          onRetry={retry}
        />
      </Screen>
    );
  }
  if (loading || skeleton || profile.data === undefined) {
    return (
      <Screen edges={EDGES}>
        {skeleton ? <Skeleton label={ONBOARDING_APP.loading} testID="ai-set-up-loading" /> : null}
      </Screen>
    );
  }
  if (!offer.open || address === undefined) {
    return closed;
  }
  if (profile.data?.onboardingCompleted !== true) {
    return setUpFirst;
  }
  return (
    <>
      {header?.(false)}
      <AiSetUp
        {...flow}
        setUpDone
        profile={profile.data}
        features={flags.features}
        address={address}
        edges={header ? undefined : EDGES}
      />
    </>
  );
}
