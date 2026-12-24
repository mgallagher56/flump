import { useMemo } from "react";
import { Platform, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { pressedStyle } from "../Button/Button.styles";
import { Pressable } from "../Pressable/Pressable";
import { useMarkSheetEdited } from "../SheetModal/sheetEdit";
import { Text } from "../Text/Text";
import { createStyles } from "./TickBox.styles";

export interface TickBoxProps {
  /** What ticking it does, shown beside the box. */
  label: string;
  /**
   * The name a screen reader says, where it must carry more than the words shown: the change's
   * action before its title ("Delete: Gym"), the month and account after a replace label. Defaults
   * to the label.
   */
  accessibilityLabel?: string;
  /** Help under the label, also read as the box's hint. */
  hint?: string;
  checked: boolean;
  /** Stands for several rows of which only some are ticked: a dash, read as mixed. */
  mixed?: boolean;
  /** Called with the new value when pressed. */
  onChange: (next: boolean) => void;
  /** Saving, or a row that cannot be saved: off, and announced as disabled. */
  disabled?: boolean;
  testID?: string;
}

/**
 * A tick box, as web's `Checkbox`: the box and the words one control at least 48 high, a press
 * anywhere on the row toggles. A screen reader hears one checkbox with its name, state and hint.
 * The box is drawn with plain views (a tick from two borders), so it follows the theme. It changes
 * nothing itself: the caller keeps the ticks and passes them back.
 */
export function TickBox({
  label,
  accessibilityLabel,
  hint,
  checked,
  mixed = false,
  onChange,
  disabled = false,
  testID,
}: TickBoxProps) {
  const theme = useTheme();
  const markEdited = useMarkSheetEdited();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={hint}
      accessibilityState={{ checked: mixed ? "mixed" : checked, disabled }}
      disabled={disabled}
      testID={testID}
      android_ripple={{ color: theme.colors["surface.subtle"] }}
      style={({ pressed }) => [styles.row, pressedStyle(pressed, Platform.OS)]}
      onPress={() => {
        markEdited();
        onChange(!checked);
      }}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        testID={testID ? `${testID}-box` : undefined}
        style={[
          styles.box,
          checked || mixed ? styles.boxChecked : null,
          disabled ? styles.boxDisabled : null,
        ]}
      >
        {mixed ? (
          <View testID={testID ? `${testID}-dash` : undefined} style={styles.dash} />
        ) : checked ? (
          <View testID={testID ? `${testID}-tick` : undefined} style={styles.tick} />
        ) : null}
      </View>
      <View style={styles.words}>
        <Text color={disabled ? "muted" : "primary"}>{label}</Text>
        {hint ? (
          <Text textStyle="body.sm" color="secondary">
            {hint}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
