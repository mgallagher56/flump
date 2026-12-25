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
import { useMemo, useState } from "react";
import { AccessibilityInfo, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { CollapsibleSection } from "../CollapsibleSection/CollapsibleSection";
import { FormField } from "../FormField/FormField";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { TickBox } from "../TickBox/TickBox";
import { createStyles } from "./BudgetPickList.styles";

export interface BudgetPickListProps {
  entries: ReadonlyArray<CommonEntryKey>;
  picks: BudgetPicks;
  onPicksChange: (picks: BudgetPicks) => void;
  ukRules: boolean;
  disabled?: boolean;
  testID?: string;
}

export function BudgetPickList({
  entries,
  picks,
  onPicksChange,
  ukRules,
  disabled = false,
  testID = "budget-picks",
}: BudgetPickListProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [pressed, setPressed] = useState<Partial<Record<BudgetPickGroupKey, boolean>>>({});
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");
  const [said, setSaid] = useState<string | null>(null);
  const setOpen = (key: BudgetPickGroupKey, open: boolean) =>
    setPressed((prev) => ({ ...prev, [key]: open }));

  const choose = (next: BudgetPicks) => {
    setSaid(null);
    onPicksChange(next);
  };

  const addOwn = () => {
    if (disabled || !typed.trim()) {
      return;
    }
    const {
      picks: next,
      group,
      label,
      inBudget,
    } = withOwnBudgetPick(picks, entries, ukRules, typed);
    const words = inBudget ? BUDGET_PICKS.ownInBudget(label) : BUDGET_PICKS.ownTicked(label);
    onPicksChange(next);
    if (!inBudget) {
      setOpen(group, true);
    }
    setSaid(words);
    AccessibilityInfo.announceForAccessibility(words);
    setTyped("");
  };

  const renderGroup = (group: BudgetPickGroup) => {
    const { key, items } = group;
    const title = BUDGET_PICKS.groups[key];
    const open = pressed[key] ?? (key === "home" || key === "own");
    const { ticked, open: left } = budgetPickGroupTicks(group, picks.ticked);
    const count = ticked > 0 ? BUDGET_PICKS.ticked(ticked) : undefined;
    const action = left > 0 ? BUDGET_PICKS.selectAll : BUDGET_PICKS.clearAll;
    return (
      <Card key={key}>
        <CollapsibleSection
          title={title}
          titleAddon={
            count ? (
              <Text textStyle="body.sm" color="secondary" tabular>
                {count}
              </Text>
            ) : undefined
          }
          summary={budgetPickNames(group)}
          open={open}
          ruled={false}
          onOpenChange={(next) => setOpen(key, next)}
          testID={`${testID}-${key}`}
        >
          {ticked + left > 0 ? (
            <Button
              label={action}
              accessibilityLabel={BUDGET_PICKS.allIn(action, title)}
              variant="link"
              disabled={disabled}
              onPress={() => choose(withBudgetPickGroup(picks, group, left > 0))}
              style={styles.all}
              testID={`${testID}-${key}-all`}
            />
          ) : null}
          <View>
            {items.map(({ label, inBudget }) => (
              <TickBox
                key={label}
                label={label}
                hint={inBudget ? BUDGET_PICKS.inBudget : undefined}
                checked={inBudget || picks.ticked.has(label)}
                disabled={disabled || inBudget}
                onChange={(next) =>
                  choose({
                    ...picks,
                    ticked: withBudgetPicks(picks.ticked, [label], next),
                  })
                }
              />
            ))}
          </View>
        </CollapsibleSection>
      </Card>
    );
  };

  return (
    <View style={styles.root} testID={testID}>
      {budgetPickGroups(entries, ukRules, picks.own).map(renderGroup)}
      {typing ? (
        <FormField label={BUDGET_PICKS.ownLabel}>
          <TextField
            accessibilityLabel={BUDGET_PICKS.ownLabel}
            editable={!disabled}
            maxLength={MAX_BUDGET_NAME_LENGTH}
            value={typed}
            onChangeText={(next) => {
              setTyped(next);
              setSaid(null);
            }}
            onSubmitEditing={addOwn}
            testID={`${testID}-own-name`}
          />
        </FormField>
      ) : null}
      {said ? <Text color="secondary">{said}</Text> : null}
      <Button
        label={typing ? BUDGET_PICKS.ownAdd : BUDGET_PICKS.own}
        variant="outline"
        disabled={disabled || (typing && !typed.trim())}
        onPress={typing ? addOwn : () => setTyping(true)}
        testID={`${testID}-own-add`}
      />
    </View>
  );
}
