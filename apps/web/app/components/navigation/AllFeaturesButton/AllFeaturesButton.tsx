import { LayoutGrid } from "@flump/icons/web";
import { Icon } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import type { AllFeatures } from "../AllFeatures/AllFeatures";
import { navLabel } from "../buildNavManifest";
import { allFeaturesButton } from "./AllFeaturesButton.styles";
import { ALL_FEATURES_BUTTON_ID } from "./allFeaturesButtonId";

/**
 * Opens the grid of every page (`AllFeatures`) from any page, signed in, on wide screens (owner,
 * 23 December 2026). The button is in the page from the first paint and the grid's code loads as
 * the pointer or focus reaches it, so no page carries it. A load that failed is tried again by the
 * next press.
 */
export const AllFeaturesButton: FC = () => {
  const { t } = useTranslation();
  const [grid, setGrid] = useState<{ Grid: typeof AllFeatures } | null>(null);
  const [open, setOpen] = useState(false);

  const load = () => {
    if (grid) {
      return;
    }
    import("../AllFeatures/AllFeatures").then(
      ({ AllFeatures: Grid }) => setGrid({ Grid }),
      () => setOpen(false),
    );
  };

  return (
    <>
      <button
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={navLabel(t, "allFeatures")}
        className={allFeaturesButton()}
        data-testid={ALL_FEATURES_BUTTON_ID}
        id={ALL_FEATURES_BUTTON_ID}
        type="button"
        onClick={() => {
          setOpen(true);
          load();
        }}
        onFocus={load}
        onPointerEnter={load}
      >
        <Icon icon={LayoutGrid} size="sm" />
      </button>
      {grid && (
        <grid.Grid
          open={open}
          returnFocusTo={() => document.getElementById(ALL_FEATURES_BUTTON_ID)}
          onOpenChange={setOpen}
        />
      )}
    </>
  );
};
