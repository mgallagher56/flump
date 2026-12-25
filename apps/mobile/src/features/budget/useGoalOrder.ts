import type { GoalOrderEntry, SavedGoalOrder } from "@flump/finance-engine/goals-in-order";
import { useState } from "react";
import { useRefreshAccountGoals } from "../../data/accountGoals";
import { useCheckInQueries } from "../../data/checkIn";
import { isPlusRefusal } from "../../data/problems";
import { useProfile, useSaveProfile } from "../../data/profile";

export interface GoalOrderSaves {
  saved: SavedGoalOrder;
  keep: (order: Array<GoalOrderEntry>) => Promise<boolean>;
  saving: boolean;
  clearProblem: () => void;
  problem: "plus" | "conflict" | "failed" | null;
}

const NO_ORDER: SavedGoalOrder = [];

export function useGoalOrder(): GoalOrderSaves {
  const saved = useProfile().data?.goalOrder ?? NO_ORDER;
  const save = useSaveProfile();
  const { refreshAll } = useCheckInQueries();
  const refreshGoals = useRefreshAccountGoals();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<GoalOrderSaves["problem"]>(null);

  const keep = async (order: Array<GoalOrderEntry>): Promise<boolean> => {
    setSaving(true);
    setProblem(null);
    let refused = false;
    const result = await save(
      { goalOrder: order.length > 0 ? order : null },
      {
        online: true,
        onFailed: (error) => {
          refused = isPlusRefusal(error);
        },
      },
    );
    if (result === "conflict") {
      await Promise.all([refreshAll(), refreshGoals()]);
    }
    setSaving(false);
    if (result === "saved") {
      return true;
    }
    setProblem(refused ? "plus" : result === "conflict" ? "conflict" : "failed");
    return false;
  };

  return { saved, keep, saving, problem, clearProblem: () => setProblem(null) };
}
