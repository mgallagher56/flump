import { useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { DashRule } from "../DashRule/DashRule";
import { createStyles } from "./SetupStub.styles";

export interface SetupStubProps {
  compact?: boolean;
  children: ReactNode;
  testID?: string;
}

export function SetupStub({ compact = false, children, testID }: SetupStubProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={[styles.stub, compact ? styles.compact : null]} testID={testID}>
      <View style={styles.tear}>
        <DashRule weight="tear" />
      </View>
      <View style={[styles.notch, styles.notchStart]} />
      <View style={[styles.notch, styles.notchEnd]} />
      {children}
    </View>
  );
}
