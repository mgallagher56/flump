import { PLUS_TAG } from "@flump/copy/plusTag";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { createStyles } from "./PlusTag.styles";

/** "Plus", for a person on Flump Plus: by the logo in a tablet's menu, under Profile in More. */
export function PlusTag({ testID = "plus-tag" }: { testID?: string }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.tag} testID={testID}>
      <Text textStyle="label.sm" style={styles.label}>
        {PLUS_TAG}
      </Text>
    </View>
  );
}
