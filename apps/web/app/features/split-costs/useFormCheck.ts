import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

/**
 * A form that says what is wrong only once it has been sent: `check` turns its error lines on and
 * moves to the first box with one, so the keyboard and a screen reader land on what to put right.
 */
export function useFormCheck(): {
  formRef: RefObject<HTMLFormElement | null>;
  check: () => void;
  shown: (line: string | undefined) => string | undefined;
} {
  const formRef = useRef<HTMLFormElement>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (tries > 0) {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }
  }, [tries]);
  return {
    formRef,
    check: () => setTries((n) => n + 1),
    shown: (line) => (tries > 0 ? line : undefined),
  };
}
