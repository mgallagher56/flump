import { homeChartChoices } from "@flump/api-contract";
import type { HomeChart, HomeChartsChange, SavedHomeCharts } from "@flump/api-contract";
import { useRef, useState } from "react";

interface ChoicesOptions {
  saved: SavedHomeCharts;
  canCustomise: boolean;
  /** Whether a default chart has anything to draw: one with nothing is not shown. */
  hasFigures: (chart: HomeChart) => boolean;
  onSave: (change: HomeChartsChange) => Promise<void>;
}

/**
 * The charts on Home and every change to them (`homeChartChoices`). A change shows at once and is
 * undone if its save fails.
 */
export function useHomeChartChoices({ saved, canCustomise, hasFigures, onSave }: ChoicesOptions) {
  const [draft, setDraft] = useState<HomeChartsChange | null>(null);
  const [failed, setFailed] = useState(false);
  const lastSave = useRef(0);
  const choices = homeChartChoices({ ...saved, ...draft }, canCustomise, hasFigures);

  const save = async (change: HomeChartsChange): Promise<boolean> => {
    lastSave.current += 1;
    const thisSave = lastSave.current;
    setFailed(false);
    setDraft((held) => ({ ...held, ...change }));
    try {
      await onSave(change);
      // A newer change holds the list now; otherwise the saved profile is the truth again.
      if (thisSave === lastSave.current) {
        setDraft(null);
      }
      return true;
    } catch {
      if (thisSave === lastSave.current) {
        setDraft(null);
        setFailed(true);
      }
      return false;
    }
  };

  return {
    ...choices,
    failed,
    add: (chart: HomeChart) => save(choices.add(chart)),
    change: (chart: HomeChart) => save(choices.change(chart)),
    takeOff: (id: string) => save(choices.takeOff(id)),
    move: (id: string, offset: -1 | 1) => save(choices.move(id, offset)),
    bringBack: () => save(choices.bringBack()),
  };
}
