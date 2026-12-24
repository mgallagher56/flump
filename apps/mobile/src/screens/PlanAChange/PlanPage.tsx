import type { PlanDto } from "@flump/api-contract";
import { PLAN_A_CHANGE } from "@flump/copy/planAChange";
import { useMemo } from "react";
import type { ReactNode, Ref } from "react";
import { View } from "react-native";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenHandle } from "../../components/Screen/Screen";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { Text } from "../../components/Text/Text";
import { CHECK_IN } from "../../copy/checkIn";
import { PLANS_PHONE } from "../../copy/plans";
import { classifyApiError } from "../../data/problems";
import { useSavedPlans } from "../../data/savedPlans";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { hasNoBudget } from "../../features/budget/plans/usePlanWorkings";
import type { ReadyBudget } from "../../features/budget/plans/usePlanWorkings";
import { useBudgetData } from "../../features/budget/useBudgetData";
import { HideAmountsContext, useHideAmountsHere } from "../../theme/hideAmounts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles } from "./PlanPage.styles";

const EDGES = ["right", "bottom", "left"] as const;

export interface PlanPageProps {
  offline: boolean;
  onSignOut: () => void;
  marketingOrigin: string;
  onOpenBudget: () => void;
  now?: () => Date;
}

export function PlanPage({
  offline,
  onSignOut,
  marketingOrigin,
  onOpenBudget,
  now = () => new Date(),
  needsPlans,
  screenRef,
  testID,
  children,
}: PlanPageProps & {
  needsPlans: boolean;
  screenRef?: Ref<ScreenHandle>;
  testID: string;
  children: (budget: ReadyBudget, plans: ReadonlyArray<PlanDto> | undefined) => ReactNode;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const amounts = useHideAmountsHere();
  const data = useBudgetData(now);
  const plans = useSavedPlans({ enabled: !offline });
  const plansFailed = needsPlans && plans.data === undefined && plans.error !== null;
  const waiting = data.status === "loading" || (needsPlans && plans.data === undefined);
  const skeleton = useDelayedLoading(waiting && !plansFailed);
  if (data.status === "error" && data.problem === "termsNotAccepted") {
    return (
      <TermsRequired
        marketingOrigin={marketingOrigin}
        onRetry={data.retry}
        onSignOut={onSignOut}
        edges={EDGES}
      />
    );
  }
  if (data.status === "notSetUp") {
    return <NotSetUp edges={EDGES} />;
  }
  const problem =
    data.status === "error" ? data.problem : plansFailed ? classifyApiError(plans.error) : null;
  const retry = () => {
    if (data.status === "error") {
      data.retry();
    }
    if (plansFailed) {
      void plans.refetch();
    }
  };
  const content = () => {
    if (problem !== null) {
      return (
        <ErrorState
          heading={PLANS_PHONE.loadErrorHeading}
          body={problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody}
          retryLabel={CHECK_IN.tryAgain}
          testID={`${testID}-error`}
          retryTestID={`${testID}-retry`}
          onRetry={retry}
        />
      );
    }
    if (data.status !== "ready" || waiting) {
      return skeleton ? (
        <Skeleton label={PLANS_PHONE.loading} testID={`${testID}-loading`} />
      ) : null;
    }
    return (
      <>
        {hasNoBudget(data) ? (
          <EmptyState
            title={PLAN_A_CHANGE.title}
            description={PLAN_A_CHANGE.noBudget}
            actions={[
              {
                label: PLAN_A_CHANGE.goToBudget,
                onPress: onOpenBudget,
                testID: `${testID}-go-to-budget`,
              },
            ]}
            testID={`${testID}-no-budget`}
          />
        ) : null}
        {children(data, plans.data)}
      </>
    );
  };
  return (
    <HideAmountsContext.Provider value={amounts}>
      <Screen edges={EDGES} column="wide" keyboardAware ref={screenRef} testID={testID}>
        <View style={styles.intro}>
          <Text color="secondary">{PLAN_A_CHANGE.intro}</Text>
          <Text color="secondary">{PLAN_A_CHANGE.unchanged}</Text>
        </View>
        {offline ? (
          <InlineAlert
            tone="info"
            haptic={false}
            message={PLAN_A_CHANGE.offline}
            testID={`${testID}-offline`}
          />
        ) : null}
        {content()}
      </Screen>
    </HideAmountsContext.Provider>
  );
}
