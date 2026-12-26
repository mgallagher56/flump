import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { YEAR_PLAN } from "@flump/copy/yearPlan";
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
  figure: string;
  note?: string;
  strong?: boolean;
  end?: ReactNode;
  inControl?: boolean;
  testID?: string;
}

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
  const hidden = useAmountsHidden() && figure !== YEAR_PLAN.notSet;
  const weight = strong ? styles.strong : null;
  const said = [label, hidden ? HIDE_AMOUNTS.spoken : figure, note].filter(Boolean).join(", ");
  return (
    <View
      {...(inControl ? {} : { accessible: true, accessibilityLabel: said })}
      style={styles.row}
      testID={testID}
    >
      <View style={stacked ? styles.stacked : styles.beside}>
        <View key={stacked ? "stacked" : "beside"} style={stacked ? null : styles.words}>
          <Text wholeWords style={weight}>
            {label}
          </Text>
          {note ? (
            <Text textStyle="body.sm" color="secondary">
              {note}
            </Text>
          ) : null}
        </View>
        <Text tabular wholeWords style={[stacked ? null : styles.figure, weight]}>
          {hidden ? HIDE_AMOUNTS.mask : figure}
        </Text>
      </View>
      {end}
    </View>
  );
}
