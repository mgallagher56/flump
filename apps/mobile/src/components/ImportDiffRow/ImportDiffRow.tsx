import { useMemo } from "react";
import { View } from "react-native";
import { DIFF } from "../../copy/imports";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import type { StatusBadgeTone } from "../StatusBadge/StatusBadge.styles";
import { Text } from "../Text/Text";
import { createStyles } from "./ImportDiffRow.styles";

export interface ImportDiffRowProps {
  /** The month the row is under, read with the row ("October 2026"). */
  month: string;
  account: string;
  /** The balance in the import, formatted: debts are negative. */
  value: string;
  /** What is saved now, formatted, or "None". */
  prior: string;
  /** What happens: "New", "Replaces", "No change", "Will be saved" or "Skipped unless ticked". */
  status: string;
  tone: StatusBadgeTone;
  /** Defaults to "import-diff-row". */
  testID?: string;
}

/**
 * One row of web's "All changes" table: the account, the balance in the import, the balance saved
 * now and what happens to it. The month heading above the row says the month, and the spoken name
 * repeats it, so a screen reader hears each row whole. Figures use tabular numerals.
 */
export function ImportDiffRow({
  month,
  account,
  value,
  prior,
  status,
  tone,
  testID = "import-diff-row",
}: ImportDiffRowProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View
      accessible
      accessibilityLabel={`${month}, ${account}. ${DIFF.inTheImport} ${value}. ${DIFF.savedNow} ${prior}. ${status}.`}
      style={styles.base}
      testID={testID}
    >
      <Text wholeWords>{account}</Text>
      <View style={styles.figures}>
        <Text color="secondary" textStyle="body.sm">
          {DIFF.inTheImport}:{" "}
          <Text tabular textStyle="body.sm">
            {value}
          </Text>
        </Text>
        <Text color="secondary" textStyle="body.sm">
          {DIFF.savedNow}:{" "}
          <Text tabular textStyle="body.sm">
            {prior}
          </Text>
        </Text>
      </View>
      <StatusBadge label={status} tone={tone} />
    </View>
  );
}
