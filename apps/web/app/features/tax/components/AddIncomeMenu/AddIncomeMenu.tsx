import { ADD_MENU } from "@flump/copy/selfAssessment";
import type { TaxSource } from "@flump/finance-engine";
import { Plus } from "@flump/icons/web";
import { Button, Icon, Menu } from "@repo/ui";
import type { MenuEntry } from "@repo/ui";
import { ChevronDown } from "lucide-react";
import type { FC } from "react";
import { trigger } from "./AddIncomeMenu.styles";

export interface AddIncomeMenuProps {
  /** Opens the record dialog for a source, as income or an expense. */
  onAdd: (source: TaxSource, type: "income" | "expense") => void;
  /** Opens the form for a payment into the person's own pension. */
  onAddPensionPayment: () => void;
  /** Opens the copy dialog with last year's records. */
  onCopyFromLastYear: () => void;
  /** `primary` when this is the page's main action; `secondary` beside another primary. */
  variant?: "primary" | "secondary";
  /** `sm` in a panel beside other controls; `md` where it is the page's one action. */
  size?: "sm" | "md";
}

/**
 * The page's one "Add income or expense" control (E16 PR 8). It replaces the per-source add, quick
 * add and copy buttons: every way to add a record, including copying last year's, is an item here.
 * There is no payslip item: the saved profile salary is the one salary figure (UX batch E), so the
 * PAYE item adds a bonus or taxable benefit on top of it.
 */
export const AddIncomeMenu: FC<AddIncomeMenuProps> = ({
  onAdd,
  onAddPensionPayment,
  onCopyFromLastYear,
  variant = "primary",
  size = "md",
}) => {
  const items: Array<MenuEntry> = [
    {
      id: "add-self-employed",
      label: ADD_MENU.selfEmployed,
      onSelect: () => onAdd("self-employed", "income"),
    },
    { id: "add-rental", label: ADD_MENU.rental, onSelect: () => onAdd("rental", "income") },
    {
      id: "add-savings",
      label: ADD_MENU.savings,
      onSelect: () => onAdd("savings", "income"),
    },
    {
      id: "add-paye-extra",
      label: ADD_MENU.payeExtra,
      onSelect: () => onAdd("paye", "income"),
    },
    {
      id: "add-expense",
      label: ADD_MENU.expense,
      onSelect: () => onAdd("self-employed", "expense"),
    },
    { id: "add-pension-payment", label: ADD_MENU.pension, onSelect: onAddPensionPayment },
    { type: "separator" },
    { id: "copy-last-year", label: ADD_MENU.copyFromLastYear, onSelect: onCopyFromLastYear },
  ];

  return (
    <Menu
      aria-label={ADD_MENU.label}
      align="end"
      id="add-income-menu"
      items={items}
      trigger={
        <Button
          className={trigger()}
          data-testid="add-income"
          size={size}
          type="button"
          variant={variant}
        >
          <Icon icon={Plus} size="sm" />
          {ADD_MENU.label}
          <Icon icon={ChevronDown} size="sm" />
        </Button>
      }
    />
  );
};
