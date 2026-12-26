import type { BusinessDateDto } from "@flump/api-contract";
import {
  BUSINESS_DATES as COPY,
  businessDateLine,
  markBusinessDateDoneLabel,
} from "@flump/copy/businessMoney";
import { isBusinessDateDone } from "@flump/finance-engine/business-money";
import { Button, Card, DataList, dataListRowLink, formatDate } from "@repo/ui";
import type { DataListItem } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import type { FC } from "react";
import { rowButton, rowLine } from "../BusinessView/BusinessView.styles";
import { doneButton } from "./BusinessDateList.styles";

export interface BusinessDateListProps {
  /** In the order they are shown. */
  dates: ReadonlyArray<BusinessDateDto>;
  label: string;
  /** Today in London, YYYY-MM-DD. */
  today: string;
  onOpen: (date: BusinessDateDto) => void;
  onDone: (date: BusinessDateDto) => void;
}

const NOUN = { one: "date", other: "dates" };

/** Deadlines as rows: each opens to change, and one still to do has a button to mark it as done. */
export const BusinessDateList: FC<BusinessDateListProps> = ({
  dates,
  label,
  today,
  onOpen,
  onDone,
}) => {
  const rowOf = (date: BusinessDateDto): DataListItem => ({
    id: date.id,
    label: (
      <button
        data-focus-managed=""
        className={cx(rowButton(), dataListRowLink())}
        type="button"
        onClick={() => onOpen(date)}
      >
        {date.name}
      </button>
    ),
    secondary: <span className={rowLine()}>{businessDateLine(date, today, formatDate)}</span>,
    valueDisplay: isBusinessDateDone(date) ? undefined : (
      <Button
        aria-label={markBusinessDateDoneLabel(date.name)}
        className={doneButton()}
        size="sm"
        variant="outline"
        onClick={() => onDone(date)}
      >
        {COPY.markDone}
      </Button>
    ),
  });
  return (
    <Card grain="standard" padding="none">
      <DataList centred interactive items={dates.map(rowOf)} label={label} noun={NOUN} />
    </Card>
  );
};
