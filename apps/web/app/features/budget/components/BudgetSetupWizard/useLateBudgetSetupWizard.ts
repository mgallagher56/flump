import { useDelayedPending } from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import { fetchBudgetSetupWizard, fetchedBudgetSetupWizard } from "./budgetSetupWizardFile";

const CONTROLS = "a, button, input, select, textarea, summary";

/**
 * The budget set-up wizard, fetched once the page has drawn, so it stays out of Budget's first load
 * (`scripts/check-web-weight.ts`). Not `React.lazy`: that blanks the page for a moment when the
 * wizard opens even once the file is here, and keeps a failed fetch for good.
 */
export const useLateBudgetSetupWizard = () => {
  const [Wizard, setWizard] = useState(fetchedBudgetSetupWizard);
  const [isWaiting, setIsWaiting] = useState(false);
  const isSlow = useDelayedPending(isWaiting);
  // The press being waited for. Any other press on the page moves it on, so a late file never
  // takes the place of something the person has since opened.
  const press = useRef(0);

  useEffect(() => {
    // Not shown when it fails: opening the wizard asks again.
    fetchBudgetSetupWizard().then(
      (component) => setWizard(() => component),
      () => undefined,
    );
  }, []);

  useEffect(() => {
    if (!isWaiting) {
      return;
    }
    const movedOn = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest(CONTROLS)) {
        press.current += 1;
        setIsWaiting(false);
      }
    };
    document.addEventListener("click", movedOn, true);
    return () => document.removeEventListener("click", movedOn, true);
  }, [isWaiting]);

  /** Calls `onReady` at once when the file is here, or when it arrives. */
  const open = (onReady: () => void, onFail: () => void) => {
    if (Wizard) {
      onReady();
      return;
    }
    press.current += 1;
    const thisPress = press.current;
    const settle = (then: () => void) => {
      if (press.current === thisPress) {
        setIsWaiting(false);
        then();
      }
    };
    setIsWaiting(true);
    fetchBudgetSetupWizard().then(
      (component) => {
        setWizard(() => component);
        settle(onReady);
      },
      () => settle(onFail),
    );
  };

  return { Wizard, open, isSlow: isWaiting && isSlow };
};
