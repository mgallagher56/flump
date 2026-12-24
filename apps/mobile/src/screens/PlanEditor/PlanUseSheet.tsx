import { EDITOR } from "@flump/copy/budget";
import { lineNowRepeating } from "@flump/finance-engine/budget";
import * as Crypto from "expo-crypto";
import { useRef, useState } from "react";
import { BudgetEntryForm } from "../../components/BudgetEntryForm/BudgetEntryForm";
import type {
  EntryValues,
  ValidEntryValues,
} from "../../components/BudgetEntryForm/BudgetEntryForm";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenHandle } from "../../components/Screen/Screen";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import { PLANS_PHONE } from "../../copy/plans";
import { usePlanBudgetWrites } from "../../data/planBudgetWrites";
import type { PlanBudgetResult } from "../../data/planBudgetWrites";
import { categoryChoices } from "../../features/budget/budgetModel";
import {
  budgetAmountProblem,
  changedEntryRequest,
  newEntryRequest,
} from "../../features/budget/entryRequests";
import type { PlanFormUse } from "../../features/budget/plans/planBudgetForm";
import type { ReadyBudget } from "../../features/budget/plans/usePlanWorkings";
import { useAddKey } from "../../features/budget/useAddKey";
import { useKeepingLinkedLine, useKeepLinkedLine } from "../../features/budget/useAddOwnEntry";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";

export interface UsedChange {
  changeId: string;
  use: PlanFormUse;
  values: EntryValues;
  fromPlan: { planId: string; changeId: string } | undefined;
}

export interface PlanUseSheetProps {
  used: UsedChange | null;
  budget: ReadyBudget;
  canSetBills: boolean;
  offline: boolean;
  onClose: () => void;
  onUsed: () => void;
}

export function PlanUseSheet({ used, onClose, ...form }: PlanUseSheetProps) {
  const { system, chosen } = useMotionPreference();
  const [saving, setSaving] = useState(false);
  const [stepBack, setStepBack] = useState<(() => void) | null>(null);
  const scroll = useRef<ScreenHandle>(null);
  if (!used && stepBack) {
    setStepBack(null);
  }
  return (
    <SheetModal
      visible={used !== null}
      animationType={system || chosen ? "none" : "slide"}
      presentationStyle="pageSheet"
      onRequestClose={saving ? undefined : onClose}
      onStepBack={stepBack ?? undefined}
      testID="plan-use"
    >
      {used ? (
        <Screen sheet keyboardAware ref={scroll} testID="plan-use-sheet">
          <UseForm
            {...form}
            used={used}
            saving={saving}
            onSaving={setSaving}
            onStep={(back) => {
              setStepBack(() => back);
              scroll.current?.scrollToTop();
            }}
            onTop={() => scroll.current?.scrollToTop()}
            onClose={onClose}
          />
        </Screen>
      ) : null}
    </SheetModal>
  );
}

const problemOf = (result: Exclude<PlanBudgetResult, "saved" | "offline">, adding: boolean) => {
  if (result === "leftPlan") {
    return PLANS_PHONE.leftPlan;
  }
  if (result === "conflict") {
    return EDITOR.conflict;
  }
  return adding ? EDITOR.addFailed : EDITOR.saveFailed;
};

function UseForm({
  used: { use, values: initial, fromPlan },
  budget,
  canSetBills,
  offline,
  saving,
  onSaving,
  onStep,
  onTop,
  onUsed,
  onClose,
}: Omit<PlanUseSheetProps, "used"> & {
  used: UsedChange;
  saving: boolean;
  onSaving: (saving: boolean) => void;
  onStep: (back: (() => void) | null) => void;
  onTop: () => void;
}) {
  const { page, customCategories, saved } = budget;
  const writes = usePlanBudgetWrites();
  const add = useKeepingLinkedLine(page, writes.add);
  const keepLinkedLine = useKeepLinkedLine(page, writes.add);
  const addKey = useAddKey(Crypto.randomUUID);
  const [error, setError] = useState<string | null>(null);

  const send = async (values: ValidEntryValues): Promise<PlanBudgetResult> => {
    const plan = fromPlan && { fromPlan };
    if (use.kind === "add") {
      const entry = { ...newEntryRequest(values), ...plan };
      return add(entry, addKey(entry));
    }
    const row = saved.get(use.entryId);
    if (!row) {
      return "failed";
    }
    const changes = changedEntryRequest(row, values);
    const repeating = lineNowRepeating({ ...row, isIncome: row.isIncome === true }, changes);
    const unkept = repeating && (await keepLinkedLine(repeating));
    return unkept ?? writes.update(use.entryId, { ...changes, ...plan });
  };
  const save = async (values: ValidEntryValues) => {
    onSaving(true);
    const result = await send(values);
    onSaving(false);
    if (result === "saved") {
      onUsed();
    } else if (result !== "offline") {
      setError(problemOf(result, use.kind === "add"));
      onTop();
    }
  };
  const categories = categoryChoices(page.rowsEveryMonth, customCategories);
  return (
    <BudgetEntryForm
      mode={use.kind}
      initial={initial}
      month={page.month}
      canSetBills={canSetBills}
      canSetDates
      categories={
        categories.includes(initial.category) ? categories : [...categories, initial.category]
      }
      saving={saving}
      error={error}
      offline={offline}
      checkAmount={budgetAmountProblem}
      onTry={() => setError(null)}
      onInvalid={onTop}
      onStep={onStep}
      onSave={(values) => void save(values)}
      onCancel={onClose}
      testID="plan-use-form"
    />
  );
}
