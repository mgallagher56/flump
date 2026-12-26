import { useMemo, useRef } from "react";
import type { ReactElement, Ref } from "react";
import { Platform, View } from "react-native";
import { tabPosition } from "../../copy/navigation";
import { selectionHaptic } from "../../device/haptics";
import { pressInk } from "../../theme/pressInk";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { pressedStyle } from "../Button/Button.styles";
import { IconTile } from "../IconTile/IconTile";
import type { IconTileProps } from "../IconTile/IconTile";
import { Pressable } from "../Pressable/Pressable";
import { useMarkSheetEdited } from "../SheetModal/sheetEdit";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";
import { createStyles } from "./OptionList.styles";

interface Option<T extends string> {
  readonly value: T;
  readonly label: string;
  /** Drawn in place of `label` where the options share a row; `label` is still what is read out. */
  readonly shortLabel?: string;
  /** A second line under the name (`segmented`). */
  readonly description?: string;
  /** The answer's stamp (`stamps`), decorative. */
  readonly tile?: Readonly<Pick<IconTileProps, "name" | "tone">>;
  /** The colour it stands for (`list`), or a drawing of several, after the radio mark, decorative. */
  readonly swatch?: string | ReactElement;
  /** This one cannot be chosen, whatever the others can. */
  readonly disabled?: boolean;
}

export interface OptionListProps<T extends string> {
  /** The group's name, shown above it and read for the group. */
  label: string;
  /**
   * The name stays for a screen reader but is not shown (web's visually hidden pattern), as web's
   * `aria-label` on its Tabs (Mortgage's "Property type"): where the options say what they choose.
   */
  labelHidden?: boolean;
  /** The name's own ref, to take a screen reader to the group. */
  labelRef?: Ref<TextRef>;
  /** Help under the name. */
  hint?: string;
  options: ReadonlyArray<Option<T>>;
  /** The chosen option, or null while nothing is chosen (a question never prefilled, S22). */
  value: T | null;
  /** Called with the option chosen; not called for the one already chosen. */
  onChange: (value: T) => void;
  onKeep?: () => void;
  /** Saving: every option is announced as busy and ignores presses until it clears. */
  busy?: boolean;
  /** Nothing can be saved now (offline): every option is off, the choice shown as it was. */
  disabled?: boolean;
  /**
   * `list` (default): a radio row per option. `segmented`: the options side by side in a sunken
   * track with the chosen one raised, web's segmented `Tabs` look (spec 2.6) with the same radio
   * roles, for a short choice that switches the page's view (Residential and Buy to let).
   * `pills`: short answers that wrap. `stamps`: up to four answers side by side, each with its
   * `tile`, one under the other at large text. Both are the set-up form's.
   */
  variant?: "list" | "segmented" | "pills" | "stamps";
  /** Where the chosen option sits in the list and how tall it is, once drawn (to scroll to it). */
  onChosenLayout?: (top: number, height: number) => void;
  /** Each option's test id is `<testID>-<value>`. */
  testID?: string;
}

/**
 * One choice from a short list, as a radio group: each option at least 48 high with its state and
 * its place in the list, as a row with a radio mark (the chosen mark raised with web's
 * `radioChecked` depth) or as a segment of a sunken track. It changes nothing itself: the caller
 * saves and passes the saved value back.
 */
