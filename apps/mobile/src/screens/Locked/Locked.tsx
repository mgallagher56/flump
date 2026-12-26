import { APP_LOCK, APP_PIN, LOCKED } from "@flump/copy/appLock";
import { useState } from "react";
import type { PinCheck } from "../../auth/appPin";
import type { AppLockDetails } from "../../auth/deviceLock";
import { Button } from "../../components/Button/Button";
import { FormField } from "../../components/FormField/FormField";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { PinField } from "../../components/PinField/PinField";
import type { TextRef } from "../../components/Text/Text";
import { SIGN_OUT } from "../../copy/auth";
import { problemHaptic } from "../../device/haptics";
import { sayProblem } from "../../device/sayProblem";
import { useFocusAfterDraw } from "../../navigation/useFocusAfterDraw";
import { StatusMessage } from "../StatusMessage/StatusMessage";

export function pinProblem(answer: PinCheck): string | null {
  switch (answer.result) {
    case "right":
      return null;
    case "wrong":
      return APP_PIN.wrong(answer.triesLeft);
    case "tooMany":
      return APP_PIN.noTries;
    case "unavailable":
      return APP_PIN.unavailable;
  }
}

export interface LockedProps {
  phase: "locked" | "signInNeeded";
  details: Pick<AppLockDetails, "triesLeft" | "biometricKind" | "biometricsOn" | "prompt">;
  onPin: (pin: string) => Promise<PinCheck>;
  onBiometrics: () => void;
  onReplacePin: () => void;
  replacing?: boolean;
  replaceProblem?: string | null;
  onSignOut: () => void;
}

/**
 * In place of the signed-in shell while the app is locked (E12 S9): on a cold start and after 60
 * seconds away. It shows no figures. Flump's own PIN opens it, or Face ID or a fingerprint for
 * someone who uses one; after too many wrong PINs, or with none set, signing in again does.
 */
export function Locked({
  phase,
  details,
  onPin,
  onBiometrics,
  onReplacePin,
  replacing = false,
  replaceProblem = null,
  onSignOut,
}: LockedProps) {
  const [error, setError] = useState<string | null>(null);
  const { target, focusTarget } = useFocusAfterDraw<TextRef>({ alreadyShown: true });
  const { biometricKind, biometricsOn, prompt, triesLeft } = details;
  const takesPin = phase === "locked" && triesLeft > 0;
  const usesBiometrics = phase === "locked" && biometricsOn && biometricKind !== null;

  async function tryPin(pin: string) {
    const answer = await onPin(pin);
    const problem = pinProblem(answer);
    setError(problem);
    if (answer.result === "tooMany") {
      problemHaptic();
      focusTarget();
    } else if (problem) {
      sayProblem(problem);
    }
  }

  const [heading, body] =
    phase === "signInNeeded"
      ? [LOCKED.noPinHeading, LOCKED.noPin]
      : takesPin
        ? [LOCKED.heading, undefined]
        : usesBiometrics
          ? [LOCKED.heading, LOCKED.noTriesWith(biometricKind)]
          : [LOCKED.noTriesHeading, LOCKED.noTries];
  return (
    <StatusMessage heading={heading} headingRef={target} body={body} testID="locked">
      {replaceProblem ? <InlineAlert tone="danger" message={replaceProblem} /> : null}
      {takesPin ? (
        <FormField label={LOCKED.pin} error={error}>
          <PinField
            accessibilityLabel={APP_PIN.spoken(LOCKED.pin)}
            onStart={() => setError(null)}
            onComplete={tryPin}
            focus={!usesBiometrics || prompt === "closed"}
            testID="locked-pin"
          />
        </FormField>
      ) : null}
      {usesBiometrics ? (
        <Button
          label={APP_LOCK.openWithBiometrics(biometricKind)}
          size="lg"
          variant={takesPin ? "secondary" : "primary"}
          disabled={prompt === "open"}
          testID="locked-biometrics"
          onPress={onBiometrics}
        />
      ) : null}
      <Button
        label={takesPin ? LOCKED.forgotten : LOCKED.signInAgain}
        size={takesPin ? "md" : "lg"}
        variant={takesPin ? "ghost" : usesBiometrics ? "secondary" : "primary"}
        pending={replacing}
        testID="locked-replace-pin"
        onPress={onReplacePin}
      />
      <Button label={SIGN_OUT} variant="ghost" testID="locked-sign-out" onPress={onSignOut} />
    </StatusMessage>
  );
}
