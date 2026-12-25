import { useEffect, useState } from "react";

/** Moves focus to an element by its id once the page has been drawn with it in its new place. */
export function useFocusNext(): (id: string) => void {
  // A new object each time, so the same control can take focus twice running.
  const [next, setNext] = useState<{ id: string } | null>(null);
  useEffect(() => {
    if (next) {
      document.getElementById(next.id)?.focus();
    }
  }, [next]);
  return (id) => setNext({ id });
}
