import { CHECKLIST } from "@flump/copy/home";
import { selectSetupChecklistSteps } from "@flump/finance-engine/onboarding";
import type { ChecklistStepKey, SetupChecklistInputs } from "@flump/finance-engine/onboarding";
import { useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { Icon } from "../Icon/Icon";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Pressable } from "../Pressable/Pressable";
import { ProgressRing } from "../ProgressRing/ProgressRing";
import { Text } from "../Text/Text";
import { createStyles } from "./SetupChecklist.styles";

export interface SetupChecklistProps extends SetupChecklistInputs {
  /** Closed and saved on the profile (`setupChecklistDismissed`). */
  dismissed: boolean;
  /** Opens the step's page in the app. */
  onOpenStep: (key: ChecklistStepKey) => void;
  /** "Not for me": saves the step as done on the profile. Home guards a second tap. */
  onSkipStep: (key: ChecklistStepKey) => void;
  /** Saves the closing on the profile. The checklist hides at once. */
  onDismiss: () => void;
  /** The last "Not for me" did not save. */
  skipError?: string | null;
  /**
   * The check-in row shows, so the "Setup finished" row stays away: Home shows one notice at a
   * time (P27).
   */
  anotherNoticeShows?: boolean;
  /**
   * Saved figures shown offline (E12 S7): the saved state shows, and "Not for me" and closing it
   * are not offered as working (they write); the page's notice already says changes need a
   * connection. Nothing is hidden on this phone alone.
   */
  offline?: boolean;
  testID?: string;
}

/**
 * Web's `SetupChecklist`: the compact row with a progress ring, the next step and one toggle; open,
 * every step with what it adds, a way to it and "Not for me". Finishing the last step during a
 * visit shows "Setup finished" once; a person whose setup was done when Home opened never sees it.
 * The steps and their completion are the engine's (`selectSetupChecklistSteps`). App housekeeping
 * only: each step adds figures to Flump, never a money task (R4).
 */
export function SetupChecklist({
  dismissed,
  onOpenStep,
  onSkipStep,
  onDismiss,
  skipError = null,
  anotherNoticeShows = false,
  offline = false,
  testID = "setup-checklist",
  ...inputs
}: SetupChecklistProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [expanded, setExpanded] = useState(false);
  const [hiddenNow, setHiddenNow] = useState(false);
  const dismissing = useRef(false);
  const steps = selectSetupChecklistSteps(inputs);
  // Captured once, so the finished row shows only for a setup finished during this visit.
  const [startedIncomplete] = useState(
    () => steps.length > 0 && steps.some((step) => !step.isComplete),
  );
  const done = steps.filter((step) => step.isComplete).length;
  const next = steps.find((step) => !step.isComplete) ?? null;

  if (dismissed || hiddenNow || steps.length === 0) {
    return null;
  }

  const hide = () => {
    if (offline || dismissing.current) {
      return;
    }
    dismissing.current = true;
    setHiddenNow(true);
    onDismiss();
  };
  const hideButton = (flush?: "start" | "wide") => (
    <Button
      label={CHECKLIST.hideShort}
      accessibilityLabel={CHECKLIST.hide}
      variant="ghost"
      flush={flush}
      size="sm"
      disabled={offline}
      testID={`${testID}-hide`}
      onPress={hide}
    />
  );

  if (done === steps.length) {
    if (!startedIncomplete || anotherNoticeShows) {
      return null;
    }
    return (
      <Card testID={`${testID}-finished`}>
        <View style={styles.finished}>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Icon name="circle-check" color="positive" />
          </View>
          <View style={styles.grow}>
            <Text accessibilityRole="header" textStyle="heading.sm">
              {CHECKLIST.finishedHeading}
            </Text>
            <Text color="secondary">{CHECKLIST.finishedBody}</Text>
          </View>
        </View>
        {hideButton("wide")}
      </Card>
    );
  }

  return (
    <Card testID={testID}>
      <View style={styles.header}>
        <ProgressRing
          value={done}
          max={steps.length}
          label={CHECKLIST.ring}
          valueText={CHECKLIST.ringValue(done, steps.length)}
          testID={`${testID}-ring`}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={
            !expanded && next
              ? `${CHECKLIST.heading}. ${CHECKLIST.next(next.label)}`
              : CHECKLIST.heading
          }
          style={styles.toggle}
          testID={`${testID}-toggle`}
          onPress={() => setExpanded((open) => !open)}
        >
          <Text accessibilityRole="header" textStyle="heading.sm">
            {CHECKLIST.heading}
          </Text>
          {!expanded && next ? (
            <Text color="secondary" textStyle="body.sm">
              {CHECKLIST.next(next.label)}
            </Text>
          ) : null}
        </Pressable>
      </View>
      <View style={styles.actions}>
        {!expanded && next ? (
          <Button
            label={next.actionLabel}
            variant="secondary"
            size="sm"
            accessibilityRole="link"
            testID={`${testID}-next-action`}
            onPress={() => onOpenStep(next.key)}
          />
        ) : null}
        {hideButton(!expanded && next ? undefined : "start")}
      </View>
      {expanded ? (
        <View style={styles.list} testID={`${testID}-list`}>
          {skipError ? <InlineAlert tone="danger" message={skipError} /> : null}
          {steps.map((step) => {
            const isNext = next?.key === step.key;
            return (
              <View key={step.key} style={styles.step} testID={`${testID}-step-${step.key}`}>
                <View
                  style={styles.mark}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  <Icon
                    name={step.isComplete ? "circle-check" : "circle"}
                    color={step.isComplete ? "positive" : "secondary"}
                    size="sm"
                  />
                </View>
                <View style={styles.grow}>
                  <Text
                    textStyle="label.md"
                    accessibilityLabel={`${step.label}, ${step.isComplete ? CHECKLIST.done : CHECKLIST.notDone}`}
                  >
                    {step.label}
                  </Text>
                  <Text color="secondary" textStyle="body.sm">
                    {step.description}
                  </Text>
                  {step.isComplete ? null : (
                    <View style={styles.actions}>
                      <Button
                        label={step.actionLabel}
                        variant={isNext ? "secondary" : "outline"}
                        size="sm"
                        accessibilityRole="link"
                        testID={`${testID}-open-${step.key}`}
                        onPress={() => onOpenStep(step.key)}
                      />
                      <Button
                        label={CHECKLIST.notForMe}
                        accessibilityLabel={CHECKLIST.notForMeLabel(step.label)}
                        variant="ghost"
                        size="sm"
                        disabled={offline}
                        testID={`${testID}-skip-${step.key}`}
                        onPress={() => onSkipStep(step.key)}
                      />
                    </View>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
    </Card>
  );
}
