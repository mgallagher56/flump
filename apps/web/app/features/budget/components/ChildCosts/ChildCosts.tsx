import { CHILD_COSTS } from "@flump/copy/budget";
import { missingChildCostItems } from "@flump/finance-engine/budget";
import type { CommonEntryKey, WizardCommonEntryTemplate } from "@flump/finance-engine/budget";
import { Plus } from "@flump/icons/web";
import { Button, CollapsibleDrawer, Icon } from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import type { FC } from "react";
import { childCosts, childCostsFailed, childCostsItems, childCostsText } from "./ChildCosts.styles";

export interface ChildCostsProps {
  /** Every saved entry, so a cost already in the budget, in any category, is not offered. */
  entries: ReadonlyArray<CommonEntryKey>;
  /** Saves one entry. Rejects on failure (the page shows its alert too). */
  onAdd: (entry: WizardCommonEntryTemplate) => Promise<void>;
}

/**
 * "Costs for children", closed until opened: each cost the budget does not have, added one at a
 * time. Shown to everyone, so Flump never asks who has children.
 */
export const ChildCosts: FC<ChildCostsProps> = ({ entries, onAdd }) => {
  const [adding, setAdding] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const addedLine = useRef<HTMLParagraphElement>(null);
  const items = useRef<HTMLUListElement>(null);
  const missing = missingChildCostItems(entries);

  // The button pressed goes once its entry is saved, so focus moves to the line that says so: a
  // screen reader hears it, and Tab goes on to the costs still offered. Someone who has moved on to
  // another field while it saved is left there.
  useEffect(() => {
    const at = document.activeElement;
    if (added && (at === null || at === document.body || items.current?.contains(at))) {
      addedLine.current?.focus({ preventScroll: true });
    }
  }, [added]);

  const add = async (item: (typeof missing)[number]) => {
    if (adding) {
      return;
    }
    setAdding(item.label);
    setAdded(null);
    setFailed(false);
    try {
      await onAdd(item.entry);
      setAdded(item.label);
    } catch {
      setFailed(true);
    } finally {
      setAdding(null);
    }
  };

  return (
    <CollapsibleDrawer title={CHILD_COSTS.title} variant="quiet">
      <div className={childCosts()}>
        <p className={childCostsText()}>
          {missing.length > 0 ? CHILD_COSTS.hint : CHILD_COSTS.allPresent}
        </p>
        {added ? (
          <p className={childCostsText()} ref={addedLine} tabIndex={-1}>
            {CHILD_COSTS.added(added)}
          </p>
        ) : null}
        {/* Seen here, where the button was pressed. The page's own alert is what is read out, so
            this line is not a second one. */}
        {failed ? <p className={childCostsFailed()}>{CHILD_COSTS.addFailed}</p> : null}
        {missing.length > 0 ? (
          <ul className={childCostsItems()} ref={items}>
            {missing.map((item) => (
              <li key={item.label}>
                <Button
                  disabled={adding !== null && adding !== item.label}
                  pending={adding === item.label}
                  size="sm"
                  type="button"
                  variant="outline"
                  onClick={() => void add(item)}
                >
                  <Icon icon={Plus} size="sm" stamp="small" />
                  {CHILD_COSTS.add(item.label)}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </CollapsibleDrawer>
  );
};
