import { useEffect, useState } from "react";

interface LoadedCode<T> {
  /** The code, when it is in already. */
  loaded: () => T | undefined;
  load: () => Promise<T>;
}

/**
 * The code of a part of the page's frame that `holdHydration` has in before the first render, or
 * undefined. It is fetched here when the part first appears later, or when the first fetch failed;
 * a failure then leaves what the server sent.
 */
export function useLoadedCode<T>({ loaded, load }: LoadedCode<T>): { value: T | undefined } {
  const [code, setCode] = useState<{ value: T | undefined }>(() => ({ value: loaded() }));
  const { value } = code;
  useEffect(() => {
    if (value) {
      return;
    }
    let live = true;
    load().then(
      (late) => {
        if (live) {
          setCode({ value: late });
        }
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [value, loaded, load]);
  return code;
}
