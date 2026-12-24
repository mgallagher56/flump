import { CATEGORIES, openPage, otherCategoryNames } from "@flump/copy/budget";
import {
  budgetGroupKey,
  budgetRingSlices,
  groupBudgetCategories,
  isSavingsCategory,
  rankBudgetCategories,
} from "@flump/finance-engine";
import type {
  BudgetCategoryGroup,
  BudgetCategoryRank,
  BudgetGroupKey,
} from "@flump/finance-engine";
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
import { Fragment, useMemo, useState } from "react";
import type { FC, ReactNode } from "react";
import { Link } from "react-router";
import type { BudgetEntry } from "~/types/budget";
import { CATEGORY_LABELS } from "~/types/budget";
import { BUDGET_SLICE_TONE } from "../../budgetSliceTone";
import { categoryIcon } from "../../categoryIcons";
import { BudgetRing } from "../BudgetRing/BudgetRing";
import { GoingOutShareLabel } from "../GoingOutShareLabel/GoingOutShareLabel";
import {
  categoryList,
  chevron,
  entriesPanel,
  listFoot,
  otherPanel,
  ringAndList,
  ringSpace,
  rowAmount,
  rowEnd,
  rowFace,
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

const OTHER_PANEL_ID = "budget-group-other-categories";

const ringRows = (count: number) => (count >= 6 ? "six" : count === 5 ? "five" : "four");

export interface CategoryRow extends BudgetCategoryRank {
  label: string;
}

export { INCOME_CATEGORY } from "@flump/finance-engine";

/**
 * Where the money goes, in the engine's order (`rankBudgetCategories`), each row with its label.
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
 * entries, or links to the page that holds them. The list is the ring's only key: each row's icon
 * takes its slice's colour, in the same order. The person's own categories share one slice, Other,
 * whose row opens to list them. Savings are not part of going out, so they have no slice or share.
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
  const { spending, savings } = groupBudgetCategories(rows);
  const slices = budgetRingSlices(spending, goingOut);
  const other = spending.find((group) => group.key === "other" && group.rows.length > 1);
  const inOther = (category: string | null) =>
    other?.rows.some((row) => row.category === category) ?? false;

  const [press, setPress] = useState<{ key: BudgetGroupKey; open: string | null } | null>(null);
  const pressed = press?.open === openCategory ? press.key : null;
  const [otherOpened, setOtherOpened] = useState(false);
  const otherOpen = otherOpened || inOther(openCategory);
  const openKey =
    openCategory &&
    rows.some((row) => row.category === openCategory) &&
    !isSavingsCategory(openCategory)
      ? budgetGroupKey(openCategory)
      : null;
  const chosen = pressed ?? openKey ?? (other && otherOpen ? "other" : null);

  const toggleRow = (category: string) => {
    setPress(null);
    setOtherOpened(inOther(category));
    onToggleCategory(category);
  };
  const toggleOther = () => {
    setPress(null);
    setOtherOpened(!otherOpen);
    if (openCategory && (inOther(openCategory) || !otherOpen)) {
      onToggleCategory(openCategory);
    }
  };
  const nameFor = (key: BudgetGroupKey): string => {
    const group = spending.find((g) => g.key === key);
    return group?.rows.length === 1 && group.rows[0] ? group.rows[0].label : CATEGORIES.other;
  };

  const renderRow = (row: CategoryRow): ReactNode => {
    const open = openCategory === row.category;
    const slug = categorySlug(row.category);
    const panelId = `budget-category-${slug}-entries`;
    const saved = isSavingsCategory(row.category);
    const highlighted =
      open || (!saved && !inOther(row.category) && pressed === budgetGroupKey(row.category));
    const meta = metaFor?.(row.category) ?? (saved ? CATEGORIES.savingsNote : undefined);
    const link = hrefFor?.(row.category);
    const notice = noticeFor?.(row.category) ?? null;
    const identity = (end: ReactNode, spoken?: string) => (
      <span className={slots.identity}>
        <span className={slots.text}>
          <span className={slots.icon}>
            <IconTile
              domain="budget"
              icon={categoryIcon(row.category)}
              size={32}
              tone={saved ? "sage" : BUDGET_SLICE_TONE[budgetGroupKey(row.category)]}
            />
          </span>
          <span className={slots.name}>
            <span>{row.label}</span>
            {meta ? <span className={slots.meta}>{meta}</span> : null}
          </span>
        </span>
        <span className={rowEnd()}>
          {row.count > 0 && !row.notSet && !saved ? (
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
            className={cx(slots.row, rowFace({ marked: highlighted }))}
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
          className={cx(slots.row, rowFace({ marked: highlighted }))}
          data-testid={`budget-category-${row.category}`}
          id={`budget-category-${slug}`}
          type="button"
          onClick={() => toggleRow(row.category)}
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

  const renderOther = (group: BudgetCategoryGroup<CategoryRow>): ReactNode => (
    <li className={slots.item} data-list-row="" key="other">
      <button
        aria-controls={otherOpen ? OTHER_PANEL_ID : undefined}
        aria-expanded={otherOpen}
        className={cx(slots.row, rowFace({ marked: otherOpen || pressed === "other" }))}
        data-testid="budget-group-other"
        id="budget-group-other"
        type="button"
        onClick={toggleOther}
      >
        <span className={slots.identity}>
          <span className={slots.text}>
            <span className={slots.icon}>
              <IconTile
                domain="budget"
                icon={categoryIcon(CATEGORIES.other)}
                size={32}
                tone={BUDGET_SLICE_TONE.other}
              />
            </span>
            <span className={slots.name}>
              <span>{CATEGORIES.other}</span>
              <span className={slots.meta}>
                {otherCategoryNames(group.rows.map((row) => row.category))}
              </span>
            </span>
          </span>
          <span className={rowEnd()}>
            {group.notSet ? null : (
              <GoingOutShareLabel
                goingOut={goingOut}
                id="budget-group-other-share"
                monthly={group.total}
              />
            )}
            <Money
              className={rowAmount({ unset: group.notSet })}
              data-testid="budget-group-other-amount"
              id="budget-group-other-amount"
              size="md"
              value={group.notSet ? null : group.total}
            />
            <span className={chevron({ open: otherOpen })}>
              <Icon icon={ChevronDown} size="sm" />
            </span>
          </span>
        </span>
      </button>
      {otherOpen
        ? null
        : group.rows.map((row) => (
            <Fragment key={row.category}>{noticeFor?.(row.category)}</Fragment>
          ))}
      <DisclosurePanel className={otherPanel()} id={OTHER_PANEL_ID} open={otherOpen}>
        <ul aria-labelledby="budget-group-other" className={slots.list}>
          {group.rows.map(renderRow)}
        </ul>
      </DisclosurePanel>
    </li>
  );

  const list = (
    <ul className={slots.list}>
      {spending.map((group) => (group === other ? renderOther(group) : group.rows.map(renderRow)))}
      {savings ? renderRow(savings) : null}
    </ul>
  );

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
        {slices && goingOut !== null ? (
          <div className={ringAndList()}>
            <div className={ringSpace({ rows: ringRows(spending.length + (savings ? 1 : 0)) })}>
              <BudgetRing
                chosen={chosen}
                goingOut={goingOut}
                nameFor={nameFor}
                slices={slices}
                onChoose={(key) => setPress(pressed === key ? null : { key, open: openCategory })}
              />
            </div>
            {list}
          </div>
        ) : (
          list
        )}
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
