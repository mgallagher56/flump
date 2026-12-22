import { useRef } from "react";
import type { FC, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import { useRowsMakeRoom } from "../../hooks/useRowsMakeRoom";
import { rowList } from "./RowList.styles";

export interface RowListProps {
  /** The rows' ids, in the order they are drawn: one `<li>` in `children` for each. */
  ids: ReadonlyArray<string>;
  children: ReactNode;
  /** Accessible name for the list, where no heading names it. */
  "aria-label"?: string;
  className?: string;
}

/**
 * A plain list of the person's own rows (accounts, debts, pots) that draws its rows itself. A new
 * row opens its space and a deleted one folds away (`useRowsMakeRoom`). `DataList` does the same for
 * rows of a label and a figure.
 */
export const RowList: FC<RowListProps> = ({
  ids,
  children,
  "aria-label": ariaLabel,
  className,
}) => {
  const ref = useRef<HTMLUListElement>(null);
  useRowsMakeRoom(ref, ids);
  return (
    <ul aria-label={ariaLabel} className={cx(rowList(), className)} ref={ref}>
      {children}
    </ul>
  );
};

export default RowList;
