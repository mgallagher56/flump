import { useEffect, useState } from "react";

interface CodeOnOpenOptions {
  open: boolean;
  /** Fetch it before the first press, where that press is likely. */
  ahead?: boolean;
  /** The code did not arrive for a press: close, so the next press asks again. */
  onFailed: () => void;
}

/**
 * The code of something a press opens, kept out of the page's first load; null until it is in. A
 * failed download only leaves it closed. `React.lazy` would throw it to the error page, whose own
 * header asks for the same code.
 */
export function useCodeOnOpen<T>(
  load: () => Promise<T>,
  { open, ahead = false, onFailed }: CodeOnOpenOptions,
): T | null {
  const [code, setCode] = useState<{ value: T } | null>(null);
  const wanted = code === null && (open || ahead);
  useEffect(() => {
    if (!wanted) {
      return;
    }
    let live = true;
    load().then(
      (value) => {
        if (live) {
          setCode({ value });
        }
      },
      () => {
        if (live && open) {
          onFailed();
        }
      },
    );
    return () => {
      live = false;
    };
  }, [wanted, open, load, onFailed]);
  return code ? code.value : null;
}
