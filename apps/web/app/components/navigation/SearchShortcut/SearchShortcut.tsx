import type { Theme } from "@repo/ui";
import { useCallback, useEffect } from "react";
import type { FC } from "react";
import { useCodeOnOpen } from "~/hooks/useCodeOnOpen";

const loadSearch = async () => ({
  Search: (await import("../AppSearch/AppSearch")).AppSearch,
});

const isSearchShortcut = (event: KeyboardEvent): boolean => {
  const held = /Mac|iP/.test(navigator.platform) ? event.metaKey : event.ctrlKey;
  return held && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "k";
};

const isBehindAnotherDialog = (): boolean =>
  document.querySelector('[aria-modal="true"]:not(#app-search)') !== null;

export interface SearchShortcutProps {
  open: boolean;
  near: boolean;
  theme: Theme;
  onOpenChange: (open: boolean) => void;
}

export const SearchShortcut: FC<SearchShortcutProps> = ({ open, near, theme, onOpenChange }) => {
  const close = useCallback(() => onOpenChange(false), [onOpenChange]);
  const loaded = useCodeOnOpen(loadSearch, { open, ahead: near, onFailed: close });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isSearchShortcut(event) || isBehindAnotherDialog()) {
        return;
      }
      event.preventDefault();
      if (event.repeat) {
        return;
      }
      onOpenChange(!open);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  return loaded && <loaded.Search open={open} theme={theme} onOpenChange={onOpenChange} />;
};
