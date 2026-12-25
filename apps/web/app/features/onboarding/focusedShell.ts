import { useMatches } from "react-router";

/**
 * Route `handle` for a focused flow (UX N9): the page draws its own logo, steps and "Save and
 * exit", so the app shell leaves out the header navigation and the phone bottom bar.
 */
export const FOCUSED_SHELL_HANDLE = { focusedShell: true } as const;

/** The focused shell with nothing drawn behind the page: Clear view. */
export const PLAIN_SHELL_HANDLE = { focusedShell: true, plainShell: true } as const;

type Matches = ReadonlyArray<{ handle?: unknown }>;

/** True when any matched route asks for the focused shell. */
export function isFocusedShell(matches: Matches): boolean {
  return matches.some(
    (match) =>
      typeof match.handle === "object" &&
      match.handle !== null &&
      (match.handle as { focusedShell?: unknown }).focusedShell === true,
  );
}

/** True when any matched route asks for the plain one. */
export function isPlainShell(matches: Matches): boolean {
  return matches.some(
    ({ handle }) =>
      typeof handle === "object" &&
      handle !== null &&
      "plainShell" in handle &&
      handle.plainShell === true,
  );
}

/** For the app shell (root.tsx): hide the header and bottom bar when this is true. */
export function useIsFocusedShell(): boolean {
  return isFocusedShell(useMatches());
}

/** For the app shell: a focused page that keeps a plain background and the app's own notices. */
export function useIsPlainShell(): boolean {
  return isPlainShell(useMatches());
}
