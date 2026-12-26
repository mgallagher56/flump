import { APP_LOCK, APP_PIN, BIOMETRICS_OFFER, LOCKED } from "@flump/copy/appLock";
import { useState } from "react";
import type { ComponentRef } from "react";
import { AccessibilityInfo } from "react-native";
import type { View } from "react-native";
import type { PinCheck } from "../../auth/appPin";
import type { BiometricKind } from "../../auth/biometrics";
import { useTurnOnBiometrics } from "../../auth/useTurnOnBiometrics";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { FormField } from "../../components/FormField/FormField";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { useNewPin } from "../../components/NewPin/useNewPin";
import { PinField } from "../../components/PinField/PinField";
import { SaveFailure } from "../../components/SaveFailure/SaveFailure";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import { problemHaptic } from "../../device/haptics";
import { sayProblem } from "../../device/sayProblem";
import { useFocusAfterDraw } from "../../navigation/useFocusAfterDraw";
import { pinProblem } from "../Locked/Locked";

export interface ChangePinProps {
  triesLeft: number;
  onCheck: (pin: string) => Promise<PinCheck>;
  onChange: (current: string, next: string) => Promise<boolean>;
  offer: BiometricKind | null;
  onUseBiometrics: () => Promise<boolean>;
  onReplacePin: () => void;
  replacing?: boolean;
  replaceProblem?: string | null;
  onDone: () => void;
}

export function ChangePin({
  triesLeft,
  onCheck,
  onChange,
  offer,
  onUseBiometrics,
  onReplacePin,
  replacing = false,
  replaceProblem = null,
  onDone,
}: ChangePinProps) {
  const [step, setStep] = useState<"current" | "new" | "done">("current");
  const [error, setError] = useState<string | null>(null);
  const { asking, hasFailed, turnOn } = useTurnOnBiometrics(onUseBiometrics);
  const [current, setCurrent] = useState("");
  const { target, focusTarget } = useFocusAfterDraw<ComponentRef<typeof View>>();

  async function check(pin: string) {
    const answer = await onCheck(pin);
    const problem = pinProblem(answer);
    setError(problem);
    if (answer.result === "tooMany") {
      problemHaptic();
      focusTarget();
    } else if (problem) {
      sayProblem(problem);
    } else {
      setCurrent(pin);
      setStep("new");
      AccessibilityInfo.announceForAccessibility(APP_PIN.new);
    }
  }

  async function change(pin: string) {
    const isChanged = await onChange(current, pin);
    if (isChanged) {
      setCurrent("");
      setStep("done");
      focusTarget();
    }
    return isChanged;
  }

  const newPin = useNewPin(change);
  const field =
    step === "current"
      ? { label: APP_PIN.current, error, clearError: () => setError(null), complete: check }
      : newPin;

  async function takeOffer() {
    if (await turnOn()) {
      onDone();
    }
  }

  return (
    <Screen edges={["right", "bottom", "left"]} testID="change-pin">
      <Card>
        {step === "current" && replaceProblem ? (
          <InlineAlert tone="danger" message={replaceProblem} />
        ) : null}
        {step === "done" ? (
          <>
            <InlineAlert
              ref={target}
              tone="info"
              message={APP_PIN.changed}
              announce={false}
              testID="change-pin-done"
            />
            {offer ? (
              <>
                <Text textStyle="body.md">{BIOMETRICS_OFFER.heading(offer)}</Text>
                <SaveFailure
                  message={hasFailed ? APP_LOCK.biometricsFailed : null}
                  testID="change-pin-offer-failed"
                />
                <Button
                  label={APP_LOCK.openWithBiometrics(offer)}
                  pending={asking}
                  testID="change-pin-offer"
                  onPress={() => void takeOffer()}
                />
              </>
            ) : null}
            <Button
              label={APP_PIN.back}
              variant={offer ? "secondary" : "primary"}
              disabled={asking}
              testID="change-pin-back"
              onPress={onDone}
            />
          </>
        ) : (
          <>
            {step === "new" || triesLeft > 0 ? (
              <FormField label={field.label} error={field.error}>
                <PinField
                  accessibilityLabel={APP_PIN.spoken(field.label)}
                  onStart={field.clearError}
                  onComplete={field.complete}
                  focus
                  testID={step === "new" ? "new-pin" : "current-pin"}
                />
              </FormField>
            ) : (
              <InlineAlert ref={target} tone="info" message={APP_PIN.noTries} announce={false} />
            )}
            {step === "current" ? (
              <Button
                label={triesLeft > 0 ? LOCKED.forgotten : LOCKED.signInAgain}
                variant={triesLeft > 0 ? "ghost" : "primary"}
                pending={replacing}
                testID="change-pin-replace"
                onPress={onReplacePin}
              />
            ) : null}
          </>
        )}
      </Card>
    </Screen>
  );
}
