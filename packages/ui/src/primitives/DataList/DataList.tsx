import { ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FC, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import { useRowsMakeRoom } from "../../hooks/useRowsMakeRoom";
import { Button } from "../Button/Button";
import { Icon } from "../Icon/Icon";
import { Money } from "../Money/Money";
import type { MoneyProps } from "../Money/Money";
import {
  dataListChevron,
  dataListCount,
  dataListFooter,
  dataListLabel,
  dataListRecipe,
  dataListRow,
  dataListSecondary,
  dataListText,
  dataListValue,
} from "./DataList.styles";

export interface DataListItem {
  id: string;
  label: ReactNode;
  /** Muted second line under the label. */
  secondary?: ReactNode;
  /**
   * Rendered with `Money`. `null` shows "Not set" (never £0); leave it out to show no figure.
   * Ignored when `valueDisplay` is given.
   */
  value?: number | null;
  /** Options for the `Money` figure (currency, sign, tone, decimals). */
  valueProps?: Omit<MoneyProps, "value">;
  /** Replaces the `Money` figure, for example a count or a StatusBadge. */
  valueDisplay?: ReactNode;
  /** Muted line under the figure, for example "this month". */
  valueSecondary?: ReactNode;
  /**
   * Opt in on the row that sums the rows above it (take-home pay under its deductions): a stronger
   * line above and a semibold label and figure, so the result does not read as one more row.
   */
  total?: boolean;
}

export interface DataListProps {
  items: Array<DataListItem>;
  /** Rows shown before "Show all". Defaults to 8 (the long-list cap, I-16). */
  limit?: number;
  /** Singular and plural noun for the button and announcement. Defaults to item and items. */
  noun?: { one: string; other: string };
  /** Accessible name for the list. */
  label?: string;
  /**
   * The id of a visible heading that names the list, in place of `label`, so a screen reader
   * hears the name once rather than from both the heading and the list.
   */
  labelledBy?: string;
  /** Start with every row shown. Once expanded the list does not collapse again. */
  defaultExpanded?: boolean;
  /**
   * Each row opens something (its own link stretched over the row) and the list runs to its
   * card's edges: rows keep the card's own padding, end in a chevron (as the phone's rows that
   * open do) and draw the rounded hover, press and focus layer. Give the row's link
   * `dataListRowLink` and `data-focus-managed`; it covers the row and draws the ring.
   */
  interactive?: boolean;
  /** The list runs to its card's edges (`padding="none"`), whether or not its rows open. */
  inset?: boolean;
  /**
   * Centre each row's figure on its label. Use it where rows end in a button, which is taller than
   * a line of text, so the figure would otherwise sit below the label.
   */
  centred?: boolean;
  className?: string;
}

const countFormat = new Intl.NumberFormat("en-GB");
const pluralRules = new Intl.PluralRules("en-GB");

export const DataList: FC<DataListProps> = ({
  items,
  limit = 8,
  noun = { one: "item", other: "items" },
  label,
  labelledBy,
  defaultExpanded = false,
  interactive = false,
  inset = false,
  centred = false,
  className,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  // Id of the row that was just focused programmatically; it is only focusable (tabIndex -1)
  // until focus leaves it, so it never becomes a permanent tab stop.
  const [focusTarget, setFocusTarget] = useState<string | null>(null);
  const firstRevealedRef = useRef<HTMLLIElement | null>(null);
  const justExpanded = useRef(false);

  const listRef = useRef<HTMLUListElement>(null);
  useRowsMakeRoom(
    listRef,
    items.map((item) => item.id),
  );

  const cap = Math.max(1, Math.floor(limit));
  const total = items.length;
  const overflowing = total > cap;
  const visible = expanded || !overflowing ? items : items.slice(0, cap);
  const nounText = pluralRules.select(total) === "one" ? noun.one : noun.other;

  // Moving focus to the first newly revealed row keeps keyboard and screen reader users in place,
  // because the button that was focused disappears. Screen readers read the row on focus, so
  // there is deliberately no separate live region (it would announce the change twice).
  useEffect(() => {
    if (expanded && justExpanded.current) {
      justExpanded.current = false;
      firstRevealedRef.current?.focus();
    }
  }, [expanded]);

  const showAll = () => {
    justExpanded.current = true;
    setFocusTarget(items[cap]?.id ?? null);
    setExpanded(true);
  };

  return (
    <div className={className}>
      <ul
        aria-label={labelledBy ? undefined : label}
        aria-labelledby={labelledBy}
        className={dataListRecipe()}
        ref={listRef}
      >
        {visible.map((item, index) => {
          const isFirstRevealed = index === cap && overflowing;
          return (
            <li
              className={dataListRow({
                centred,
                inset,
                interactive,
                total: item.total || undefined,
              })}
              // A row that opens something is one of the user's own things, budgeted per row (P1.4).
              data-list-row={interactive ? "" : undefined}
              key={item.id}
              ref={isFirstRevealed ? firstRevealedRef : undefined}
              onBlur={focusTarget === item.id ? () => setFocusTarget(null) : undefined}
              tabIndex={focusTarget === item.id ? -1 : undefined}
            >
              <div className={dataListText()}>
                <span className={dataListLabel({ total: item.total || undefined })}>
                  {item.label}
                </span>
                {item.secondary ? (
                  <span className={dataListSecondary()}>{item.secondary}</span>
                ) : null}
              </div>
              {item.valueDisplay !== undefined || item.value !== undefined ? (
                <div className={dataListValue({ total: item.total || undefined })}>
                  {item.valueDisplay !== undefined ? (
                    item.valueDisplay
                  ) : (
                    <Money {...item.valueProps} value={item.value} />
                  )}
                  {item.valueSecondary ? (
                    <span className={dataListSecondary()}>{item.valueSecondary}</span>
                  ) : null}
                </div>
              ) : null}
              {/* The resting cue that the row opens something: hover never comes on a touch screen. */}
              {interactive ? (
                <span aria-hidden="true" className={dataListChevron()}>
                  <Icon icon={ChevronRight} size="sm" />
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
      {overflowing && !expanded ? (
        <div className={dataListFooter({ inset: inset || interactive })}>
          <Button onClick={showAll} size="md" variant="secondary">
            <span>
              Show all <span className={cx(dataListCount())}>{countFormat.format(total)}</span>{" "}
              {nounText}
            </span>
          </Button>
        </div>
      ) : null}
    </div>
  );
};

export default DataList;
