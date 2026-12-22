import { EDITOR } from "@flump/copy/budget";
import { childcareBudgetNote } from "@flump/copy/childcare";
import { childcareBudgetPlan } from "@flump/finance-engine/budget";
import { useState } from "react";
import type { FC } from "react";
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
  onAdd: (entry: Omit<BudgetEntry, "id" | "userId" | "createdAt" | "updatedAt">) => Promise<void>;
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
  // Fixed as it opens: a save reloads the rows while the form is still up.
  const [plan] = useState(() => childcareBudgetPlan(entries));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { fill, entry, alreadyMonthly } = plan;
  const category = fill?.category ?? entry.category;

  const save = async (values: EntryFormValues) => {
    setSaving(true);
    setError(null);
    const typed = {
      name: values.name.trim(),
      amount: values.amount ?? 0,
      frequency: values.frequency,
      isEssential: values.isEssential,
      notes: values.notes.trim() || null,
    };
    try {
      await (fill
        ? onUpdate(fill.id, typed)
        : onAdd({
            ...typed,
            category,
            isIncome: false,
            isPrimaryIncome: false,
            ownership: "sole",
            sharePercent: null,
            isDefault: false,
          }));
    } catch {
      setSaving(false);
      setError(fill ? EDITOR.saveFailed : EDITOR.addFailed);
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
      saving={saving}
      showContractDate={false}
      onClose={onClose}
      onSave={(values) => void save(values)}
    />
  );
};
