import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { createStyles } from "./PensionDetails.styles";

/** One fact, read as label and value together. */
export function PensionFact({
  label,
  value,
  unset,
  testID,
}: {
  label: string;
  value: string;
  unset: boolean;
  testID: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View accessible accessibilityLabel={`${label}, ${value}`} style={styles.fact} testID={testID}>
      <Text textStyle="label.md" color="secondary">
        {label}
      </Text>
      <Text tabular color={unset ? "secondary" : "primary"}>
        {value}
      </Text>
    </View>
  );
}
