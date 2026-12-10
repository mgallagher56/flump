import { createContext, useCallback, useContext, useState } from "react";
import type { ReactNode } from "react";
import { memorySectionOpenStore } from "../../device/sectionOpen";
import type { SectionOpenStore } from "../../device/sectionOpen";

/**
 * Outside a provider (a component test, a gallery panel) nothing is remembered: each hook keeps its
 * own state. The app mounts `SectionOpenProvider` once, in `app/_layout.tsx`.
 */
const SectionOpenContext = createContext<SectionOpenStore | null>(null);

export interface SectionOpenProviderProps {
  children: ReactNode;
  /** Where the open sections are kept: the secure store in the app. Left out, in memory. */
  store?: SectionOpenStore;
}

/**
 * Holds the store of remembered open sections (collapsible sections, owner decision A, 9 Dec 2026),
 * as web's `flump.section-open`: one per app, so every collapsible section reads and writes the
 * same map.
 */
export function SectionOpenProvider({ children, store }: SectionOpenProviderProps) {
  const [sections] = useState(() => store ?? memorySectionOpenStore());
  return <SectionOpenContext.Provider value={sections}>{children}</SectionOpenContext.Provider>;
}

/**
 * Open state for a collapsible section, remembered on this phone under `name` (web's
 * `useRememberedOpen`). Without a name, or outside a provider, it is plain state.
 *
 * `defaultOpen` is read once, on mount: a section's default is fixed in the code, and what is kept
 * is only ever a change from it. The stored state is read synchronously, so the first frame is
 * right. Pass `remember: false` to the setter for an opening the person did not choose (a link to
 * the section, "Update your details").
 */
export function useRememberedOpen(
  name: string | undefined,
  defaultOpen: boolean,
): [boolean, (open: boolean, remember?: boolean) => void] {
  const store = useContext(SectionOpenContext);
  const [initialDefault] = useState(defaultOpen);
  const readFor = (key: string | undefined) =>
    (key === undefined ? undefined : store?.read(key)) ?? initialDefault;
  const [state, setState] = useState(() => ({ name, open: readFor(name) }));
  // A new name reads its own state (React's "adjusting state when a prop changes").
  let open = state.open;
  if (state.name !== name) {
    open = readFor(name);
    setState({ name, open });
  }

  const setOpen = useCallback(
    (next: boolean, remember = true) => {
      setState({ name, open: next });
      if (name !== undefined && remember && store) {
        void store.write(name, next, initialDefault);
      }
    },
    [name, store, initialDefault],
  );

  return [open, setOpen];
}
