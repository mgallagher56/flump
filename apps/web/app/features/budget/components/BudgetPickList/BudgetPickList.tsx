import { BUDGET_PICKS } from "@flump/copy/budget";
import {
  budgetPickGroups,
  budgetPickGroupTicks,
  budgetPickNames,
  withBudgetPickGroup,
  withBudgetPicks,
  withOwnBudgetPick,
} from "@flump/finance-engine/budget";
import type {
  BudgetPickGroup,
  BudgetPickGroupKey,
  BudgetPicks,
  CommonEntryKey,
} from "@flump/finance-engine/budget";
import { MAX_BUDGET_NAME_LENGTH } from "@flump/finance-engine/budget-dates";
import { Button, Checkbox, CollapsibleSection, FormField, TextInput } from "@repo/ui";
import { useCallback, useRef, useState } from "react";
import type { FC } from "react";
import useIsMobile from "~/hooks/useIsMobile";
import { choiceCard, choiceText } from "../BudgetSetupWizard/BudgetSetupWizard.styles";
import { pickColumn, pickColumns, pickCount, pickItems, pickOwn } from "./BudgetPickList.styles";

export interface BudgetPickListProps {
  entries: ReadonlyArray<CommonEntryKey>;
  picks: BudgetPicks;
  onPicksChange: (picks: BudgetPicks) => void;
  ukRules: boolean;
  disabled: boolean;
}

const COLUMNS: ReadonlyArray<ReadonlySet<BudgetPickGroupKey>> = [
  new Set(["home", "bills"]),
  new Set(["everyday", "travel"]),
  new Set(["occasional", "children", "pets", "own"]),
];
const NOT_FOR_EVERYONE: ReadonlySet<BudgetPickGroupKey> = new Set(["children", "pets"]);

export const BudgetPickList: FC<BudgetPickListProps> = ({
  entries,
  picks,
  onPicksChange,
  ukRules,
  disabled,
}) => {
  const isMobile = useIsMobile();
  const [pressed, setPressed] = useState<Partial<Record<BudgetPickGroupKey, boolean>>>({});
  const typed = picks.typing ?? "";
  const [typing, setTyping] = useState(typed !== "");
  const [said, setSaid] = useState("");
  const groups = budgetPickGroups(entries, ukRules, picks.own);
  const field = useRef<HTMLInputElement | null>(null);
  const askedFor = useRef(false);
  const showField = useCallback((node: HTMLInputElement | null) => {
    field.current = node;
    if (askedFor.current) {
      node?.focus();
    }
  }, []);
  const choose = (next: BudgetPicks) => {
    setSaid("");
    onPicksChange(next);
  };

  const startsOpen = (key: BudgetPickGroupKey) =>
    key === "own" || (isMobile ? key === "home" : !NOT_FOR_EVERYONE.has(key));
  const setOpen = (key: BudgetPickGroupKey, open: boolean) =>
    setPressed((prev) => ({ ...prev, [key]: open }));

  const addOwn = () => {
    field.current?.focus();
    if (disabled || !typed.trim()) {
      return;
    }
    const {
      picks: next,
      group,
      label,
      inBudget,
    } = withOwnBudgetPick(picks, entries, ukRules, typed);
    onPicksChange({ ...next, typing: "" });
    if (!inBudget) {
      setOpen(group, true);
    }
    setSaid(inBudget ? BUDGET_PICKS.ownInBudget(label) : BUDGET_PICKS.ownTicked(label));
  };

  const renderGroup = (group: BudgetPickGroup) => {
    const { key, items } = group;
    const title = BUDGET_PICKS.groups[key];
    const open = pressed[key] ?? startsOpen(key);
    const { ticked, open: left } = budgetPickGroupTicks(group, picks.ticked);
    const count = ticked > 0 ? BUDGET_PICKS.ticked(ticked) : undefined;
    const action = left > 0 ? BUDGET_PICKS.selectAll : BUDGET_PICKS.clearAll;
    return (
      <CollapsibleSection
        key={key}
        action={count ? <span className={pickCount()}>{count}</span> : undefined}
        as="h3"
        className={choiceCard()}
        id={`budget-picks-${key}`}
        open={open}
        ruled={false}
        summary={budgetPickNames(group)}
        title={title}
        onOpenChange={(next) => setOpen(key, next)}
      >
        {ticked + left > 0 ? (
          <div>
            <Button
              aria-label={BUDGET_PICKS.allIn(action, title)}
              disabled={disabled}
              type="button"
              variant="link"
              onClick={() => choose(withBudgetPickGroup(picks, group, left > 0))}
            >
              {action}
            </Button>
          </div>
        ) : null}
        <div className={pickItems()}>
          {items.map(({ label, inBudget }) => (
            <Checkbox
              key={label}
              checked={inBudget || picks.ticked.has(label)}
              disabled={disabled || inBudget}
              hint={inBudget ? BUDGET_PICKS.inBudget : undefined}
              label={label}
              onChange={(e) =>
                choose({
                  ...picks,
                  ticked: withBudgetPicks(picks.ticked, [label], e.target.checked),
                })
              }
            />
          ))}
        </div>
      </CollapsibleSection>
    );
  };

  return (
    <>
      <div className={pickColumns()}>
        {COLUMNS.map((column) => (
          <div key={[...column].join()} className={pickColumn()}>
            {groups.filter(({ key }) => column.has(key)).map(renderGroup)}
          </div>
        ))}
      </div>
      <div className={pickColumn()}>
        {typing ? (
          <div className={pickOwn()}>
            <FormField label={BUDGET_PICKS.ownLabel}>
              {({ id }) => (
                <TextInput
                  ref={showField}
                  id={id}
                  maxLength={MAX_BUDGET_NAME_LENGTH}
                  readOnly={disabled}
                  value={typed}
                  onChange={(e) => choose({ ...picks, typing: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      addOwn();
                    }
                  }}
                />
              )}
            </FormField>
            <Button disabled={disabled} type="button" variant="outline" onClick={addOwn}>
              {BUDGET_PICKS.ownAdd}
            </Button>
          </div>
        ) : (
          <div>
            <Button
              disabled={disabled}
              type="button"
              variant="outline"
              onClick={() => {
                askedFor.current = true;
                setTyping(true);
              }}
            >
              {BUDGET_PICKS.own}
            </Button>
          </div>
        )}
        <output className={choiceText()}>{said}</output>
      </div>
    </>
  );
};