export function OptionList<T extends string>({
  label,
  labelHidden = false,
  labelRef,
  hint,
  options,
  value,
  onChange,
  onKeep,
  busy = false,
  disabled = false,
  variant = "list",
  onChosenLayout,
  testID,
}: OptionListProps<T>) {
  const theme = useTheme();
  const markEdited = useMarkSheetEdited();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const segmented = variant === "segmented";
  const stamps = variant === "stamps";
  const largeText = useLargeText();
  const optionStyle = {
    list: styles.option,
    segmented: styles.segment,
    pills: styles.pill,
    stamps: largeText ? styles.option : styles.stamp,
  }[variant];
  // The rows' top in the list and the chosen row's place among them: they arrive in either order.
  const rowsTop = useRef<number | null>(null);
  const chosenRow = useRef<{ y: number; height: number } | null>(null);
  const reportChosen = () => {
    if (rowsTop.current !== null && chosenRow.current) {
      onChosenLayout?.(rowsTop.current + chosenRow.current.y, chosenRow.current.height);
    }
  };
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={styles.group}
      testID={testID}
    >
      <Text
        ref={labelRef}
        textStyle="label.md"
        style={labelHidden ? styles.visuallyHidden : null}
        testID={testID ? `${testID}-label` : undefined}
      >
        {label}
      </Text>
      {hint ? (
        <Text textStyle="body.sm" color="secondary">
          {hint}
        </Text>
      ) : null}
      <View
        testID={testID ? `${testID}-track` : undefined}
        style={
          {
            list: styles.rows,
            segmented: styles.track,
            pills: styles.pills,
            stamps: largeText ? styles.rows : styles.stamps,
          }[variant]
        }
        onLayout={
          onChosenLayout
            ? (event) => {
                rowsTop.current = event.nativeEvent.layout.y;
                reportChosen();
              }
            : undefined
        }
      >
        {options.map((option, index) => {
          const chosen = option.value === value;
          const off = disabled || option.disabled === true;
          return (
            <Pressable
              key={`${option.value}-${largeText ? "stacked" : "beside"}`}
              accessibilityRole="radio"
              accessibilityLabel={
                option.description ? `${option.label}. ${option.description}` : option.label
              }
              accessibilityHint={tabPosition(index + 1, options.length)}
              accessibilityState={{ checked: chosen }}
              busy={busy}
              disabled={off}
              onLayout={
                chosen && onChosenLayout
                  ? (event) => {
                      chosenRow.current = event.nativeEvent.layout;
                      reportChosen();
                    }
                  : undefined
              }
              testID={testID ? `${testID}-${option.value}` : undefined}
              // Press feedback as the Button's: iOS dims, Android draws a ripple.
              android_ripple={
                variant === "list"
                  ? { color: theme.colors["surface.subtle"] }
                  : pressInk(
                      theme.colors[
                        variant === "pills" && chosen ? "primary.foreground" : "text.primary"
                      ],
                    )
              }
              style={({ pressed }) => [
                optionStyle,
                segmented && options.length > 2 ? styles.segmentOfMany : null,
                option.description && !largeText ? styles.segmentEven : null,
                segmented && chosen ? styles.segmentChosen : null,
                variant === "pills" && chosen ? styles.pillChosen : null,
                pressedStyle(pressed, Platform.OS),
              ]}
              onPress={() => {
                if (chosen) {
                  onKeep?.();
                } else if (!off) {
                  markEdited();
                  selectionHaptic();
                  onChange(option.value);
                }
              }}
            >
              {stamps && option.tile ? (
                <View style={[styles.stampRing, chosen ? styles.stampRingChosen : null]}>
                  <IconTile name={option.tile.name} tone={option.tile.tone} growWithText={false} />
                  {chosen ? (
                    <View style={styles.stampTick} testID={`option-tick-${option.value}`}>
                      <View style={styles.tick} />
                    </View>
                  ) : null}
                </View>
              ) : null}
              {variant !== "list" ? null : (
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  testID={`option-ring-${option.value}`}
                  style={[styles.ring, chosen ? styles.ringChosen : null]}
                >
                  {chosen ? (
                    <View testID={`option-dot-${option.value}`} style={styles.dot} />
                  ) : null}
                </View>
              )}
              {variant === "list" && option.swatch ? (
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  testID={`option-swatch-${option.value}`}
                  // Inline: the colour comes with the option.
                  style={[
                    styles.swatch,
                    typeof option.swatch === "string" ? { backgroundColor: option.swatch } : null,
                  ]}
                >
                  {typeof option.swatch === "string" ? null : option.swatch}
                </View>
              ) : null}
              <Text
                textStyle={stamps ? "label.md" : undefined}
                wholeWords={stamps}
                style={[
                  {
                    list: styles.label,
                    segmented: styles.segmentLabel,
                    pills: styles.pillLabel,
                    stamps: largeText ? styles.label : styles.stampLabel,
                  }[variant],
                  variant === "pills" && chosen ? styles.pillLabelChosen : null,
                ]}
                color={off || (segmented && !chosen) ? "muted" : "primary"}
              >
                {option.shortLabel ?? option.label}
              </Text>
              {segmented && option.description ? (
                <Text textStyle="body.sm" color="secondary" style={styles.segmentLine}>
                  {option.description}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
