import { CATEGORIES, categoryLabel, MORTGAGE_PAGE, openPage } from "@flump/copy/budget";
import { useMemo, useState } from "react";
import { View } from "react-native";
import type { IconName } from "../../navigation/navItems";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { Icon } from "../Icon/Icon";
import { IconTile } from "../IconTile/IconTile";
import { formatWholePounds, Money } from "../Money/Money";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles } from "./BudgetCategoryList.styles";

/** How an opened category shows one entry, as the engine's `budgetCategoryEntries` says. */
type CategoryEntryFigure =
  | { kind: "notSet" }
  | { kind: "nameOnly" }
  | { kind: "amount"; monthly: number };

/** One entry under an opened category: its name, figure and source line. Read only, as web. */
interface CategoryEntry {
  id: string;
  name: string;
  figure: CategoryEntryFigure;
  /** Where a linked line's figure comes from, or why it has none (web's `linkedSourceText`). */
  source?: string;
}

/** One row of "Where your money goes", from the engine's ranked categories. */
interface CategoryRow {
  category: string;
  /** The monthly total. Not shown when `notSet`, nor with no entries. */
  total: number;
  count: number;
  notSet: boolean;
  entries: ReadonlyArray<CategoryEntry>;
}

export interface BudgetCategoryListProps {
  /** The engine's ranked rows (`selectBudgetPageFromRows().categories`), largest first. */
  rows: ReadonlyArray<CategoryRow>;
  /** A quiet line under a row's name: the housing row names the tenure (web's `metaFor`). */
  metaFor?: (category: string) => string | undefined;
  /**
   * Makes a row a link in place of opening its entries: a mortgage holder's housing row opens
   * web's mortgage page (web's `hrefFor`).
   */
  linkFor?: (category: string) => (() => void) | undefined;
  /** Opens the editor: "Edit budget" on the section's heading row, the page's one edit action. */
  onEditBudget?: () => void;
  /** Defaults to "budget-categories". */
  testID?: string;
}

/** Each category's stamp, as web's `categoryIcon`: custom categories share the folder. */
const CATEGORY_ICON = new Map<string, IconName>([
  ["housing", "house"],
  ["bills", "zap"],
  ["expenses", "credit-card"],
  ["savings", "piggy-bank"],
  ["income", "briefcase"],
  ["debt", "landmark"],
]);

export const categoryIcon = (category: string): IconName => CATEGORY_ICON.get(category) ?? "folder";

/** "£295", or "Not set" for a row with a linked line that is not set: never £0. */
function rowFigure(row: CategoryRow): string | null {
  if (row.count === 0) {
    return null;
  }
  return row.notSet ? formatWholePounds(null) : formatWholePounds(row.total);
}

/**
 * Where the money goes, as web's `BudgetCategoryList`: the engine's ranked categories, one figure
 * a row, and the row opens its entries, one category at a time. Each row is one control (its
 * name, tenure and figure read as its name); each entry is one item. Neutral ink throughout.
 * The approved ledger (A7, layout A): each row's stamp in the budget's ink, the name, and the
 * amount bold and tabular in its own right-aligned column, on the standard grain. At large text the
 * amount goes under the name, as an account row's does, so neither squeezes the other.
 */
