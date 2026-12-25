import { useDelayedPending } from "@repo/ui";
import { useEffect, useRef, useState } from "react";

const CONTROLS = "a, button, input, select, textarea, summary, [role^=menuitem]";

/**
 * A part of the page that opens on a press (Budget's set-up wizard, the Add account form),
 * fetched once the page has drawn, so it stays out of the page's first load
 * (`scripts/check-web-weight.ts`). Not `React.lazy`: that blanks the page for a moment when the
 * part opens even once the file is here, and keeps a failed fetch for good.
 */
export const useLateComponent = <Component>(
  /** The component, if its file has already arrived. */
  fetched: () => Component | null,
  /** Asks for the file. A constant, so it is fetched once. */
  fetchFile: () => Promise<Component>,
) => {
  const [Late, setLate] = useState(fetched);
  const [isWaiting, setIsWaiting] = useState(false);
  const isSlow = useDelayedPending(isWaiting);
  // The press being waited for. Any other press on the page moves it on, so a late file never
  // takes the place of something the person has since opened.
  const press = useRef(0);

  useEffect(() => {
    // Not shown when it fails: opening the part asks again.
    fetchFile().then(
      (component) => setLate(() => component),
      () => undefined,
    );
  }, [fetchFile]);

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

  /** Calls `onReady` with the file at once when it is here, or when it arrives. */
  const open = (onReady: (component: Component) => void, onFail: () => void) => {
    if (Late) {
      onReady(Late);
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
    fetchFile().then(
      (component) => {
        setLate(() => component);
        settle(() => onReady(component));
      },
      () => settle(onFail),
    );
  };

  return { Late, open, isSlow: isWaiting && isSlow };
};
