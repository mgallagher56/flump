import type { EntitlementsResponse } from "@flump/api-contract";
import { plusBenefitsOn, plusLead } from "@flump/copy/plusBenefits";
import { PLUS_FOR_TWO } from "@flump/copy/plusForTwo";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { PlanSection } from "../../components/PlanSection/PlanSection";
import type { PlanState } from "../../components/PlanSection/PlanSection";
import { PlusBenefits } from "../../components/PlusBenefits/PlusBenefits";
import { PlusCompare } from "../../components/PlusCompare/PlusCompare";
import { PlusForTwoSection } from "../../components/PlusForTwoSection/PlusForTwoSection";
import { PlusHero } from "../../components/PlusHero/PlusHero";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenHandle } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import type { TextRef } from "../../components/Text/Text";
import { useUkRules } from "../../country/ukRules";
import { useEntitlements } from "../../data/entitlements";
import { isFeatureOn, isPlusForTwoOn, useFeaturesRead } from "../../data/features";
import { usePlusSharing, usePlusSharingWrites } from "../../data/plusSharing";
import { profileEmploymentType, useProfile } from "../../data/profile";
import { focusScreenReader } from "../../device/focusScreenReader";

export interface SettingsPlanProps {
  offline: boolean;
  /** This build can sell Plus. Without a store key what Plus adds shows only to who has it. */
  canBuy?: boolean;
  /** The controls under the plan. They call `onPaying` once the store has a payment in hand. */
  planAction?: (entitlements: EntitlementsResponse, onPaying: () => void) => ReactNode;
  webAppOrigin?: string | null;
}

export function SettingsPlan({
  offline,
  canBuy = false,
  planAction,
  webAppOrigin = null,
}: SettingsPlanProps) {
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
  const profile = useProfile({ enabled: !offline && plusOn });
  const ukRules = useUkRules();
  const screen = useRef<ScreenHandle>(null);
  const planHeading = useRef<TextRef>(null);
  const planY = useRef(0);
  const [paying, setPaying] = useState(false);
  const goToPlan = () => {
    screen.current?.scrollTo(planY.current);
    focusScreenReader(planHeading.current);
  };

  // Not offline, nor with the switches unread: nothing may be offered that could be closed.
  const isRead = plusOn && !offline && flags.features !== null;
  const hasPlus = isRead ? entitlements.data?.plus : undefined;
  const offers = hasPlus === false && canBuy;
  // Bought just now: the plan moves above what Plus adds.
  const offered = useRef(offers);
  useEffect(() => {
    if (offered.current && hasPlus) {
      screen.current?.scrollToTop();
      focusScreenReader(planHeading.current);
    }
    offered.current = offers;
  }, [offers, hasPlus]);

  const on = plusBenefitsOn((area) => isFeatureOn(flags.features, area), ukRules);
  const onGet = offers && !paying ? goToPlan : undefined;
  // The profile decides which part comes first, so they wait for it rather than move.
  const plusParts =
    !profile.isPending && plusLead(on) !== "" && (offers || hasPlus) ? (
      <>
        <PlusHero on={on} onGet={onGet} />
        <PlusBenefits
          on={on}
          worksForSelf={profileEmploymentType(profile.data) === "self-employed"}
          onGet={onGet}
        />
        <PlusCompare on={on} onGet={onGet} />
      </>
    ) : null;
  return (
    <Screen ref={screen} edges={["right", "bottom", "left"]} testID="settings-plan-page">
      {offers ? plusParts : null}
      {plusOn ? (
        <View
          testID="settings-plan-place"
          onLayout={({ nativeEvent }) => {
            planY.current = nativeEvent.layout.y;
          }}
        >
          <PlanSection
            state={plan}
            action={planAction && ((read) => planAction(read, () => setPaying(true)))}
            headingRef={planHeading}
            testID="settings-plan"
          />
        </View>
      ) : null}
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
      {hasPlus ? plusParts : null}
    </Screen>
  );
}
