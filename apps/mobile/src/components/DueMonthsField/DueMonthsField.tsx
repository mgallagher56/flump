import { DUE_MONTHS } from "@flump/copy/budgetBills";
import { toggleDueMonth } from "@flump/finance-engine/budget";
import { useMemo } from "react";
import { Platform, View } from "react-native";
import { MONTH_NAMES } from "../../copy/payoffGoal";
import { selectionHaptic } from "../../device/haptics";
import { pressInk } from "../../theme/pressInk";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { pressedStyle } from "../Button/Button.styles";
import { Pressable } from "../Pressable/Pressable";
import { useMarkSheetEdited } from "../SheetModal/sheetEdit";
import { Text } from "../Text/Text";
import { createStyles } from "./DueMonthsField.styles";

export interface DueMonthsFieldProps {
  value: ReadonlyArray<number>;
  onChange: (months: Array<number>) => void;
  disabled?: boolean;
  testID?: string;
}

export function DueMonthsField({
  value,
  onChange,
  disabled = false,
  testID = "due-months",
}: DueMonthsFieldProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const markEdited = useMarkSheetEdited();
  return (
    <View style={styles.base} testID={testID}>
      <Text textStyle="label.md">{DUE_MONTHS.label}</Text>
      <Text textStyle="body.sm" color="secondary">
        {`${DUE_MONTHS.description} ${DUE_MONTHS.hint}`}
      </Text>
      <View style={styles.months}>
        {MONTH_NAMES.map((name, index) => {
          const month = index + 1;
          const picked = value.includes(month);
          return (
            <Pressable
              key={name}
              accessibilityRole="checkbox"
              accessibilityLabel={`${DUE_MONTHS.label} ${name}`}
              accessibilityState={{ checked: picked }}
              android_ripple={pressInk(
                theme.colors[picked ? "primary.foreground" : "text.primary"],
              )}
              disabled={disabled}
              style={({ pressed }) => [
                styles.month,
                picked ? styles.picked : null,
                pressedStyle(pressed, Platform.OS),
              ]}
              testID={`${testID}-${month}`}
              onPress={() => {
                markEdited();
                selectionHaptic();
                onChange(toggleDueMonth(value, month));
              }}
            >
              <Text
                color={disabled ? "muted" : "primary"}
                style={picked ? styles.pickedLabel : null}
              >
                {name}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
