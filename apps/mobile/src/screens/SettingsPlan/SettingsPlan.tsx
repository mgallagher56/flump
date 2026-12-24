import type { EntitlementsResponse } from "@flump/api-contract";
import { PLUS_FOR_TWO } from "@flump/copy/plusForTwo";
import type { ReactNode } from "react";
import { PlanSection } from "../../components/PlanSection/PlanSection";
import type { PlanState } from "../../components/PlanSection/PlanSection";
import { PlusForTwoSection } from "../../components/PlusForTwoSection/PlusForTwoSection";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import { useEntitlements } from "../../data/entitlements";
import { isFeatureOn, isPlusForTwoOn, useFeaturesRead } from "../../data/features";
import { usePlusSharing, usePlusSharingWrites } from "../../data/plusSharing";

export interface SettingsPlanProps {
  offline: boolean;
  planAction?: (entitlements: EntitlementsResponse) => ReactNode;
  webAppOrigin?: string | null;
}

export function SettingsPlan({ offline, planAction, webAppOrigin = null }: SettingsPlanProps) {
  const flags = useFeaturesRead({ enabled: !offline });
  const plusOn = !flags.waiting && isFeatureOn(flags.features, "plus");
  const entitlements = useEntitlements({ enabled: !offline && plusOn });
  const sharing = usePlusSharing({ enabled: !offline && plusOn });
  const sharingWrites = usePlusSharingWrites();
  const forTwoOn = isPlusForTwoOn(flags.features);
  const sharingFailed =
    plusOn &&
    !offline &&
    sharing.isError &&
    !sharing.data &&
    (forTwoOn || entitlements.data?.shared === true);
  const plan: PlanState = entitlements.data
    ? { kind: "ready", entitlements: entitlements.data }
    : offline
      ? { kind: "offline" }
      : entitlements.isError
        ? { kind: "unavailable" }
        : { kind: "loading" };
  return (
    <Screen edges={["right", "bottom", "left"]} testID="settings-plan-page">
      {plusOn ? <PlanSection state={plan} action={planAction} testID="settings-plan" /> : null}
      {plusOn && !offline && sharing.data ? (
        <PlusForTwoSection
          sharing={sharing.data}
          onSale={forTwoOn}
          writes={sharingWrites}
          webAppOrigin={webAppOrigin}
        />
      ) : null}
      {sharingFailed ? (
        <Text textStyle="body.sm" color="secondary" testID="plus-for-two-unavailable">
          {PLUS_FOR_TWO.unavailablePhone}
        </Text>
      ) : null}
    </Screen>
  );
}
