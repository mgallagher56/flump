import { useMemo } from "react";
import { View } from "react-native";
import { SCENARIO } from "../../copy/budget";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { createStyles } from "./ProjectionNotice.styles";

export interface ProjectionNoticeProps {
  /**
   * A page's own caveat, shown first inside the same note before the fixed words, which stay
   * unchanged (web's `lead`, E16 P4.1): the Debt screen's budget and APR sentences (S11).
   */
  lead?: string;
  /** Defaults to "projection-notice". */
  testID?: string;
}

/**
 * The one quiet notice on a projection, as web's `ProjectionNotice`: the fixed words (R6), never
 * reworded or shortened, on the neutral surface with no warning colour. One per scenario zone.
 */
export function ProjectionNotice({ lead, testID = "projection-notice" }: ProjectionNoticeProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View accessible style={styles.base} testID={testID}>
      <Text textStyle="body.sm" color="secondary">
        {lead ? `${lead} ${SCENARIO.notice}` : SCENARIO.notice}
      </Text>
    </View>
  );
}
