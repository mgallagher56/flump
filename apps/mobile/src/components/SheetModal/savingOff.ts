import { createContext, useContext, useEffect, useRef } from "react";

/**
 * Set where nothing can be saved (an example, before an account): says so, in place of whatever
 * would have opened to save something. Null in the signed-in app.
 */
export const SavingOffContext = createContext<(() => void) | null>(null);

/**
 * For a sheet, dialog or form that would save something: where nothing can be saved the notice opens
 * in its place, straight away, and `close` lets the page forget it. True while it must not be drawn.
 */
export function useNoticeInstead(visible: boolean, close: (() => void) | undefined): boolean {
  const say = useContext(SavingOffContext);
  const latest = useRef({ say, close });
  useEffect(() => {
    latest.current = { say, close };
  }, [say, close]);
  const instead = visible && say !== null;
  useEffect(() => {
    if (instead) {
      latest.current.close?.();
      latest.current.say?.();
    }
  }, [instead]);
  return instead;
}

/**
 * For a control in the page that saves as it is pressed. Call it first: where nothing can be saved it
 * says so and answers true, and the control stops there.
 */
export function useSaidNotSaved(): () => boolean {
  const say = useContext(SavingOffContext);
  return () => {
    say?.();
    return say !== null;
  };
}
