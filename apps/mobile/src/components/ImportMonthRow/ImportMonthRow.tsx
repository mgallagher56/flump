import { REVIEW_TABLE } from "@flump/copy/importReview";
import type { PreviewRow } from "@flump/finance-engine/imports";
import { useMemo } from "react";
import { View } from "react-native";
import { formatMonth, rowStatusLabel } from "../../copy/imports";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { formatPounds } from "../Money/Money";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { TickBox } from "../TickBox/TickBox";
import { createStyles } from "./ImportMonthRow.styles";

export interface ImportMonthRowProps {
  row: PreviewRow;
  /** The account the balance is for, read before the month. */
  account: string;
  /** The month will be saved as things stand (`isRowSaved`). */
  saved: boolean;
  onToggle: (checked: boolean) => void;
  disabled?: boolean;
  /** Defaults to `import-month-<key>`. */
  testID?: string;
}

/** One month's balance of an import, under its account: a tick, the figure and what happens to it. */
export function ImportMonthRow({
  row,
  account,
  saved,
  onToggle,
  disabled = false,
  testID,
}: ImportMonthRowProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const id = testID ?? `import-month-${row.key}`;
  const month = formatMonth(row.month);
  const unchanged = row.status === "unchanged";
  const prior =
    row.status === "overwrite" && row.prior != null
      ? `, ${REVIEW_TABLE.was(formatPounds(row.prior))}`
      : "";
  return (
    <View style={styles.base} testID={id}>
      <TickBox
        label={month}
        accessibilityLabel={`${account}, ${month}`}
        checked={saved}
        disabled={disabled || unchanged}
        onChange={onToggle}
        testID={`import-row-${row.key}`}
      />
      <View style={styles.figures}>
        <Text tabular testID={`${id}-value`}>{`${formatPounds(row.value)}${prior}`}</Text>
        <StatusBadge
          label={saved || unchanged ? rowStatusLabel(row) : REVIEW_TABLE.skipped}
          tone={saved ? "info" : "neutral"}
          testID={`${id}-outcome`}
        />
      </View>
    </View>
  );
}
