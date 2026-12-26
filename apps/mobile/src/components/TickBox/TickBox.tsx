import { useMemo } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { pressInk } from "../../theme/pressInk";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { pressedStyle } from "../Button/Button.styles";
import { GrainLayer } from "../GrainLayer/GrainLayer";
import { IconTile } from "../IconTile/IconTile";
import type { IconTileProps } from "../IconTile/IconTile";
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
  accessibilityHint?: string;
  /** A stamp before the words: the row is then a card of its own, with the box at its end. */
  stamp?: Readonly<Pick<IconTileProps, "name" | "tone">>;
  /** With a stamp: a tile, the stamp and box along its top and the words at its foot. */
  tile?: boolean;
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
  accessibilityHint = hint,
  stamp,
  tile = false,
  checked,
  mixed = false,
  onChange,
  disabled = false,
  testID,
}: TickBoxProps) {
  const theme = useTheme();
  const markEdited = useMarkSheetEdited();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const box = (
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
  );
  const words = (
    <View style={tile ? null : styles.words}>
      <Text
        color={disabled ? "muted" : "primary"}
        textStyle={tile ? "label.md" : undefined}
        wholeWords={stamp !== undefined}
      >
        {label}
      </Text>
      {hint ? (
        <Text textStyle="body.sm" color="secondary">
          {hint}
        </Text>
      ) : null}
    </View>
  );
  const seal = stamp ? <IconTile growWithText={false} name={stamp.name} tone={stamp.tone} /> : null;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ checked: mixed ? "mixed" : checked, disabled }}
      disabled={disabled}
      testID={testID}
      android_ripple={
        stamp ? pressInk(theme.colors["text.primary"]) : { color: theme.colors["surface.subtle"] }
      }
      style={({ pressed }) => [
        styles.row,
        stamp ? styles.card : null,
        tile ? styles.tile : null,
        stamp && checked ? styles.cardChecked : null,
        pressedStyle(pressed, Platform.OS),
      ]}
      onPress={() => {
        markEdited();
        onChange(!checked);
      }}
    >
      {tile ? (
        <>
          <View
            style={styles.tileBackdrop}
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {checked ? <View style={styles.tileWash} /> : null}
            <GrainLayer />
          </View>
          <View
            collapsable={false}
            style={StyleSheet.absoluteFill}
            testID={testID ? `${testID}-touch` : undefined}
          />
          <View style={styles.tileTop}>
            {seal}
            {box}
          </View>
          {words}
        </>
      ) : (
        <>
          {seal ?? box}
          {words}
          {stamp ? box : null}
        </>
      )}
    </Pressable>
  );
}
