import { CATEGORIES, openPage } from "@flump/copy/budget";
import { isSavingsCategory, rankBudgetCategories } from "@flump/finance-engine";
import type { BudgetCategoryRank } from "@flump/finance-engine";
import { ChartPie, Pencil, Plus } from "@flump/icons/web";
import {
  Button,
  Card,
  DisclosurePanel,
  Icon,
  IconTile,
  Money,
  PageSection,
  VisuallyHidden,
} from "@repo/ui";
import type { PageAction } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import { ArrowRight, ChevronDown } from "lucide-react";
import { useMemo } from "react";
import type { FC, ReactNode } from "react";
import { Link } from "react-router";
import type { BudgetEntry } from "~/types/budget";
import { CATEGORY_LABELS } from "~/types/budget";
import { categoryIcon } from "../../categoryIcons";
import { GoingOutShareLabel } from "../GoingOutShareLabel/GoingOutShareLabel";
import {
  categoryList,
  chevron,
  entriesPanel,
  listFoot,
  openRow,
  rowAmount,
  rowEnd,
} from "./BudgetCategoryList.styles";

/** A safe id fragment from a category name (custom names may hold spaces or symbols). */
function categorySlug(category: string): string {
  return (
    category
      .toLowerCase()
      .replaceAll(/[^a-z0-9]+/g, "-")
      .replaceAll(/^-|-$/g, "") || "category"
  );
}

export interface BudgetCategoryListProps {
  /** Every category to list, in their natural order (ties keep it). */
  categories: Array<string>;
  entries: Array<BudgetEntry>;
  /**
   * What every share on the list is a share of: going out as the "Going out" card shows it
   * (`budgetGoingOutTotal` over the page's budget figure), or null while it is unknown.
   */
  goingOut: number | null;
  /** The category whose entries are open, if any. One at a time. */
  openCategory: string | null;
  onToggleCategory: (category: string) => void;
  /** Renders the open category's entries (the entry table) under its row. */
  renderEntries: (category: string) => ReactNode;
  /** Shows an "Add category" button at the foot. Left out while categories are edited elsewhere. */
  onAddCategory?: () => void;
  /**
   * A quiet line under a row's name, e.g. the housing row names how you pay for housing. The
   * row's amount is still the one figure (housing cost shows once, here).
   */
  metaFor?: (category: string) => string | undefined;
  /**
   * Makes a row a link to another page in place of opening its entries, e.g. a mortgage
   * holder's housing row opens the mortgage page. `page` names the destination, spoken after the
   * row's amount ("£1,250 a month, open the mortgage page").
   */
  hrefFor?: (category: string) => { to: string; page: string } | undefined;
  /**
   * A quiet note shown under a row, outside its opened entries, so it is seen without opening
   * the category (e.g. an entry that may already be counted with your debts).
   */
  noticeFor?: (category: string) => ReactNode;
  /**
   * Opens the in-place budget editor. Shown as "Edit budget" on this section's heading row, the
   * page's one edit action (owner item 30).
   */
  onEditBudget?: () => void;
  /** The page's main action, before "Edit budget" from md (button placement option B). */
  pageActions?: ReadonlyArray<PageAction>;
}

/** The heading of the savings line under the spending, as the "Saved" card beside going out. */
const SAVINGS_GROUP_LABEL = "Saved";

export interface CategoryRow extends BudgetCategoryRank {
  label: string;
}

/**
 * A savings row with something in it. An empty savings category stays with the other empty ones
 * at the foot, so no "Saved" line shows with nothing in it.
 */
const isSavedRow = (row: CategoryRow): boolean => isSavingsCategory(row.category) && row.count > 0;

export { INCOME_CATEGORY } from "@flump/finance-engine";

/**
 * Where the money goes, ranked by the engine (`rankBudgetCategories`), each row with its label.
 * The editor keeps empty categories (`keepEmpty`), at the foot in their order.
 */
export function rankCategories(
  categories: Array<string>,
  entries: Array<BudgetEntry>,
  options: { keepEmpty?: boolean } = {},
): Array<CategoryRow> {
  return rankBudgetCategories(categories, entries, options).map((row) => ({
    ...row,
    label: CATEGORY_LABELS[row.category] || row.category,
  }));
}

/**
 * The budget's one category list (E16 PR 5, R2-6): one figure per row, and the row opens its
 * entries, or links to the page that holds them. Neutral ink throughout.
 */
