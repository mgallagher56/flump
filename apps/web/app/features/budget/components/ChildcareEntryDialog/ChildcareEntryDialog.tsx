import { EDITOR } from "@flump/copy/budget";
import { childcareBudgetNote } from "@flump/copy/childcare";
import { childcareBudgetPlan, getUkMonth } from "@flump/finance-engine/budget";
import type { ChildcareBudgetPlan } from "@flump/finance-engine/budget";
import { useRef, useState } from "react";
import type { FC } from "react";
import { CONFLICT_MESSAGE, isConflict } from "~/services/conflict";
import { getCategoryLabel } from "~/types/budget";
import type { BudgetEntry } from "~/types/budget";
import { BudgetEntryDialog } from "../BudgetEntryDialog/BudgetEntryDialog";
import type { EntryFormValues } from "../BudgetEntryDialog/BudgetEntryDialog";

export interface ChildcareEntryDialogProps {
  /** The calculator's cost a month, in whole pounds. */
  monthly: number;
  /** The saved rows, to fill a childcare line that has no amount yet and say what is there. */
  entries: ReadonlyArray<BudgetEntry>;
  /** Rejects when the entry was not saved. */
  onAdd: (
    entry: Omit<BudgetEntry, "id" | "userId" | "createdAt" | "updatedAt">,
    options: { idempotencyKey: string },
  ) => Promise<void>;
  /** Rejects when the change was not saved. */
  onUpdate: (id: string, update: Partial<BudgetEntry>) => Promise<void>;
  /** Saved, under this category. */
  onSaved: (category: string) => void;
  onClose: () => void;
}

/**
 * The childcare calculator's estimate as a budget entry, filled in for the person to check, change
 * and save. Nothing is saved until they do. Mount it only while open.
 */
export const ChildcareEntryDialog: FC<ChildcareEntryDialogProps> = ({
  monthly,
  entries,
  onAdd,
  onUpdate,
  onSaved,
  onClose,
}) => {
  const [month] = useState(() => getUkMonth(new Date()));
  // Read from the rows as they are now, so an amount saved elsewhere is seen and never replaced.
  // Held during a save, which changes the rows itself.
  const [heldPlan, setHeldPlan] = useState<ChildcareBudgetPlan<BudgetEntry> | null>(null);
  const plan = heldPlan ?? childcareBudgetPlan(entries, month);
  // The same entry tried again keeps its key, so one that landed but timed out is not added twice.
  const lastAdd = useRef<{ body: string; key: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { fill, entry, alreadyMonthly } = plan;
  const category = fill?.category ?? entry.category;

  const save = async (values: EntryFormValues) => {
    setHeldPlan(plan);
    setError(null);
    const typed = {
      name: values.name.trim(),
      amount: values.amount ?? 0,
      frequency: values.frequency,
      isEssential: values.isEssential,
      notes: values.notes.trim() || null,
    };
    try {
      if (fill) {
        await onUpdate(fill.id, typed);
      } else {
        const body = JSON.stringify(typed);
        if (lastAdd.current?.body !== body) {
          lastAdd.current = { body, key: crypto.randomUUID() };
        }
        await onAdd(
          {
            ...typed,
            category,
            isIncome: false,
            isPrimaryIncome: false,
            ownership: "sole",
            sharePercent: null,
            isDefault: false,
          },
          { idempotencyKey: lastAdd.current.key },
        );
      }
    } catch (saveError) {
      setHeldPlan(null);
      setError(
        isConflict(saveError) ? CONFLICT_MESSAGE : fill ? EDITOR.saveFailed : EDITOR.addFailed,
      );
      return;
    }
    onSaved(category);
  };

  return (
    <BudgetEntryDialog
      categoryLabel={getCategoryLabel(category)}
      error={error}
      initial={{
        name: fill?.name ?? entry.name,
        amount: monthly,
        frequency: "monthly",
        notes: fill?.notes ?? "",
        isEssential: fill?.isEssential ?? entry.isEssential,
        contractEndDate: "",
      }}
      isIncome={false}
      mode={fill ? "edit" : "add"}
      note={childcareBudgetNote(alreadyMonthly)}
      saving={heldPlan !== null}
      showContractDate={false}
      onClose={onClose}
      onSave={(values) => void save(values)}
    />
  );
};
