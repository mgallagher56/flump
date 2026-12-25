import { useEffect, useMemo, useRef, useState } from "react";
import type { ComponentRef } from "react";
import { AccessibilityInfo, Animated, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { focusScreenReader } from "../../device/focusScreenReader";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { pressedStyle } from "../Button/Button.styles";
import { useFieldName } from "../FormField/FormField";
import { Icon } from "../Icon/Icon";
import { OptionList } from "../OptionList/OptionList";
import { Pressable } from "../Pressable/Pressable";
import { SheetModal } from "../SheetModal/SheetModal";
import { Text } from "../Text/Text";
import { createStyles } from "./SelectField.styles";
import { useDragDown } from "./useDragDown";

const OPENS_LIST_HINT = "Opens a list to choose from";
const CANCEL = "Cancel";
/** The radio group's name inside the sheet: the sheet's title above it already says what for. */
const CHOOSE_ONE = "Choose one";

interface Option<T extends string> {
  readonly value: T;
  readonly label: string;
}

export interface SelectFieldProps<T extends string> {
  /** The field's name, as the FormField label around it; also the sheet's title. */
  label: string;
  options: ReadonlyArray<Option<T>>;
  value: T;
  /** Called with the option chosen in the sheet; not called for the one already chosen. */
  onChange: (value: T) => void;
  /** Defaults to true. */
  editable?: boolean;
  /** Saving: announced as busy and ignores presses until it clears. */
  busy?: boolean;
  /**
   * The row's test id. The sheet is `<testID>-sheet`, its options `<testID>-option-<value>` and
   * its cancel button `<testID>-cancel`.
   */
  testID?: string;
}

/** True while the phone asks for less motion, following changes to the setting. */
function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => {
        if (live) {
          setReduce(on);
        }
      })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => {
      live = false;
      subscription?.remove();
    };
  }, []);
  return reduce;
}

/**
 * The sheet's options, opened at the chosen one: a long list (the months) at large text otherwise
 * showed only its start, with the choice out of sight below. Mounted with each opening.
 */
function Options<T extends string>({
  options,
  value,
  onChange,
  onKeep,
  testID,
}: Pick<SelectFieldProps<T>, "options" | "value" | "onChange" | "testID"> & {
  onKeep: () => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // The list's height on screen, its full height and the chosen row, as each is laid out.
  const sizes = useRef<{ view?: number; content?: number; middle?: number }>({});
  const placed = useRef(false);
  const place = (next: { view?: number; content?: number; middle?: number }) => {
    sizes.current = { ...sizes.current, ...next };
    const { view, content, middle } = sizes.current;
    if (placed.current || view === undefined || content === undefined || middle === undefined) {
      return;
    }
    // Once only: from here the person scrolls.
    placed.current = true;
    // The chosen row in the middle, as far as the list goes.
    const y = Math.min(middle - view / 2, content - view);
    if (y > 0) {
      scroll.current?.scrollTo({ y, animated: false });
    }
  };
  return (
    <ScrollView
      ref={scroll}
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      testID={testID ? `${testID}-options` : undefined}
      onLayout={(event) => place({ view: event.nativeEvent.layout.height })}
      onContentSizeChange={(_width, height) => place({ content: height })}
    >
      <OptionList
        label={CHOOSE_ONE}
        options={options}
        value={value}
        testID={testID ? `${testID}-option` : undefined}
        onChange={onChange}
        onKeep={onKeep}
        onChosenLayout={(top, height) => place({ middle: top + height / 2 })}
      />
    </ScrollView>
  );
}

/**
 * One choice from a list without a native picker (CROSS-PLATFORM section 5 exception): a row at
 * least 48 high showing the chosen option, which opens a sheet holding an `OptionList`. iOS shows
 * it as a page sheet; Android as a sheet from the bottom over a scrim, closed by the back button.
 * On Android its top can be pulled down to close it, as iOS's page sheet can (`useDragDown`).
 * The sheet is modal for screen readers and moves their focus to its title when it opens. It slides
 * in, or appears at once when the phone asks for less motion. It changes nothing itself: the caller
 * keeps the value, and wraps the row in a FormField for the label, hint and error.
 */
export function SelectField<T extends string>({
  label,
  options,
  value,
  onChange,
  editable = true,
  busy = false,
  testID,
}: SelectFieldProps<T>) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const reduceMotion = useReduceMotion();
  const [open, setOpen] = useState(false);
  const titleRef = useRef<ComponentRef<typeof View>>(null);
  const chosen = options.find((option) => option.value === value)?.label ?? "";
  const spokenName = useFieldName(`${label}, ${chosen}`);
  const ios = Platform.OS === "ios";

  const close = () => setOpen(false);
  const drag = useDragDown(open, close);
  // Busy dims the row as not editable does: neither takes a press.
  const usable = editable && !busy;

  // Screen readers start on the sheet's title, so the person hears where they are.
  const focusTitle = () => focusScreenReader(titleRef.current);

  const sheet = (
    <SafeAreaView
      edges={["bottom", "left", "right"]}
      style={ios ? styles.sheetIos : styles.sheetAndroid}
      accessibilityViewIsModal
      testID={testID ? `${testID}-sheet-body` : undefined}
    >
      <View
        style={styles.header}
        testID={testID && `${testID}-sheet-top`}
        {...(ios ? null : drag.handlers)}
      >
        <View
          ref={titleRef}
          accessible
          accessibilityRole="header"
          accessibilityLabel={label}
          style={styles.title}
        >
          <Text textStyle="heading.sm">{label}</Text>
        </View>
        <Button
          label={CANCEL}
          variant="ghost"
          testID={testID ? `${testID}-cancel` : undefined}
          onPress={close}
        />
      </View>
      <Options
        options={options}
        value={value}
        testID={testID}
        onChange={(next) => {
          onChange(next);
          close();
        }}
        onKeep={close}
      />
    </SafeAreaView>
  );

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={spokenName}
        accessibilityHint={OPENS_LIST_HINT}
        busy={busy}
        disabled={!editable}
        testID={testID}
        // Press feedback as the Button's: iOS dims, Android draws a ripple.
        android_ripple={{ color: theme.colors["surface.subtle"] }}
        style={({ pressed }) => [
          styles.row,
          usable ? null : styles.disabled,
          pressedStyle(pressed, Platform.OS),
        ]}
        onPress={() => {
          if (usable) {
            setOpen(true);
          }
        }}
      >
        <Text style={styles.chosen} color={usable ? "primary" : "secondary"}>
          {chosen}
        </Text>
        <Icon name="chevron-down" testID="select-chevron" />
      </Pressable>
      <SheetModal
        looking
        visible={open}
        animationType={reduceMotion ? "none" : "slide"}
        {...(ios
          ? { presentationStyle: "pageSheet" as const }
          : { transparent: true, statusBarTranslucent: true, navigationBarTranslucent: true })}
        onRequestClose={close}
        onShow={focusTitle}
        testID={testID ? `${testID}-sheet` : undefined}
      >
        {ios ? (
          sheet
        ) : (
          <View style={styles.backdrop}>
            <Animated.View
              style={[styles.dragged, { transform: [{ translateY: drag.offset }] }]}
              testID={testID && `${testID}-sheet-drag`}
            >
              {sheet}
            </Animated.View>
          </View>
        )}
      </SheetModal>
    </>
  );
}
