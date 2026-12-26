import { useMemo } from "react";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Icon } from "../Icon/Icon";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles } from "./SearchLink.styles";

export interface SearchLinkProps {
  label: string;
  onPress: () => void;
  testID?: string;
}

export function SearchLink({ label, onPress, testID = "search-link" }: SearchLinkProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => [styles.box, pressed ? styles.pressed : null]}
      onPress={onPress}
    >
      <Icon name="search" size="sm" />
      <Text color="secondary" wholeWords style={styles.label}>
        {label}
      </Text>
    </Pressable>
  );
}