export const BudgetCategoryList: FC<BudgetCategoryListProps> = ({
  categories,
  entries,
  goingOut,
  openCategory,
  onToggleCategory,
  renderEntries,
  onAddCategory,
  metaFor,
  hrefFor,
  noticeFor,
  onEditBudget,
  pageActions,
}) => {
  const slots = categoryList();
  const rows = useMemo(() => rankCategories(categories, entries), [categories, entries]);
  // Savings are money put by, not spent: their own line after the spending, with no share of
  // going out, which is spending only (owner answer 3B, 21 Dec 2026).
  const spendingRows = rows.filter((row) => !isSavedRow(row));
  const savingsRows = rows.filter(isSavedRow);

  const renderRow = (row: CategoryRow): ReactNode => {
    const open = openCategory === row.category;
    const slug = categorySlug(row.category);
    const panelId = `budget-category-${slug}-entries`;
    const meta = metaFor?.(row.category);
    const link = hrefFor?.(row.category);
    const notice = noticeFor?.(row.category) ?? null;
    const identity = (end: ReactNode, spoken?: string) => (
      <span className={slots.identity}>
        <span className={slots.text}>
          <span className={slots.icon}>
            <IconTile domain="budget" icon={categoryIcon(row.category)} size={32} />
          </span>
          <span className={slots.name}>
            <span>{row.label}</span>
            {meta ? <span className={slots.meta}>{meta}</span> : null}
          </span>
        </span>
        <span className={rowEnd()}>
          {row.count > 0 && !row.notSet && !isSavingsCategory(row.category) ? (
            <GoingOutShareLabel
              goingOut={goingOut}
              id={`budget-share-${slug}`}
              monthly={row.total}
            />
          ) : null}
          {row.count > 0 ? (
            <Money
              className={rowAmount({ unset: row.notSet })}
              data-testid={`budget-amount-${row.category}`}
              id={`budget-amount-${slug}`}
              size="md"
              value={row.notSet ? null : row.total}
            />
          ) : null}
          {spoken ? <VisuallyHidden>{spoken}</VisuallyHidden> : null}
          {end}
        </span>
      </span>
    );
    if (link) {
      // The visible name, tenure and amount, then what the link does, read as one name.
      const spoken = `${row.count > 0 ? ` ${CATEGORIES.aMonth}` : ""}, ${openPage(link.page)}`;
      return (
        <li className={slots.item} data-list-row="" key={row.category}>
          <Link
            className={slots.row}
            data-testid={`budget-category-${row.category}`}
            id={`budget-category-${slug}`}
            to={link.to}
          >
            {identity(
              <span className={chevron({ open: false })}>
                <Icon icon={ArrowRight} size="sm" />
              </span>,
              spoken,
            )}
          </Link>
          {notice}
        </li>
      );
    }
    return (
      <li className={slots.item} data-list-row="" key={row.category}>
        <button
          aria-controls={open ? panelId : undefined}
          aria-expanded={open}
          className={cx(slots.row, open ? openRow() : undefined)}
          data-testid={`budget-category-${row.category}`}
          id={`budget-category-${slug}`}
          type="button"
          onClick={() => onToggleCategory(row.category)}
        >
          {identity(
            <span className={chevron({ open })}>
              <Icon icon={ChevronDown} size="sm" />
            </span>,
          )}
        </button>
        {notice}
        <DisclosurePanel className={entriesPanel()} id={panelId} open={open}>
          {renderEntries(row.category)}
        </DisclosurePanel>
      </li>
    );
  };

  return (
    <PageSection
      action={
        onEditBudget ? (
          <Button
            data-testid="where-money-goes-edit-btn"
            id="where-money-goes-edit-btn"
            size="sm"
            variant="outline"
            onClick={onEditBudget}
          >
            <Icon icon={Pencil} size="sm" stamp="small" />
            {CATEGORIES.editBudget}
          </Button>
        ) : undefined
      }
      description={CATEGORIES.descriptionWeb}
      domain="budget"
      icon={ChartPie}
      pageActions={pageActions}
      id="budget-categories"
      title={CATEGORIES.title}
    >
      <Card grain="standard" padding="lg">
        <ul className={slots.list}>{spendingRows.map(renderRow)}</ul>
        {savingsRows.length > 0 ? (
          <div
            className={slots.savings}
            data-testid="budget-savings-group"
            id="budget-savings-group"
          >
            <p className={slots.groupLabel} id="budget-savings-group-label">
              {SAVINGS_GROUP_LABEL}
            </p>
            <ul aria-labelledby="budget-savings-group-label" className={slots.list}>
              {savingsRows.map(renderRow)}
            </ul>
          </div>
        ) : null}
        {onAddCategory ? (
          <div className={listFoot()}>
            <Button
              data-testid="add-category-btn"
              id="add-category-btn"
              size="sm"
              variant="outline"
              onClick={onAddCategory}
            >
              <Icon icon={Plus} size="sm" stamp="small" />
              Add category
            </Button>
          </div>
        ) : null}
      </Card>
    </PageSection>
  );
};
