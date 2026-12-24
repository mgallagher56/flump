import type { CreateBudgetEntryRequest } from "@flump/api-contract";
import { EDITOR } from "@flump/copy/budget";
import { PLAN_USE } from "@flump/copy/planAChange";
import { budgetAmountInMonth, budgetAmountUpdate, getUkMonth } from "@flump/finance-engine/budget";
import type { BudgetDatesValues } from "@flump/finance-engine/budget";
import { planChangeUse } from "@flump/finance-engine/plans";
import { Dialog } from "@repo/ui";
import { useRef, useState } from "react";
import type { FC } from "react";
import { BudgetEntryDialog } from "~/features/budget/components/BudgetEntryDialog/BudgetEntryDialog";
import type { EntryFormValues } from "~/features/budget/components/BudgetEntryDialog/BudgetEntryDialog";
import { EntryDates } from "~/features/budget/components/EntryDates/EntryDates";
import type { EntryWhen } from "~/features/budget/components/EntryDates/EntryDates";
import { BackendError } from "~/services/backend-error";
import { CONFLICT_MESSAGE, isConflict } from "~/services/conflict";
import { getCategoryLabel } from "~/types/budget";
import type { BudgetEntry } from "~/types/budget";
import type { PlanUseRequest } from "../../plans";

export type FromPlan = Pick<CreateBudgetEntryRequest, "fromPlan">;

export interface PlanUseDialogProps {
  request: PlanUseRequest;
  entries: ReadonlyArray<BudgetEntry>;
  canSetDates: boolean;
  canSetBills: boolean;
  onAdd: (
    entry: Omit<BudgetEntry, "id" | "userId" | "createdAt" | "updatedAt"> & FromPlan,
    options: { idempotencyKey: string },
  ) => Promise<void>;
  onUpdate: (id: string, update: Partial<BudgetEntry> & FromPlan) => Promise<void>;
  onSaved: (category: string, words: string) => void;
  onClose: () => void;
}

const ALREADY_LEFT = 409;

function openingLine(
  change: PlanUseRequest["change"],
  entries: ReadonlyArray<BudgetEntry>,
  canSetBills: boolean,
):
  | {
      entry: BudgetEntry | null;
      line: Omit<BudgetEntry, "id" | "userId" | "createdAt" | "updatedAt">;
    }
  | string {
  if (change === null) {
    return PLAN_USE.alreadyUsed;
  }
  const use = planChangeUse(change, entries, canSetBills);
  switch (use.kind) {
    case "add": {
      const { oneOff, ...line } = use.line;
      return {
        entry: null,
        line: {
          ...line,
          ...(oneOff && { oneOff }),
          amountChanges: [],
          notes: null,
          isPrimaryIncome: false,
          ownership: "sole",
          sharePercent: null,
          isDefault: false,
        },
      };
    }
    case "edit": {
      const entry = entries.find(({ id }) => id === use.entryId);
      return entry ? { entry, line: { ...entry, ...use.values } } : PLAN_USE.gone;
    }
    case "remove":
      return PLAN_USE.remove;
    case "gone":
      return PLAN_USE.gone;
    case "elsewhere":
      return PLAN_USE.elsewhere[use.link];
  }
}

export const PlanUseDialog: FC<PlanUseDialogProps> = ({
  request,
  entries,
  canSetDates,
  canSetBills,
  onAdd,
  onUpdate,
  onSaved,
  onClose,
}) => {
  const [month] = useState(() => getUkMonth(new Date()));
  const [opening] = useState(() => openingLine(request.change, entries, canSetBills));
  const [when, setWhen] = useState<BudgetDatesValues & Pick<EntryWhen, "dueMonths" | "oneOff">>(
    () => {
      const line = typeof opening === "string" ? null : opening.line;
      return {
        startMonth: line?.startMonth ?? null,
        endMonth: line?.endMonth ?? null,
        amountChanges: line?.amountChanges ?? [],
        ...(line?.dueMonths && { dueMonths: line.dueMonths }),
        ...(line?.oneOff && { oneOff: line.oneOff }),
      };
    },
  );
  const [ownAmount, setOwnAmount] = useState(typeof opening === "string" ? 0 : opening.line.amount);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastAdd = useRef<{ body: string; key: string } | null>(null);

  if (typeof opening === "string") {
    return (
      <Dialog
        open
        description={opening}
        id="plan-use-dialog"
        size="sm"
        title={PLAN_USE.use}
        onOpenChange={(open) => {
          if (!open) {
            onClose();
          }
        }}
      >
        {null}
      </Dialog>
    );
  }

  const { entry, line } = opening;
  const save = async (values: EntryFormValues) => {
    setSaving(true);
    setError(null);
    const typed = {
      name: values.name.trim(),
      frequency: values.frequency,
      isEssential: values.isEssential,
      notes: values.notes.trim() || null,
      amount: ownAmount,
      ...when,
      ...(when.dueMonths && values.frequency !== "annual" && { dueMonths: [] }),
      ...budgetAmountUpdate(when, month, values.amount ?? 0),
      fromPlan: { planId: request.planId, changeId: request.changeId },
    };
    try {
      if (entry) {
        await onUpdate(entry.id, typed);
      } else {
        const body = JSON.stringify(typed);
        if (lastAdd.current?.body !== body) {
          lastAdd.current = { body, key: crypto.randomUUID() };
        }
        await onAdd({ ...line, ...typed }, { idempotencyKey: lastAdd.current.key });
      }
    } catch (saveError) {
      setSaving(false);
      setError(
        isConflict(saveError)
          ? CONFLICT_MESSAGE
          : saveError instanceof BackendError && saveError.status === ALREADY_LEFT
            ? PLAN_USE.alreadyUsed
            : entry
              ? EDITOR.saveFailed
              : EDITOR.addFailed,
      );
      return;
    }
    onSaved(line.category, PLAN_USE.used);
  };

  return (
    <BudgetEntryDialog
      asksFrequency={!when.oneOff}
      categoryLabel={getCategoryLabel(line.category)}
      error={error}
      initial={{
        name: line.name,
        amount: budgetAmountInMonth(
          { amount: line.amount, amountChanges: when.amountChanges },
          month,
        ),
        frequency: line.frequency,
        notes: line.notes ?? "",
        isEssential: line.isEssential,
        contractEndDate: "",
      }}
      isIncome={line.isIncome}
      mode={entry ? "edit" : "add"}
      saving={saving}
      showContractDate={false}
      onClose={onClose}
      onSave={(values) => void save(values)}
    >
      {(values, edit) => (
        <EntryDates
          canSetBills={canSetBills}
          canSetDates={canSetDates}
          entry={{
            ...when,
            name: values.name,
            amount: values.amount,
            frequency: values.frequency,
            isIncome: line.isIncome,
            ownership: line.ownership,
            sharePercent: line.sharePercent,
          }}
          idPrefix="plan-use"
          month={month}
          onSave={async ({ amount, frequency: _frequency, ...next }: EntryWhen) => {
            const typed = {
              amount: ownAmount,
              ...when,
              ...(values.amount !== null && budgetAmountUpdate(when, month, values.amount)),
              ...next,
              ...(amount !== undefined && { amount }),
            };
            setWhen((was) => ({ ...was, amountChanges: typed.amountChanges, ...next }));
            setOwnAmount(typed.amount);
            if (values.amount !== null || next.amountChanges || amount !== undefined) {
              edit({ amount: budgetAmountInMonth(typed, month) });
            }
            return true;
          }}
        />
      )}
    </BudgetEntryDialog>
  );
};