export function BudgetCategoryList({
  rows,
  metaFor,
  linkFor,
  onEditBudget,
  testID = "budget-categories",
}: BudgetCategoryListProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <View style={styles.base} testID={testID}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" textStyle="heading.sm">
          {CATEGORIES.title}
        </Text>
        <Text textStyle="body.sm" color="secondary">
          {CATEGORIES.description}
        </Text>
        {onEditBudget ? (
          <Button
            label={CATEGORIES.editBudget}
            variant="outline"
            size="sm"
            testID={`${testID}-edit`}
            onPress={onEditBudget}
          />
        ) : null}
      </View>
      <Card padding="none" grain="standard">
        {rows.map((row, i) => {
          const label = categoryLabel(row.category);
          const meta = metaFor?.(row.category);
          const figure = rowFigure(row);
          const link = linkFor?.(row.category);
          const isOpen = !link && open === row.category;
          const words = [label, meta, figure].filter(Boolean).join(", ");
          const amount =
            row.count > 0 ? (
              <View
                style={stacked ? null : styles.amount}
                testID={`${testID}-${row.category}-amount`}
              >
                <Money
                  value={row.notSet ? null : row.total}
                  size={row.notSet ? "sm" : "row"}
                  color={row.notSet ? "secondary" : "primary"}
                />
              </View>
            ) : null;
          const identity = (
            <>
              {/* A fixed size at large text, as an account row's tile: the name needs the width more. */}
              <IconTile
                name={categoryIcon(row.category)}
                tone="rose"
                size={32}
                growWithText={false}
              />
              <View style={styles.name} testID={`${testID}-${row.category}-words`}>
                <Text wholeWords>{label}</Text>
                {stacked ? amount : null}
                {meta ? (
                  <Text textStyle="body.sm" color="secondary" wholeWords>
                    {meta}
                  </Text>
                ) : null}
              </View>
              {stacked ? null : amount}
              <View style={link ? null : isOpen ? styles.up : styles.down}>
                <Icon name="chevron-right" size="sm" color="secondary" />
              </View>
            </>
          );
          return (
            <View key={row.category} style={i > 0 ? styles.divided : null}>
              {link ? (
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={`${words}${row.count > 0 ? ` ${CATEGORIES.aMonth}` : ""}, ${openPage(MORTGAGE_PAGE)}`}
                  testID={`${testID}-${row.category}`}
                  style={[styles.row, stacked ? styles.rowStacked : null]}
                  onPress={link}
                >
                  {identity}
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={words}
                  accessibilityState={{ expanded: isOpen }}
                  testID={`${testID}-${row.category}`}
                  style={[
                    styles.row,
                    stacked ? styles.rowStacked : null,
                    isOpen ? styles.openRow : null,
                  ]}
                  onPress={() => setOpen((was) => (was === row.category ? null : row.category))}
                >
                  {identity}
                </Pressable>
              )}
              {isOpen ? (
                <View style={styles.entries} testID={`${testID}-${row.category}-entries`}>
                  {row.entries.map((entry) => (
                    <EntryLine
                      key={entry.id}
                      entry={entry}
                      stacked={stacked}
                      styles={styles}
                      testID={testID}
                    />
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}
      </Card>
    </View>
  );
}

function EntryLine({
  entry,
  stacked,
  styles,
  testID,
}: {
  entry: CategoryEntry;
  /** Large text: the figure goes under the name. */
  stacked: boolean;
  styles: ReturnType<typeof createStyles>;
  testID: string;
}) {
  const figure =
    entry.figure.kind === "amount"
      ? formatWholePounds(entry.figure.monthly)
      : entry.figure.kind === "notSet"
        ? formatWholePounds(null)
        : null;
  const amount =
    entry.figure.kind === "nameOnly" ? null : (
      <Money
        value={entry.figure.kind === "amount" ? entry.figure.monthly : null}
        size="sm"
        color={entry.figure.kind === "notSet" ? "secondary" : "primary"}
      />
    );
  return (
    <View
      accessible
      // A source's "·" is sight only; a screen reader hears commas.
      accessibilityLabel={[entry.name, figure, entry.source?.replaceAll(" · ", ", ")]
        .filter(Boolean)
        .join(", ")}
      style={styles.entry}
      testID={`${testID}-entry-${entry.id}`}
    >
      <View style={styles.name} testID={`${testID}-entry-${entry.id}-words`}>
        <Text wholeWords>{entry.name}</Text>
        {stacked ? amount : null}
        {entry.source ? (
          <Text textStyle="body.sm" color="secondary" tabular>
            {entry.source}
          </Text>
        ) : null}
      </View>
      {stacked ? null : amount}
    </View>
  );
}
