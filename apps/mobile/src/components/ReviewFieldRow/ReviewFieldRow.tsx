import { useMemo } from "react";
import { View } from "react-native";
import { AFTER_COLUMN, NOW_COLUMN } from "../../copy/imports";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { createStyles } from "./ReviewFieldRow.styles";

export interface ReviewFieldRowProps {
  /** The field's name, web's own label for it ("Hours worked"). */
  label: string;
  /** What is saved now. Left out for a new record, which has no value yet. */
  now?: string;
  /** What it becomes. Left out for a delete. */
  after?: string;
  /** Names the second figure: "After" for an edit, "Value" for a new record. Defaults to "After". */
  afterLabel?: string;
  /** Defaults to "review-field". */
  testID?: string;
}

/**
 * One field of a staged change, as a row of web's review table: its name, then what is saved now
 * and what it becomes. The values are the person's own staged text, shown as plain text. Read as
 * one item ("Hours worked. Now: 3. After: 4."), so a screen reader never meets a lone figure.
 */
export function ReviewFieldRow({
  label,
  now,
  after,
  afterLabel = AFTER_COLUMN,
  testID = "review-field",
}: ReviewFieldRowProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const spoken = [
    label,
    now === undefined ? null : `${NOW_COLUMN}: ${now}`,
    after === undefined ? null : `${afterLabel}: ${after}`,
  ]
    .filter((part) => part !== null)
    .join(". ");
  return (
    <View accessible accessibilityLabel={`${spoken}.`} style={styles.base} testID={testID}>
      <Text textStyle="label.md" wholeWords>
        {label}
      </Text>
      {now === undefined ? null : (
        <Text color="secondary">
          {NOW_COLUMN}: <Text tabular>{now}</Text>
        </Text>
      )}
      {after === undefined ? null : (
        <Text color="secondary">
          {afterLabel}: <Text tabular>{after}</Text>
        </Text>
      )}
    </View>
  );
}
