import { Search } from "@flump/icons/web";
import { Icon } from "@repo/ui";
import type { Theme } from "@repo/ui";
import { useCallback, useState } from "react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useCodeOnOpen } from "~/hooks/useCodeOnOpen";
import { allFeaturesButton } from "../AllFeaturesButton/AllFeaturesButton.styles";
import { navLabel } from "../buildNavManifest";
import { SEARCH_BUTTON_ID } from "./searchButtonId";

const loadShortcut = async () => ({
  Shortcut: (await import("../SearchShortcut/SearchShortcut")).SearchShortcut,
});

export interface SearchButtonProps {
  open: boolean;
  theme: Theme;
  onOpenChange: (open: boolean) => void;
}

export const SearchButton: FC<SearchButtonProps> = ({ open, theme, onOpenChange }) => {
  const { t } = useTranslation();
  const [near, setNear] = useState(false);
  const close = useCallback(() => onOpenChange(false), [onOpenChange]);
  const late = useCodeOnOpen(loadShortcut, { open, ahead: true, onFailed: close });
  return (
    <>
      <button
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-keyshortcuts="Meta+K Control+K"
        aria-label={navLabel(t, "search")}
        className={allFeaturesButton({ from: "tablet" })}
        id={SEARCH_BUTTON_ID}
        type="button"
        onClick={() => onOpenChange(true)}
        onFocus={() => setNear(true)}
        onPointerEnter={() => setNear(true)}
      >
        <Icon icon={Search} size="sm" />
      </button>
      {late && <late.Shortcut near={near} open={open} theme={theme} onOpenChange={onOpenChange} />}
    </>
  );
};
