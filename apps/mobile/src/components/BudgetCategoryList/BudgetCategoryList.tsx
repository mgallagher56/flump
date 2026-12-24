import {
  CATEGORIES,
  categoryLabel,
  MORTGAGE_PAGE,
  openPage,
  otherCategoryNames,
  shareOfGoingOut,
} from "@flump/copy/budget";
import {
  budgetGroupKey,
  budgetRingSlices,
  goingOutShare,
  groupBudgetCategories,
} from "@flump/finance-engine/budget";
import type { BudgetGroupKey } from "@flump/finance-engine/budget";
import { Fragment, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import type { IconName } from "../../navigation/navItems";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { BudgetRing } from "../BudgetRing/BudgetRing";
import { BUDGET_SLICE_TONE } from "../BudgetRing/BudgetRing.styles";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { Icon } from "../Icon/Icon";
import { IconTile } from "../IconTile/IconTile";
import type { IconTileTone } from "../IconTile/IconTile.styles";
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

/** One row of "Where your money goes", from the engine's categories. */
interface CategoryRow {
  category: string;
  /** The monthly total. Not shown when `notSet`, nor with no entries. */
  total: number;
  count: number;
  notSet: boolean;
  entries: ReadonlyArray<CategoryEntry>;
}

export interface BudgetCategoryListProps {
  /** The engine's rows, in its order (`selectBudgetPageFromRows().categories`). */
  rows: ReadonlyArray<CategoryRow>;
  /** What every share is a share of, as the "Going out" card shows it; null while unknown. */
  goingOut: number | null;
  /** A quiet line under a row's name: the housing row names the tenure (web's `metaFor`). */
  metaFor?: (category: string) => string | undefined;
  /**
   * Makes a row a link in place of opening its entries: a mortgage holder's housing row opens
   * the Mortgage page (web's `hrefFor`).
   */
  linkFor?: (category: string) => (() => void) | undefined;
  /**
   * A quiet note under a row, outside its opened entries, so it is seen without opening the
   * category (web's `noticeFor`): an entry that matches an account.
   */
  noticeFor?: (category: string) => ReactNode;
  /** Before an opened category's entries: where the housing payment is kept (web's `HousingDetails`). */
  introFor?: (category: string) => ReactNode;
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
function rowFigure(row: Pick<CategoryRow, "count" | "notSet" | "total">): string | null {
  if (row.count === 0) {
    return null;
  }
  return row.notSet ? formatWholePounds(null) : formatWholePounds(row.total);
}

/** What one row shows, whether a category or the person's own categories together. */
interface RowView {
  id: string;
  label: string;
  meta: string | undefined;
  icon: IconName;
  tone: IconTileTone;
  figures: Pick<CategoryRow, "count" | "notSet" | "total">;
  /** "28%", or null for savings and while going out is unknown. */
  share: string | null;
  isOpen: boolean;
  /** Open, or its slice is chosen. */
  marked: boolean;
  onPress: () => void;
  isLink?: boolean;
}

/**
 * Where the money goes, as web's `BudgetCategoryList`: the ring, then the engine's categories in
 * its slice order, one figure a row, and the row opens its entries, one category at a time. The
 * list is the ring's only key: each row's stamp takes its slice's colour. The person's own
 * categories share one slice, Other, whose row opens to list them. Savings are not part of going
 * out, so they have no slice or share. Each row is one control (its name, tenure, figure and share
 * read as its name); each entry is one item. At large text the amount goes under the name, as an
 * account row's does, so neither squeezes the other.
 */
export function BudgetCategoryList({
  rows,
  goingOut,
  metaFor,
  linkFor,
  noticeFor,
  introFor,
  onEditBudget,
  testID = "budget-categories",
}: BudgetCategoryListProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  const [open, setOpen] = useState<string | null>(null);
  const [otherOpened, setOtherOpened] = useState(false);
  const [pressed, setPressed] = useState<BudgetGroupKey | null>(null);

  const { spending, savings } = groupBudgetCategories(rows);
  const slices = budgetRingSlices(spending, goingOut);
  const other = spending.find((group) => group.key === "other" && group.rows.length > 1);
  const inOther = (category: string | null) =>
    other?.rows.some((row) => row.category === category) ?? false;
  const otherOpen = other !== undefined && (otherOpened || inOther(open));
  const openKey = open && open !== savings?.category ? budgetGroupKey(open) : null;
  const chosen = pressed ?? openKey ?? (otherOpen ? "other" : null);

  const toggleRow = (category: string) => {
    setPressed(null);
    setOtherOpened(inOther(category));
    setOpen((was) => (was === category ? null : category));
  };
  const toggleOther = () => {
    setPressed(null);
    setOpen(null);
    setOtherOpened(!otherOpen);
  };
  const nameFor = (key: BudgetGroupKey): string => {
    const only = spending.find((group) => group.key === key)?.rows;
    return only?.length === 1 && only[0] ? categoryLabel(only[0].category) : CATEGORIES.other;
  };

  const renderHead = (view: RowView) => {
    const { figures } = view;
    const words = [
      view.label,
      view.meta,
      [rowFigure(figures), view.isLink && figures.count > 0 ? CATEGORIES.aMonth : null]
        .filter(Boolean)
        .join(" "),
      view.share ? shareOfGoingOut(view.share) : null,
    ]
      .filter(Boolean)
      .join(", ");
    const share = view.share ? (
      <Text textStyle="body.sm" color="secondary" tabular>
        {view.share}
      </Text>
    ) : null;
    const amount =
      figures.count > 0 ? (
        <View style={stacked ? null : styles.amount} testID={`${testID}-${view.id}-amount`}>
          <Money
            value={figures.notSet ? null : figures.total}
            size={figures.notSet ? "sm" : "row"}
            color={figures.notSet ? "secondary" : "primary"}
          />
        </View>
      ) : null;
    return (
      <Pressable
        accessibilityRole={view.isLink ? "link" : "button"}
        accessibilityLabel={view.isLink ? `${words}, ${openPage(MORTGAGE_PAGE)}` : words}
        accessibilityState={view.isLink ? undefined : { expanded: view.isOpen }}
        testID={`${testID}-${view.id}`}
        style={[
          styles.row,
          stacked ? styles.rowStacked : null,
          view.marked ? styles.openRow : null,
        ]}
        onPress={view.onPress}
      >
        {/* A fixed size at large text, as an account row's tile: the name needs the width more. */}
        <IconTile name={view.icon} tone={view.tone} size={32} growWithText={false} />
        <View style={styles.name} testID={`${testID}-${view.id}-words`}>
          <Text wholeWords>{view.label}</Text>
          {stacked ? amount : null}
          {stacked ? share : null}
          {view.meta ? (
            <Text textStyle="body.sm" color="secondary" wholeWords>
              {view.meta}
            </Text>
          ) : null}
        </View>
        {stacked ? null : share}
        {stacked ? null : amount}
        <View style={view.isLink ? null : view.isOpen ? styles.up : styles.down}>
          <Icon name="chevron-right" size="sm" color="secondary" />
        </View>
      </Pressable>
    );
  };

  const renderRow = (row: CategoryRow) => {
    const saved = row === savings;
    const key = budgetGroupKey(row.category);
    const link = linkFor?.(row.category);
    const isOpen = !link && open === row.category;
    const nested = inOther(row.category);
    return (
      <View
        key={row.category}
        style={[row === rows[0] && !nested ? null : styles.divided, nested ? styles.inOther : null]}
      >
        {renderHead({
          id: row.category,
          label: categoryLabel(row.category),
          meta: metaFor?.(row.category) ?? (saved ? CATEGORIES.savingsNote : undefined),
          icon: categoryIcon(row.category),
          tone: saved ? "sage" : BUDGET_SLICE_TONE[key],
          figures: row,
          share: saved || row.notSet ? null : (goingOutShare(row.total, goingOut)?.label ?? null),
          isOpen,
          marked: isOpen || (!saved && !nested && pressed === key),
          onPress: link ?? (() => toggleRow(row.category)),
          isLink: Boolean(link),
        })}
        {noticeFor?.(row.category)}
        {isOpen ? (
          <View style={styles.entries} testID={`${testID}-${row.category}-entries`}>
            {introFor?.(row.category)}
            {row.entries.map((entry) => (
              <EntryLine
                key={entry.id}
                entry={entry}
                share={
                  !saved && entry.figure.kind === "amount"
                    ? (goingOutShare(entry.figure.monthly, goingOut)?.label ?? null)
                    : null
                }
                stacked={stacked}
                styles={styles}
                testID={testID}
              />
            ))}
          </View>
        ) : null}
      </View>
    );
  };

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
            icon="pencil"
            variant="outline"
            size="sm"
            testID={`${testID}-edit`}
            onPress={onEditBudget}
          />
        ) : null}
      </View>
      <Card padding="none" grain="standard">
        {slices && goingOut !== null ? (
          <BudgetRing
            slices={slices}
            goingOut={goingOut}
            chosen={chosen}
            nameFor={nameFor}
            onChoose={(key) => setPressed((was) => (was === key ? null : key))}
          />
        ) : null}
        <View testID={`${testID}-rows`}>
          {spending.map((group) =>
            group === other ? (
              <View key="group-other" style={group === spending[0] ? null : styles.divided}>
                {renderHead({
                  id: "group-other",
                  label: CATEGORIES.other,
                  meta: otherCategoryNames(group.rows.map((row) => row.category)),
                  icon: "folder",
                  tone: BUDGET_SLICE_TONE.other,
                  figures: { count: group.rows.length, notSet: group.notSet, total: group.total },
                  share: group.notSet
                    ? null
                    : (goingOutShare(group.total, goingOut)?.label ?? null),
                  isOpen: otherOpen,
                  marked: otherOpen || pressed === "other",
                  onPress: toggleOther,
                })}
                {otherOpen
                  ? group.rows.map(renderRow)
                  : group.rows.map((row) => (
                      <Fragment key={row.category}>{noticeFor?.(row.category)}</Fragment>
                    ))}
              </View>
            ) : (
              group.rows.map(renderRow)
            ),
          )}
          {savings ? renderRow(savings) : null}
        </View>
      </Card>
    </View>
  );
}

function EntryLine({
  entry,
  share,
  stacked,
  styles,
  testID,
}: {
  entry: CategoryEntry;
  /** Its share of going out; null for savings and an unknown figure. */
  share: string | null;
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
  const shareText = share ? (
    <Text textStyle="body.sm" color="secondary" tabular>
      {share}
    </Text>
  ) : null;
  return (
    <View
      accessible
      // A source's "·" is sight only; a screen reader hears commas.
      accessibilityLabel={[
        entry.name,
        figure,
        share ? shareOfGoingOut(share) : null,
        entry.source?.replaceAll(" · ", ", "),
      ]
        .filter(Boolean)
        .join(", ")}
      style={styles.entry}
      testID={`${testID}-entry-${entry.id}`}
    >
      <View style={styles.name} testID={`${testID}-entry-${entry.id}-words`}>
        <Text wholeWords>{entry.name}</Text>
        {stacked ? amount : null}
        {stacked ? shareText : null}
        {entry.source ? (
          <Text textStyle="body.sm" color="secondary" tabular>
            {entry.source}
          </Text>
        ) : null}
      </View>
      {stacked ? null : shareText}
      {stacked ? null : amount}
    </View>
  );
}
