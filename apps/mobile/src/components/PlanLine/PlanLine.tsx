import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useAmountsHidden } from "../../theme/hideAmounts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Text } from "../Text/Text";
import { createStyles } from "./PlanLine.styles";

export interface PlanLineProps {
  label: string;
  /** Already formatted, and drawn as the mask where amounts are hidden. */
  figure: string;
  note?: string;
  strong?: boolean;
  /** After the label, such as a chevron. */
  end?: ReactNode;
  /** The row is inside a control that is read as one item. */
  inControl?: boolean;
  testID?: string;
}

/** A name and its amount on one line, one over the other at large text. */
export function PlanLine({
  label,
  figure,
  note,
  strong = false,
  end,
  inControl = false,
  testID,
}: PlanLineProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  const hidden = useAmountsHidden();
  const weight = strong ? styles.strong : null;
  const said = [label, hidden ? HIDE_AMOUNTS.spoken : figure, note].filter(Boolean).join(", ");
  return (
    <View
      {...(inControl ? {} : { accessible: true, accessibilityLabel: said })}
      style={[styles.row, stacked ? styles.stacked : null]}
      testID={testID}
    >
      <View style={stacked ? styles.wordsStacked : styles.words}>
        <Text wholeWords style={weight}>
          {label}
        </Text>
        {note ? (
          <Text textStyle="body.sm" color="secondary">
            {note}
          </Text>
        ) : null}
      </View>
      <Text tabular style={[stacked ? null : styles.figure, weight]}>
        {hidden ? HIDE_AMOUNTS.mask : figure}
      </Text>
      {end}
    </View>
  );
}
