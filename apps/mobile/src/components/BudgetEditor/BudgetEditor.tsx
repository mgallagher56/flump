import { addToLabel, categoryLabel, EDITOR, perFrequency } from "@flump/copy/budget";
import { ADD_CATEGORY, removeCategory } from "@flump/copy/budgetEdit";
import { useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { ChildCosts } from "../ChildCosts/ChildCosts";
import type { ChildCostsProps } from "../ChildCosts/ChildCosts";
import { Icon } from "../Icon/Icon";
import { formatPounds, Money } from "../Money/Money";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles } from "./BudgetEditor.styles";

/** One entry in the editor, as saved: its amount at the frequency it was typed. */
interface EditorRow {
  id: string;
  name: string;
  /** Pounds, or null for a linked line that is not set: never £0. */
  amount: number | null;
  frequency: string;
  oneOff?: boolean;
  /** Where a linked line's figure comes from (web's source line), or that the entry is joint. */
  note?: string;
  /** A saved figure or an account's amount this entry could read, offered under it. */
  offer?: EditorRowOffer;
}

export interface EditorRowOffer {
  label: string;
  /** The button's full name, with the entry it acts on. */
  name: string;
  onUse: () => Promise<void>;
}

export interface EditorSectionView {
  category: string;
  rows: ReadonlyArray<EditorRow>;
  /** Removes the person's own category. Given only while it has no entries. */
  onRemove?: () => Promise<void>;
}

export interface BudgetEditorProps {
  /** Money in first, then the categories in the read view's order (`editorSections`). */
  sections: ReadonlyArray<EditorSectionView>;
  onEdit: (id: string) => void;
  onAdd: (category: string) => void;
  onAddCategory: () => void;
  onFinish: () => void;
  /** Web's "Costs for children" at the foot, so a budget made before the set-up had them has them. */
  childCosts: Pick<ChildCostsProps, "entries" | "onAdd" | "makeKey">;
  /** Defaults to "budget-editor". */
  testID?: string;
}

/** Web's section label: income shows as "Money in". */
const sectionLabel = (category: string) =>
  category === "income" ? EDITOR.moneyIn : categoryLabel(category);

const hasPence = (value: number) => Math.round(value * 100) % 100 !== 0;

/**
 * The phone's budget editor, as web's `BudgetEditor` in the order it lists: Money in, then each
 * category with its entries and its "Add to" button, then "Add category" and "Finish editing" at the
 * foot. Each entry is one control that opens its own form. An empty category of the person's own can
 * be removed.
 */
export function BudgetEditor({
  sections,
  onEdit,
  onAdd,
  onAddCategory,
  onFinish,
  childCosts,
  testID = "budget-editor",
}: BudgetEditorProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  // Finishing while a child cost is on its way would hide a failed one.
  const [addingChild, setAddingChild] = useState(false);
  // One quick change at a time: an offer taken or a category removed.
  const [working, setWorking] = useState<string | null>(null);
  const inFlight = useRef(false);
  const run = async (key: string, work: () => Promise<void>) => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setWorking(key);
    try {
      await work();
    } finally {
      inFlight.current = false;
      setWorking(null);
    }
  };
  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.sm">
        {EDITOR.heading}
      </Text>
      {sections.map((section) => {
        const label = sectionLabel(section.category);
        const { onRemove } = section;
        return (
          <View
            key={section.category}
            style={styles.section}
            testID={`${testID}-${section.category}`}
          >
            <Text accessibilityRole="header" textStyle="label.md">
              {label}
            </Text>
            {section.rows.length > 0 ? (
              <Card padding="none">
                {section.rows.map((row, i) => {
                  const fractionDigits: 0 | 2 = row.amount !== null && hasPence(row.amount) ? 2 : 0;
                  const figure =
                    row.amount === null
                      ? formatPounds(null)
                      : `${formatPounds(row.amount, fractionDigits)} ${perFrequency(row.frequency, row.oneOff)}`;
                  // A note's "·" is sight only; a screen reader hears commas.
                  const words = [row.name, figure, row.note?.replaceAll(" · ", ", ")]
                    .filter(Boolean)
                    .join(", ");
                  // Beside the name, or under it at large text, so neither squeezes the other.
                  const amount = (
                    <View
                      style={stacked ? null : styles.figure}
                      testID={`${testID}-row-${row.id}-amount`}
                    >
                      <Money
                        value={row.amount}
                        fractionDigits={fractionDigits}
                        size="sm"
                        color={row.amount === null ? "secondary" : "primary"}
                      />
                      {row.amount === null ? null : (
                        <Text textStyle="body.sm" color="secondary">
                          {perFrequency(row.frequency, row.oneOff)}
                        </Text>
                      )}
                    </View>
                  );
                  const { offer } = row;
                  return (
                    <View key={row.id} style={i > 0 ? styles.divided : null}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={words}
                        testID={`${testID}-row-${row.id}`}
                        style={[styles.row, stacked ? styles.rowStacked : null]}
                        onPress={() => onEdit(row.id)}
                      >
                        <View style={styles.name} testID={`${testID}-row-${row.id}-words`}>
                          <Text wholeWords>{row.name}</Text>
                          {stacked ? amount : null}
                          {row.note ? (
                            <Text textStyle="body.sm" color="secondary" tabular>
                              {row.note}
                            </Text>
                          ) : null}
                        </View>
                        {stacked ? null : amount}
                        <Icon name="chevron-right" size="sm" />
                      </Pressable>
                      {offer ? (
                        <Button
                          label={offer.label}
                          accessibilityLabel={offer.name}
                          variant="outline"
                          size="sm"
                          pending={working === row.id}
                          disabled={working !== null && working !== row.id}
                          style={styles.offer}
                          testID={`${testID}-row-${row.id}-offer`}
                          onPress={() => void run(row.id, offer.onUse)}
                        />
                      ) : null}
                    </View>
                  );
                })}
              </Card>
            ) : (
              <Text color="secondary">{EDITOR.noEntries}</Text>
            )}
            <Button
              label={addToLabel(section.category)}
              icon="plus"
              variant="ghost"
              flush="wide"
              size="sm"
              testID={`${testID}-add-${section.category}`}
              onPress={() => onAdd(section.category)}
            />
            {onRemove ? (
              <Button
                label={removeCategory(section.category)}
                variant="ghost"
                flush="wide"
                size="sm"
                pending={working === section.category}
                disabled={working !== null && working !== section.category}
                testID={`${testID}-remove-${section.category}`}
                onPress={() => void run(section.category, onRemove)}
              />
            ) : null}
          </View>
        );
      })}
      <Button
        label={ADD_CATEGORY.add}
        variant="outline"
        size="sm"
        testID={`${testID}-add-category`}
        onPress={onAddCategory}
      />
      <ChildCosts
        {...childCosts}
        onSavingChange={setAddingChild}
        testID={`${testID}-child-costs`}
      />
      <Button
        label={EDITOR.finish}
        disabled={addingChild || working !== null}
        testID={`${testID}-finish`}
        onPress={onFinish}
      />
    </View>
  );
}
