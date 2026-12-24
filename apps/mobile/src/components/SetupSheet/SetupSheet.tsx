import { Children, Fragment, isValidElement, useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import type { IntroTile } from "../../illustrations/introVisuals";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { DashRule } from "../DashRule/DashRule";
import { GrainLayer } from "../GrainLayer/GrainLayer";
import { IconTile } from "../IconTile/IconTile";
import { Text } from "../Text/Text";
import { createStyles } from "./SetupSheet.styles";

export interface SetupSheetProps {
  title: string;
  tile: IntroTile;
  children: ReactNode;
  testID?: string;
}

/** The paper a step is written on. The total under it is its last part. */
export function SetupSheet({ title, tile, children, testID }: SetupSheetProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.sheet} testID={testID}>
      <View style={styles.grain} pointerEvents="none">
        <GrainLayer />
      </View>
      <View style={styles.title}>
        <Text textStyle="heading.md" accessibilityRole="header" style={styles.grow}>
          {title}
        </Text>
        <IconTile name={tile.name} tone={tile.tone} growWithText={false} />
      </View>
      {children}
    </View>
  );
}

/** Rows of the sheet, each under a dashed line. */
export function SheetRows({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return Children.toArray(children).map((row, index) => (
    <Fragment key={isValidElement(row) ? row.key : index}>
      <DashRule />
      <View style={styles.row}>{row}</View>
    </Fragment>
  ));
}
