import type { EntitlementsResponse } from "@flump/api-contract";
import { PLAN, planStatusLine } from "@flump/copy/plan";
import { useMemo } from "react";
import type { ReactNode, Ref } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Card } from "../Card/Card";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";
import { createStyles } from "./PlanSection.styles";

/** Where the plan read is: on its way, not possible offline, failed, or read. */
export type PlanState =
  | { kind: "loading" }
  | { kind: "offline" }
  | { kind: "unavailable" }
  | { kind: "ready"; entitlements: EntitlementsResponse };

export interface PlanSectionProps {
  state: PlanState;
  /**
   * The slot under the plan for buying or managing Plus (the store purchase and its wiring come
   * separately). Called only once the plan is read, with that plan, so it can choose what to offer
   * (or nothing) and never shows beside a plan not yet known.
   */
  action?: (entitlements: EntitlementsResponse) => ReactNode;
  /** The heading, so "Get Flump Plus" can take a screen reader to it. */
  headingRef?: Ref<TextRef>;
  testID?: string;
}

/**
 * Settings' "Your plan", as web's `PlanSection`: "Flump" or "Flump Plus", with the line under it
 * ("No end date", "Paid until 16 January 2027" or "Until 16 January 2027"). Status only: no button of
 * its own. The caller draws it only while the `plus` area is open, as web renders nothing then.
 */
export function PlanSection({ state, action, headingRef, testID = "plan" }: PlanSectionProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const status = state.kind === "ready" ? planStatusLine(state.entitlements) : null;
  return (
    <Card testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.sm" ref={headingRef}>
        {PLAN.title}
      </Text>
      <Text textStyle="body.sm" color="secondary">
        {PLAN.description}
      </Text>
      {state.kind === "ready" ? (
        <>
          <View style={styles.plan} accessible testID={`${testID}-current`}>
            <Text textStyle="body.lg" testID={`${testID}-name`}>
              {state.entitlements.plus ? PLAN.plusName : PLAN.freeName}
            </Text>
            {status ? (
              <Text color="secondary" tabular testID={`${testID}-status`}>
                {status}
              </Text>
            ) : null}
          </View>
          {action ? <View style={styles.action}>{action(state.entitlements)}</View> : null}
        </>
      ) : (
        <Text color="secondary" testID={`${testID}-${state.kind}`}>
          {state.kind === "loading"
            ? PLAN.loading
            : state.kind === "offline"
              ? PLAN.offline
              : PLAN.unavailable}
        </Text>
      )}
    </Card>
  );
}
