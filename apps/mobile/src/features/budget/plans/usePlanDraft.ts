import type { PlanDto, SavePlanRequest } from "@flump/api-contract";
import type { PlanChange } from "@flump/finance-engine/plans";
import * as Crypto from "expo-crypto";
import { useState } from "react";
import { useSavedPlanWrites } from "../../../data/savedPlans";
import type { SavePlanResult } from "../../../data/savedPlans";
import { useAddKey } from "../useAddKey";

type Changes = PlanDto["changes"];

const same = (a: ReadonlyArray<PlanChange>, b: ReadonlyArray<PlanChange>) =>
  JSON.stringify(a) === JSON.stringify(b);

export function usePlanDraft(opened: PlanDto | null, plans: ReadonlyArray<PlanDto> | undefined) {
  const writes = useSavedPlanWrites();
  const addKey = useAddKey(Crypto.randomUUID);
  const [base, setBase] = useState(opened);
  const [name, setName] = useState(opened?.name ?? "");
  const [changes, setChanges] = useState<Changes>(opened?.changes ?? []);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<Exclude<SavePlanResult["result"], "saved"> | null>(null);
  const unsaved = !same(changes, base?.changes ?? []);

  const latest = plans?.find((plan) => plan.id === base?.id);
  if (base && latest && latest.updatedAt > base.updatedAt && !saving) {
    if (!unsaved) {
      setBase(latest);
      setChanges(latest.changes);
    } else if (same(latest.changes, base.changes)) {
      setBase(latest);
    }
  }

  const change = (next: Changes) => {
    setChanges(next);
    setProblem(null);
  };

  const save = async (newName: string): Promise<boolean> => {
    const plan: SavePlanRequest = { name: newName, changes };
    setSaving(true);
    setProblem(null);
    const outcome = base
      ? await writes.update(base.id, plan, base.updatedAt)
      : await writes.create(plan, addKey(plan));
    setSaving(false);
    if (outcome.result === "saved") {
      setBase(outcome.plan);
      setName(outcome.plan.name);
      setChanges(outcome.plan.changes);
      return true;
    }
    if (outcome.result === "conflict" && outcome.latest) {
      setBase(outcome.latest);
    }
    if (outcome.result === "gone") {
      setBase(null);
    }
    setProblem(outcome.result);
    return false;
  };

  const takeOut = (id: string) => {
    const without = (all: Changes) => all.filter((one) => one.id !== id);
    setChanges(without);
    setBase((was) => was && { ...was, changes: without(was.changes) });
  };

  return {
    base,
    name: base?.name ?? name,
    changes,
    unsaved,
    isSaved: (change: PlanChange) => base?.changes.some((one) => same([one], [change])) === true,
    saving,
    problem,
    clearProblem: () => setProblem(null),
    change,
    save,
    takeOut,
  };
}
