import { APP_PIN } from "@flump/copy/appLock";
import { useState } from "react";
import { AccessibilityInfo } from "react-native";
import { isEasyPin } from "../../auth/appPin";
import { sayProblem } from "../../device/sayProblem";

export function useNewPin(onChosen: (pin: string) => Promise<boolean>) {
  const [first, setFirst] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function startAgain(why: string) {
    setFirst(null);
    setError(why);
    sayProblem(why);
  }

  async function complete(pin: string) {
    if (first === null) {
      if (isEasyPin(pin)) {
        startAgain(APP_PIN.tooEasy);
        return;
      }
      setFirst(pin);
      setError(null);
      AccessibilityInfo.announceForAccessibility(APP_PIN.again);
    } else if (pin !== first) {
      startAgain(APP_PIN.different);
    } else if (await onChosen(pin)) {
      setFirst(null);
    } else {
      startAgain(APP_PIN.notSaved);
    }
  }

  return {
    label: first === null ? APP_PIN.new : APP_PIN.again,
    error,
    clearError: () => setError(null),
    complete,
  };
}
