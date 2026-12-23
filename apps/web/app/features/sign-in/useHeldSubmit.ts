import { useCallback, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { HumanCheckState } from "./components/HumanCheck/HumanCheck";

/**
 * Holds a form until the human check has finished. The check is out of sight for most people, so
 * someone quick (or whose browser filled the address in) can press the button before it has an
 * answer; the form then goes by itself as soon as there is one.
 */
export function useHeldSubmit() {
  const isSettled = useRef(false);
  const held = useRef<HTMLFormElement | null>(null);
  const [isHeld, setIsHeld] = useState(false);
  const [isPersonNeeded, setIsPersonNeeded] = useState(false);

  const onSubmit = useCallback((event: FormEvent<HTMLFormElement>) => {
    if (!isSettled.current) {
      event.preventDefault();
      held.current = event.currentTarget;
      setIsHeld(true);
    }
  }, []);

  const onCheckChange = useCallback((state: HumanCheckState) => {
    isSettled.current = state !== "asking";
    setIsPersonNeeded(false);
    const form = held.current;
    if (isSettled.current && form) {
      held.current = null;
      setIsHeld(false);
      form.requestSubmit();
    }
  }, []);

  const onInteractive = useCallback(() => setIsPersonNeeded(true), []);

  return { isHeld, isPersonNeeded, onSubmit, onCheckChange, onInteractive };
}
