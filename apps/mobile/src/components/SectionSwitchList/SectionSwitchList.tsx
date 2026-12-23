import type { FeatureSwitchKey } from "@flump/api-contract";
import { SECTION_SWITCH_COPY } from "@flump/copy/intro";
import { WHAT_YOU_USE } from "@flump/copy/settings";
import { useMemo } from "react";
import { View } from "react-native";
import { SECTION_SWITCH_TILE } from "../../illustrations/introVisuals";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { IconTile } from "../IconTile/IconTile";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { createStyles } from "./SectionSwitchList.styles";

export interface SectionSwitchListProps<K extends FeatureSwitchKey = FeatureSwitchKey> {
  /** The switches to show, in order: those whose area is open (`openSettingsSwitches`). */
  switches: ReadonlyArray<K>;
  /** Whether each switch is on. */
  isOn: (key: K) => boolean;
  onChange: (key: K, on: boolean) => void;
  /** The line under each name; the shared description when not given. */
  hintFor?: (key: K) => string;
  /** Every switch waits (set-up's save). */
  disabled?: boolean;
  /** The switch whose save is on its way: announced as busy, presses ignored. */
  busyKey?: K | null;
  /** Whether a switch is marked "New" (What you use). */
  isNew?: (key: K) => boolean;
  /** What a switch just turned off says, under it (What you use). */
  noteFor?: (key: K) => string | undefined;
  /** Each switch's testID is `<testID>-<key>`, so set-up and Settings never clash. */
  testID: string;
}

/**
 * The sections not everyone needs (web's `SectionSwitchList`), each with its stamp, name and one
 * line from the shared copy (SECTION_SWITCH_COPY): set-up's last step and Settings' What you
 * use show their switches through it. The stamp is decorative; the switch is named by its label.
 */
export function SectionSwitchList<K extends FeatureSwitchKey>({
  switches,
  isOn,
  onChange,
  hintFor,
  disabled = false,
  busyKey = null,
  isNew,
  noteFor,
  testID,
}: SectionSwitchListProps<K>) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const largeText = useLargeText();
  return (
    <View style={styles.list} testID={testID}>
      {switches.map((key) => {
        const copy = SECTION_SWITCH_COPY[key];
        const tile = SECTION_SWITCH_TILE[key];
        const note = noteFor?.(key);
        return (
          <View
            key={key}
            style={largeText ? [styles.row, styles.rowLarge] : styles.row}
            testID={`${testID}-${key}-row`}
          >
            {/* A fixed size at large text, as an account row's tile: the name needs the width more. */}
            <IconTile
              name={tile.name}
              tone={tile.tone}
              growWithText={false}
              testID={`${testID}-${key}-tile`}
            />
            <View style={styles.switch}>
              {isNew?.(key) ? <StatusBadge label={WHAT_YOU_USE.new} /> : null}
              <Switch
                label={copy.label}
                hint={hintFor?.(key) ?? copy.description}
                value={isOn(key)}
                busy={busyKey === key}
                disabled={disabled}
                testID={`${testID}-${key}`}
                onValueChange={(next) => onChange(key, next)}
              />
              {note ? (
                <View style={styles.note} testID={`${testID}-${key}-note`}>
                  <Text textStyle="body.sm" accessibilityLiveRegion="polite">
                    {note}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}
