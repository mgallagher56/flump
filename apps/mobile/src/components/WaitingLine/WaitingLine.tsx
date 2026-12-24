import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { createStyles } from "./WaitingLine.styles";

export interface WaitingLineProps {
  children: string;
  testID?: string;
}

export function WaitingLine({ children, testID }: WaitingLineProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.row} testID={testID}>
      <View style={styles.ring}>
        <View style={styles.dot} />
      </View>
      <Text textStyle="label.md" style={styles.words}>
        {children}
      </Text>
    </View>
  );
}
