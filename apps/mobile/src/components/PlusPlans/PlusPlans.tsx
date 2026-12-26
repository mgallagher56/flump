import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { PLAN_ACTION, storePriceLine, storeRenewalLine } from "@flump/copy/plan";
import type { StorePlan } from "@flump/copy/plan";
import { useMemo } from "react";
import { Platform, View } from "react-native";
import { selectionHaptic } from "../../device/haptics";
import { pressInk } from "../../theme/pressInk";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { pressedStyle } from "../Button/Button.styles";
import { Card } from "../Card/Card";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { LegalLinks } from "../LegalLinks/LegalLinks";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles } from "./PlusPlans.styles";

interface PlusPlanPrice {
  readonly plan: StorePlan;
  readonly price: string;
}

export interface PlusPlansProps {
  hasPlus?: boolean;
  status: "notAsked" | "loading" | "failed" | "ready" | "paying";
  prices: ReadonlyArray<PlusPlanPrice>;
  picked: StorePlan;
  onPick: (plan: StorePlan) => void;
  busy: boolean;
  problem: string | null;
  notice: string | null;
  onRestore: () => void;
  marketingOrigin: string;
  os?: string;
  testID?: string;
}

export function PlusPlans({
  hasPlus = false,
  status,
  prices,
  picked,
  onPick,
  busy,
  problem,
  notice,
  onRestore,
  marketingOrigin,
  os = Platform.OS,
  testID = "plus-plans",
}: PlusPlansProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const largeText = useLargeText();
  if (hasPlus) {
    return (
      <Card testID={testID}>
        <Text>{AI_SET_UP.before.hasPlus}</Text>
      </Card>
    );
  }
  return (
    <Card testID={testID}>
      <Text textStyle="heading.sm" accessibilityRole="header">
        {AI_SET_UP.before.needsPlus}
      </Text>
      {status === "loading" ? (
        <Text color="secondary" accessibilityLiveRegion="polite" testID={`${testID}-loading`}>
          {PLAN_ACTION.loading}
        </Text>
      ) : null}
      {status === "failed" ? (
        <InlineAlert message={PLAN_ACTION.loadFailed} testID={`${testID}-load-failed`} />
      ) : null}
      {status === "ready" ? (
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={AI_SET_UP.before.needsPlus}
          style={[styles.plans, largeText ? styles.stacked : null]}
        >
          {prices.map(({ plan, price }) => {
            const chosen = plan === picked;
            const { label, period } = PLAN_ACTION.plans[plan];
            return (
              <Pressable
                key={`${plan}-${largeText ? "stacked" : "beside"}`}
                accessibilityRole="radio"
                accessibilityLabel={`${label}. ${storePriceLine(price, plan)}`}
                accessibilityState={{ checked: chosen }}
                disabled={busy}
                android_ripple={pressInk(theme.colors["text.primary"])}
                style={({ pressed }) => [
                  styles.plan,
                  largeText ? styles.planStacked : null,
                  chosen ? styles.planChosen : null,
                  pressedStyle(pressed, Platform.OS),
                ]}
                testID={`${testID}-${plan}`}
                onPress={() => {
                  if (!chosen) {
                    selectionHaptic();
                    onPick(plan);
                  }
                }}
              >
                <View style={styles.planTop}>
                  <Text textStyle="body.sm" style={styles.grow}>
                    {label}
                  </Text>
                  <View style={[styles.ring, chosen ? styles.ringChosen : null]}>
                    {chosen ? <View style={styles.dot} /> : null}
                  </View>
                </View>
                <Text textStyle="numeric.lg" tabular wholeWords>
                  {price}
                </Text>
                <Text textStyle="body.sm" color="secondary">
                  {period}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <Text textStyle="body.sm" color="secondary">
        {AI_SET_UP.before.renews}
      </Text>
      {status === "ready" ? (
        <Text textStyle="body.sm" color="secondary" testID={`${testID}-renewal`}>
          {storeRenewalLine(os === "ios" ? "ios" : "android")}
        </Text>
      ) : null}
      {problem ? <InlineAlert message={problem} testID={`${testID}-problem`} /> : null}
      {notice ? <InlineAlert message={notice} tone="info" testID={`${testID}-notice`} /> : null}
      <View style={styles.links}>
        {status === "ready" ? <LegalLinks marketingOrigin={marketingOrigin} /> : null}
        <Button
          label={PLAN_ACTION.restore}
          variant="link"
          disabled={busy}
          testID={`${testID}-restore`}
          onPress={onRestore}
        />
      </View>
    </Card>
  );
}
