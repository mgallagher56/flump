import { useState } from "react";
import type { FC } from "react";
import type { HouseholdViewMode } from "../household";

/**
 * Which view a page shows, "Me" or "Household". Few people share a household, so the file of the
 * page's Household view loads when they first open it. `load` gives that view.
 */
export function useHouseholdView<Props>(load: () => Promise<FC<Props>>) {
  const [mode, setMode] = useState<HouseholdViewMode>("me");
  const [View, setView] = useState<FC<Props> | null>(null);
  const [failed, setFailed] = useState(false);

  const changeMode = async (next: HouseholdViewMode) => {
    setMode(next);
    if (next === "me" || View) {
      return;
    }
    setFailed(false);
    try {
      const loaded = await load();
      setView(() => loaded);
    } catch {
      setFailed(true);
    }
  };

  /** The pressed button goes with its message, so the focus returns to the open tab first. */
  const retry = () => {
    document
      .querySelector<HTMLElement>('#household-view-switch [role="tab"][aria-selected="true"]')
      ?.focus();
    void changeMode("household");
  };

  return {
    mode,
    View,
    failed,
    opening: mode === "household" && !View && !failed,
    changeMode: (next: HouseholdViewMode) => void changeMode(next),
    retry,
  };
}
