import { useMemo, useState } from "react";
import { ActivityIndicator, Platform, View } from "react-native";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { selectionHaptic } from "../../device/haptics";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { pressedStyle } from "../Button/Button.styles";
import { Icon } from "../Icon/Icon";
import { Pressable } from "../Pressable/Pressable";
import { useMarkSheetEdited } from "../SheetModal/sheetEdit";
import { Text } from "../Text/Text";
import { CONTROL_HEIGHT, createStyles, labelCap, TICK_SIZE } from "./Switch.styles";

export interface SwitchProps {
  /** What the switch turns on, which is also its accessible name. */
  label: string;
  /**
   * The name a screen reader says, when it must carry more than the label (a figure shown beside
   * the switch, read as one with it). Defaults to the label.
   */
  accessibilityLabel?: string;
  value: boolean;
  /** Called with the new value when pressed. */
  onValueChange: (next: boolean) => void;
  /** Help under the label, also read as the switch's hint. */
  hint?: string;
  /** Saving: announced as busy (not disabled), and presses are ignored until it clears. */
  busy?: boolean;
  disabled?: boolean;
  /** A line beside it reads out what the switch did, so its new state is not read as well. */
  quietState?: boolean;
  testID?: string;
}

/**
 * An on and off choice, as web's `Switch`: the label and hint on the left, a switch on the right
 * drawn with plain views to web's size and colours, a tick in the thumb when on. The whole row is the control: at
 * least 48 high, one switch for a screen reader with its state, label and hint, and a press
 * anywhere on it toggles. The switch is drawn rather than React Native's own because a native
 * switch inside the row stayed a second clickable, focusable control on Android whatever its props
 * said. It moves without animation, so there is nothing for Reduce Motion to stop. While busy, it
 * keeps its enabled colours and shows a delayed saving spinner so fast saves do not flicker. It
 * changes nothing itself: the caller saves and passes the saved value back. From 150% text up the
 * switch moves under the words, as KpiStrip and DataList stack, so 200% text on a 320 point phone
 * wraps across the whole row rather than beside the switch (Android device check).
 */
export function Switch({
  label,
  accessibilityLabel,
  value,
  onValueChange,
  hint,
  busy = false,
  disabled = false,
  quietState = false,
  testID,
}: SwitchProps) {
  const theme = useTheme();
  const markEdited = useMarkSheetEdited();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const showBusy = useDelayedLoading(busy && !disabled);
  // The middle of the label's first line, as drawn, measured from the top of the words. The switch
  // is centred on it, so it sits level with a one-line label even where Android measures the label
  // taller than the line it draws (S22 device check at 320 dp), and beside the first line of a
  // label that wraps. Until it is measured the row centres both.
  const [labelTop, setLabelTop] = useState(0);
  const [lineMiddle, setLineMiddle] = useState<number | null>(null);
  const firstLine = lineMiddle === null ? null : labelTop + lineMiddle;
  // The bottom of the label's last line as drawn. Android can measure a label a line taller than
  // the lines it draws, leaving a gap under the row before whatever follows (S22 device check at
  // 320 dp: "Subtract other spending" and its amount). The label is held to the lines it draws, on Android only: iOS's
  // onTextLayout reports only the lines that fit, so a cap there could never grow again.
  const [drawnHeight, setDrawnHeight] = useState<number | null>(null);
  const stacked = useLargeText();
  // Stacked, the switch sits under the words, so it is not placed level with the first line.
  const levelLine = stacked ? null : firstLine;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={hint}
      accessibilityState={{ checked: value, busy }}
      disabled={disabled}
      quietState={quietState}
      testID={testID}
      // Press feedback as the Button's: iOS dims, Android draws a ripple.
      android_ripple={busy || disabled ? undefined : { color: theme.colors["surface.subtle"] }}
      style={({ pressed }) => [
        styles.row,
        stacked ? styles.rowStacked : levelLine === null ? null : styles.rowFirstLine,
        pressedStyle(pressed && !busy, Platform.OS),
      ]}
      onPress={
        busy
          ? undefined
          : () => {
              markEdited();
              selectionHaptic();
              onValueChange(!value);
            }
      }
    >
      <View
        key={stacked ? "stacked" : "beside"}
        testID="switch-words"
        style={[styles.words, stacked ? styles.wordsStacked : null]}
      >
        <Text
          wholeWords
          color={disabled ? "muted" : "primary"}
          onLayout={(event) => setLabelTop(event.nativeEvent.layout.y)}
          onTextLayout={(event) => {
            const { lines } = event.nativeEvent;
            const line = lines[0];
            const last = lines.at(-1);
            setLineMiddle(line ? line.y + line.height / 2 : null);
            setDrawnHeight(last ? Math.ceil(last.y + last.height) : null);
          }}
          style={drawnHeight === null ? undefined : labelCap(drawnHeight, Platform.OS)}
        >
          {label}
        </Text>
        {hint ? (
          <Text textStyle="body.sm" color="secondary">
            {hint}
          </Text>
        ) : null}
      </View>
      <View
        testID="switch-control"
        style={[
          styles.control,
          stacked ? styles.controlStacked : null,
          levelLine === null ? null : { marginTop: Math.max(0, levelLine - CONTROL_HEIGHT / 2) },
        ]}
      >
        <View
          testID="switch-busy-slot"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.busySlot}
        >
          {showBusy ? (
            <ActivityIndicator
              size="small"
              color={theme.colors["text.secondary"]}
              testID="switch-busy"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
          ) : null}
        </View>
        {/* A drawing only: the row above carries the role, state and presses. */}
        <View
          testID="switch-track"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.track,
            disabled
              ? value
                ? styles.trackDisabledOn
                : styles.trackDisabledOff
              : value
                ? styles.trackOn
                : styles.trackOff,
          ]}
        >
          <View
            testID="switch-thumb"
            style={[
              styles.thumb,
              disabled
                ? value
                  ? styles.thumbDisabledOn
                  : styles.thumbDisabledOff
                : value
                  ? null
                  : styles.thumbOff,
            ]}
          >
            {value ? (
              <Icon
                name="check"
                size={TICK_SIZE}
                color={disabled ? "secondary" : "accent"}
                growWithText={false}
                testID="switch-tick"
              />
            ) : null}
          </View>
        </View>
      </View>
    </Pressable>
  );
}
