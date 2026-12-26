import type { BusinessDateDto } from "@flump/api-contract";
import { BUSINESS_PHONE } from "@flump/copy/business";
import {
  BUSINESS_DATES as COPY,
  businessDateLine,
  markBusinessDateDoneLabel,
} from "@flump/copy/businessMoney";
import { isBusinessDateDone } from "@flump/finance-engine/business-money";
import { formatDate } from "@flump/format";
import { Card } from "../../components/Card/Card";
import { SplitRow } from "../../components/SplitRow/SplitRow";

export interface DateRowsProps {
  dates: ReadonlyArray<BusinessDateDto>;
  today: string;
  onOpen: (date: BusinessDateDto) => void;
  onDone: (date: BusinessDateDto) => void;
}

export function DateRows({ dates, today, onOpen, onDone }: DateRowsProps) {
  return (
    <Card padding="none">
      {dates.map((date, i) => (
        <SplitRow
          key={date.id}
          label={date.name}
          detail={businessDateLine(date, today, formatDate)}
          divided={i > 0}
          onPress={() => onOpen(date)}
          accessibilityHint={BUSINESS_PHONE.openDate}
          action={
            isBusinessDateDone(date)
              ? undefined
              : {
                  label: COPY.markDone,
                  accessibilityLabel: markBusinessDateDoneLabel(date.name),
                  onPress: () => onDone(date),
                }
          }
          testID={`business-date-${date.id}`}
        />
      ))}
    </Card>
  );
}
