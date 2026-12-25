import type { GoalOrderEntry, SavedGoalOrder } from "@flump/finance-engine";
import { useState } from "react";
import { isPlusRefusal } from "~/features/plus/plusPrompt";
import { useUserProfile } from "~/hooks/useUserProfile";

export interface GoalOrderSaves {
  saved: SavedGoalOrder;
  keep: (order: Array<GoalOrderEntry>) => Promise<boolean>;
  saving: boolean;
  clearProblem: () => void;
  problem: "plus" | "failed" | null;
}

const NO_ORDER: SavedGoalOrder = [];

export function useGoalOrder(): GoalOrderSaves {
  const { profile, updateProfile } = useUserProfile();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<GoalOrderSaves["problem"]>(null);

  const keep = async (order: Array<GoalOrderEntry>): Promise<boolean> => {
    setSaving(true);
    setProblem(null);
    try {
      await updateProfile({ goalOrder: order.length > 0 ? order : null });
      return true;
    } catch (error) {
      setProblem(isPlusRefusal(error) ? "plus" : "failed");
      return false;
    } finally {
      setSaving(false);
    }
  };

  return {
    saved: profile.goalOrder ?? NO_ORDER,
    keep,
    saving,
    problem,
    clearProblem: () => setProblem(null),
  };
}
