import { EXAMPLE_SWITCH, EXAMPLE_WORDS } from "@flump/copy/example";
import type { ExampleId } from "@flump/copy/example";
import { exampleDetails } from "@flump/example/details";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ComponentRef } from "react";
import { BackHandler, Platform, ScrollView, View } from "react-native";
import { focusScreenReader } from "../../device/focusScreenReader";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { pressedStyle } from "../Button/Button.styles";
import { Icon } from "../Icon/Icon";
import { IconTile } from "../IconTile/IconTile";
import { Pressable } from "../Pressable/Pressable";
import type { PressableRef } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles } from "./ExampleSwitch.styles";
import { EXAMPLE_VISUAL } from "./exampleVisuals";

/** With more than this many, only the chosen one has room for its name on a phone. */
const MOST_NAMED = 2;

export interface ExampleSwitchProps {
  offered: ReadonlyArray<ExampleId>;
  chosen: ExampleId;
  onPick: (id: ExampleId) => void;
  /** How far its bottom edge sits above the layer's bottom (clear of the tab bar). */
  bottom: number;
  /** Told its height, so the page can leave room under its last row. */
  onHeight?: (height: number) => void;
  /** Whether its page is the one in view (default true). The details close once it is not. */
  inFront?: boolean;
  /** Starts with the details open (the dev gallery). */
  initiallyOpen?: boolean;
}

/**
 * The floating switch between examples (owner, 24 December 2026), where the round plus is in the
 * signed-in app. Pressing the chosen one opens its figures above it, and pressing it again, Android's
 * Back or picking another closes them. Drawn in a layer that lets touches through to the page.
 */
export function ExampleSwitch({
  offered,
  chosen,
  onPick,
  bottom,
  onHeight,
  inFront = true,
  initiallyOpen = false,
}: ExampleSwitchProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [open, setOpen] = useState(initiallyOpen);
  // Left open under another page, the details would take that page's Back.
  if (!inFront && open) {
    setOpen(false);
  }
  const heading = useRef<ComponentRef<typeof View>>(null);
  const button = useRef<PressableRef>(null);
  const largeText = useLargeText();
  const named = offered.length <= MOST_NAMED && !largeText;
  const words = EXAMPLE_WORDS[chosen];
  const visual = EXAMPLE_VISUAL[chosen];
  const close = () => {
    setOpen(false);
    focusScreenReader(button.current);
  };
  useEffect(() => {
    if (!open) {
      return;
    }
    focusScreenReader(heading.current);
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      setOpen(false);
      focusScreenReader(button.current);
      return true;
    });
    return () => back.remove();
  }, [open]);
  return (
    <View
      pointerEvents="box-none"
      style={[styles.layer, { paddingBottom: bottom }]}
      testID="example-switch"
    >
      {open ? (
        <View style={styles.details} onAccessibilityEscape={close} testID="example-details">
          <ScrollView contentContainerStyle={styles.detailsContent} bounces={false}>
            <View style={styles.heading}>
              <IconTile name={visual.icon} tone={visual.tone} />
              <View ref={heading} accessible accessibilityRole="header" style={styles.headingWords}>
                <Text textStyle="heading.sm">{words.heading}</Text>
                <Text textStyle="body.sm" color="secondary">
                  {EXAMPLE_SWITCH.detailsNote}
                </Text>
              </View>
            </View>
            {exampleDetails(chosen).map(({ label, value }) => (
              <View key={label} accessible style={styles.row}>
                <Text color="secondary">{label}</Text>
                <Text textStyle="label.md" tabular>
                  {value}
                </Text>
              </View>
            ))}
          </ScrollView>
        </View>
      ) : null}
      <View
        style={styles.track}
        accessibilityLabel={EXAMPLE_SWITCH.label}
        onLayout={(event) => onHeight?.(event.nativeEvent.layout.height)}
        testID="example-switch-track"
      >
        {offered.map((id) => {
          const { name } = EXAMPLE_WORDS[id];
          if (id === chosen) {
            return (
              <Pressable
                key={id}
                ref={button}
                accessibilityLabel={name}
                accessibilityHint={open ? EXAMPLE_SWITCH.hideDetails : EXAMPLE_SWITCH.showDetails}
                accessibilityState={{ selected: true, expanded: open }}
                quietState
                testID={`example-switch-${id}`}
                style={({ pressed }) => [
                  styles.segment,
                  styles.grows,
                  styles.chosen,
                  pressedStyle(pressed, Platform.OS),
                ]}
                onPress={() => (open ? close() : setOpen(true))}
              >
                {named ? <Icon name={visual.icon} color="onPrimary" /> : null}
                <Text textStyle="label.md" wholeWords style={[styles.label, styles.chosenInk]}>
                  {name}
                </Text>
                <Icon name={open ? "chevron-down" : "chevron-up"} size="sm" color="onPrimary" />
              </Pressable>
            );
          }
          return (
            <Pressable
              key={id}
              accessibilityLabel={name}
              accessibilityState={{ selected: false }}
              testID={`example-switch-${id}`}
              android_ripple={{ color: theme.colors["surface.subtle"] }}
              style={({ pressed }) => [
                styles.segment,
                named ? styles.grows : null,
                pressedStyle(pressed, Platform.OS),
              ]}
              onPress={() => {
                setOpen(false);
                onPick(id);
              }}
            >
              <Icon name={EXAMPLE_VISUAL[id].icon} color="secondary" />
              {named ? (
                <Text textStyle="label.md" color="secondary" wholeWords style={styles.label}>
                  {name}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
