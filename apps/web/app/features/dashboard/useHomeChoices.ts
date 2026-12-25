import type { HomeChartsChange, HomeLayoutChange } from "@flump/api-contract";
import { useRef, useState } from "react";
import type { UserProfile } from "~/hooks/useUserProfile";

/** What the person chose for Home, as their profile holds it. */
export type HomeChoices = Pick<
  UserProfile,
  "dashboardWidgets" | "dashboardWidgetOrder" | "homeCharts" | "homeDefaultCharts" | "homeLayout"
>;

export type HomeChoicesChange = Partial<HomeLayoutChange> & HomeChartsChange;

interface ChoicesOptions {
  profile: HomeChoices;
  /** Saves to the profile. Null keeps every change on this page only (stories and the example). */
  onSave: ((change: HomeChoicesChange) => Promise<void>) | null;
}

/** Home's choices and one way to change them: a change shows at once, and is undone if not saved. */
export function useHomeChoices({ profile, onSave }: ChoicesOptions) {
  const [draft, setDraft] = useState<HomeChoicesChange | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const lastSave = useRef(0);
  // What no save has kept yet. Each save sends all of it, so one that fails is made up by the next.
  const unsaved = useRef<HomeChoicesChange>({});

  const save = async (change: HomeChoicesChange): Promise<boolean> => {
    lastSave.current += 1;
    const thisSave = lastSave.current;
    setHasFailed(false);
    const all = { ...unsaved.current, ...change };
    unsaved.current = all;
    setDraft(all);
    if (!onSave) {
      return true;
    }
    try {
      await onSave(all);
      // A newer change holds the page now; otherwise the saved profile is the truth again.
      if (thisSave === lastSave.current) {
        unsaved.current = {};
        setDraft(null);
      }
      return true;
    } catch {
      if (thisSave === lastSave.current) {
        unsaved.current = {};
        setDraft(null);
        setHasFailed(true);
      }
      return false;
    }
  };

  const choices: HomeChoices = {
    dashboardWidgets: profile.dashboardWidgets,
    dashboardWidgetOrder: profile.dashboardWidgetOrder,
    homeCharts: profile.homeCharts,
    homeDefaultCharts: profile.homeDefaultCharts,
    homeLayout: profile.homeLayout,
    ...draft,
  };
  return { choices, hasFailed, save };
}
