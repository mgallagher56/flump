import { useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Text } from "../Text/Text";
import { createStyles } from "./CommitBar.styles";

export interface CommitBarProps {
  /** What the save will do with the current ticks, or "Updating changes…" while that is checked. */
  summary: string;
  /** What the button says: "Save 12 monthly balances", or "Nothing to save". */
  label: string;
  /** Nothing to save, or the plan is being checked again. */
  disabled?: boolean;
  /** Saving: the button shows `pendingLabel` and takes no press. */
  pending?: boolean;
  pendingLabel: string;
  onCommit: () => void;
  /** Another way out of the review, under the save button. */
  secondary?: ReactNode;
  /** Defaults to "commit-bar". */
  testID?: string;
}

/**
 * The foot of a review, as web's commit bar: one sentence saying what saving will do with the
 * current ticks (read out when it changes), and the one button that saves. It stays in view under
 * the list, so a long review never hides it. Nothing is saved until the button is pressed.
 */
export function CommitBar({
  summary,
  label,
  disabled = false,
  pending = false,
  pendingLabel,
  onCommit,
  secondary,
  testID = "commit-bar",
}: CommitBarProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityLiveRegion="polite" testID={`${testID}-summary`}>
        {summary}
      </Text>
      <Button
        label={pending ? pendingLabel : label}
        pending={pending}
        disabled={disabled || pending}
        testID={`${testID}-button`}
        onPress={onCommit}
      />
      {secondary}
    </View>
  );
}
